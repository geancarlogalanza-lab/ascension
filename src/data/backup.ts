import type { Id, Sources, Unlock } from "@/domain/types.ts";
import { byDay } from "@/domain/training.ts";
import { BACKUP_VERSION } from "@/domain/validate.ts";
import { nameKey } from "./actions.ts";

/** Everything, in a file that this app can read back on any device. */
export const toBackup = (sources: Sources, exportedAt: string): string =>
  JSON.stringify({ app: "ascension", version: BACKUP_VERSION, exportedAt, data: sources });

const cell = (value: string | number | null): string => {
  if (value === null) return "";
  // A leading = + - or @ would run as a formula when a spreadsheet opens the file.
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** One row per set, for a spreadsheet. */
export function toCsv(sources: Sources): string {
  const names = new Map(sources.exercises.map((exercise) => [exercise.id, exercise.name]));
  const rows: (string | number | null)[][] = [["Date", "Workout", "Exercise", "Set", "Weight", "Unit", "Reps", "Exercise note", "Workout notes"]];
  for (const workout of [...sources.workouts].sort(byDay)) {
    const base = [workout.day, workout.name || "Workout"];
    if (!workout.entries.length) rows.push([...base, null, null, null, null, null, null, workout.notes]);
    for (const entry of workout.entries) {
      const name = names.get(entry.exerciseId) ?? "";
      if (!entry.sets.length) rows.push([...base, name, null, null, null, null, entry.note, workout.notes]);
      entry.sets.forEach((set, i) => rows.push([...base, name, i + 1, set.weight, set.weight === null ? null : entry.unit, set.reps, entry.note, workout.notes]));
    }
  }
  // The mark at the start tells Excel that the file is UTF-8.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

/**
 * Combines a backup with what is already here. Records are matched by id and the newer version
 * wins, so the same backup can be added twice without doubling anything. The player and the rules
 * on this device stay as they are.
 */
export function combine(here: Sources, incoming: Sources): Sources {
  // The same exercise typed on two devices has two ids. Its name decides.
  const byName = new Map(here.exercises.map((exercise) => [nameKey(exercise.name), exercise.id]));
  const known = new Set(here.exercises.map((exercise) => exercise.id));
  const renamed = new Map<Id, Id>();
  const exercises = [...here.exercises];
  for (const exercise of incoming.exercises) {
    const twin = byName.get(nameKey(exercise.name));
    if (twin && twin !== exercise.id) renamed.set(exercise.id, twin);
    else if (!known.has(exercise.id)) exercises.push(exercise);
  }
  const idOf = (id: Id) => renamed.get(id) ?? id;
  const goal = <T extends { measure: Sources["achievements"][number]["measure"] }>(one: T): T =>
    one.measure?.exerciseId && renamed.has(one.measure.exerciseId) ? { ...one, measure: { ...one.measure, exerciseId: idOf(one.measure.exerciseId) } } : one;

  const newest = <T extends { id: Id; updatedAt: string }>(mine: T[], theirs: T[]): T[] => {
    const all = new Map(mine.map((one) => [one.id, one]));
    for (const one of theirs) if (!all.has(one.id) || all.get(one.id)!.updatedAt < one.updatedAt) all.set(one.id, one);
    return [...all.values()];
  };
  const unlocks = new Map(here.unlocks.map((unlock): [Id, Unlock] => [unlock.id, unlock]));
  for (const unlock of incoming.unlocks) if (!unlocks.has(unlock.id) || unlock.at < unlocks.get(unlock.id)!.at) unlocks.set(unlock.id, unlock);
  const marked = new Set(here.recovery.map((mark) => mark.day));

  return {
    ...here,
    exercises,
    workouts: newest(
      here.workouts,
      incoming.workouts.map((workout) => ({ ...workout, entries: workout.entries.map((entry) => ({ ...entry, exerciseId: idOf(entry.exerciseId) })) })),
    ),
    recovery: [...here.recovery, ...incoming.recovery.filter((mark) => !marked.has(mark.day))],
    achievements: newest(here.achievements, incoming.achievements.map(goal)),
    unlocks: [...unlocks.values()],
    milestones: newest(here.milestones, incoming.milestones.map(goal)),
    challenges: newest(here.challenges, incoming.challenges.map(goal)),
  };
}
