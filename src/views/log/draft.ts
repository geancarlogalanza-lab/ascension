import { forget, keep, kept } from "@/app/keep.ts";
import { findExercise, newId, type WorkoutDraft } from "@/data/actions.ts";
import { exercises, settings, training } from "@/data/store.ts";
import { isDay } from "@/domain/time.ts";
import type { Day, Id, SetEntry, Unit, Workout } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { exerciseName } from "@/domain/words.ts";
import { parseNumber } from "@/ui/parts.tsx";

/*
  What is in the form. Numbers stay text until the save, so "62," is not an error while it is being
  typed. A new workout is also kept in local storage, so a call or a dead battery loses nothing.
*/

export type SetDraft = { key: string; weight: string; reps: string };
export type EntryDraft = { id: Id; exercise: string; unit: Unit; sets: SetDraft[]; note: string };
export type Draft = { id: Id; day: Day; name: string; notes: string; entries: EntryDraft[] };

export const emptySet = (): SetDraft => ({ key: newId(), weight: "", reps: "" });
export const emptyEntry = (): EntryDraft => ({ id: newId(), exercise: "", unit: settings.peek().unit, sets: [], note: "" });
export const newDraft = (day: Day): Draft => ({ id: newId(), day, name: "", notes: "", entries: [] });

const text = (value: number | null): string => (value === null ? "" : String(value));
export const toSets = (sets: SetEntry[]): SetDraft[] => sets.map((set) => ({ key: newId(), weight: text(set.weight), reps: text(set.reps) }));

const copyEntries = (workout: Workout, keepNotes: boolean): EntryDraft[] =>
  workout.entries.map((entry) => ({
    id: keepNotes ? entry.id : newId(),
    exercise: exerciseName(exercises.peek(), entry.exerciseId),
    unit: entry.unit,
    sets: toSets(entry.sets),
    note: keepNotes ? entry.note : "",
  }));

export const fromWorkout = (workout: Workout): Draft => ({ id: workout.id, day: workout.day, name: workout.name, notes: workout.notes, entries: copyEntries(workout, true) });
export const repeated = (workout: Workout): EntryDraft[] => copyEntries(workout, false);

/** The last time this exercise was logged, up to that day and outside this workout. */
export function lastSession(name: string, day: Day, workoutId: Id) {
  const exercise = findExercise(exercises.value, name);
  const sessions = exercise && training.value.exercises.get(exercise.id)?.sessions;
  return sessions?.findLast((session) => session.day <= day && session.workoutId !== workoutId && session.sets.length > 0) ?? null;
}

export const isBlank = (draft: Draft): boolean =>
  !draft.name.trim() && !draft.notes.trim() && !draft.entries.some((entry) => entry.exercise.trim() || entry.note.trim() || entry.sets.some((set) => set.weight || set.reps));

/** Compares what would be saved, not every key in the form. */
export const sameDraft = (a: Draft, b: Draft): boolean => print(a) === print(b);
const print = (draft: Draft): string =>
  JSON.stringify([draft.day, draft.name, draft.notes, draft.entries.map((entry) => [entry.exercise, entry.unit, entry.note, entry.sets.map((set) => [set.weight, set.reps])])]);

export type Problem = { entry: Id; set: string; field: "weight" | "reps"; message: string } | { entry: Id; set: null; field: "exercise"; message: string };

export function findProblem(draft: Draft): Problem | null {
  for (const entry of draft.entries) {
    const filled = entry.note.trim() || entry.sets.some((set) => set.weight || set.reps);
    if (!entry.exercise.trim() && filled) return { entry: entry.id, set: null, field: "exercise", message: "Name this exercise, or remove it." };
    for (const set of entry.sets) {
      const weight = parseNumber(set.weight);
      const reps = parseNumber(set.reps);
      if (weight !== null && !(weight >= 0 && weight <= LIMITS.weight)) return { entry: entry.id, set: set.key, field: "weight", message: `Weight takes a number up to ${LIMITS.weight.toLocaleString("en-US")}.` };
      if (reps !== null && !(reps >= 0 && reps <= LIMITS.reps && Number.isInteger(reps))) return { entry: entry.id, set: set.key, field: "reps", message: `Reps takes a whole number up to ${LIMITS.reps.toLocaleString("en-US")}.` };
    }
  }
  return null;
}

export const toSave = (draft: Draft): WorkoutDraft => ({
  id: draft.id,
  day: draft.day,
  name: draft.name.slice(0, LIMITS.name),
  notes: draft.notes.slice(0, LIMITS.notes),
  entries: draft.entries.map((entry) => ({
    id: entry.id,
    exercise: entry.exercise.slice(0, LIMITS.name),
    unit: entry.unit,
    note: entry.note.slice(0, LIMITS.description),
    sets: entry.sets.map((set) => ({ weight: parseNumber(set.weight), reps: parseNumber(set.reps) })),
  })),
});

/* ------------------------------------------------------------------ kept between visits */

let timer: ReturnType<typeof setTimeout> | undefined;
let waiting: Draft | null = null;

const write = () => {
  clearTimeout(timer);
  if (!waiting) return;
  keep("draft", waiting);
  waiting = null;
};
addEventListener("pagehide", write);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && write());

export function keepDraft(draft: Draft): void {
  if (isBlank(draft)) return dropDraft();
  waiting = draft;
  clearTimeout(timer);
  timer = setTimeout(write, 350);
}

export function dropDraft(): void {
  waiting = null;
  clearTimeout(timer);
  forget("draft");
}

export function keptDraft(): Draft | null {
  write();
  const draft = kept("draft") as Draft | null;
  const string = (value: unknown) => typeof value === "string";
  const fine =
    draft &&
    string(draft.id) &&
    isDay(draft.day) &&
    string(draft.name) &&
    string(draft.notes) &&
    Array.isArray(draft.entries) &&
    draft.entries.every(
      (entry) =>
        string(entry?.id) &&
        string(entry.exercise) &&
        string(entry.note) &&
        (entry.unit === "kg" || entry.unit === "lb") &&
        Array.isArray(entry.sets) &&
        entry.sets.every((set) => string(set?.key) && string(set.weight) && string(set.reps)),
    );
  return fine && !isBlank(draft) ? draft : null;
}
