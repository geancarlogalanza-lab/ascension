import type { Derived } from "./derive.ts";
import { addDays } from "./time.ts";
import type { Day, Exercise, Id, RecoveryDay, Workout } from "./types";

export type LogFilter = {
  text: string;
  exerciseId: Id | "";
  period: "all" | "30" | "90" | "year";
  kind: "all" | "workouts" | "records" | "recovery";
};
export const NO_FILTER: LogFilter = { text: "", exerciseId: "", period: "all", kind: "all" };
export const isFiltered = (filter: LogFilter): boolean => Boolean(filter.text.trim() || filter.exerciseId || filter.period !== "all" || filter.kind !== "all");

export type LogItem = { day: Day; at: string; workout: Workout; mark?: undefined } | { day: Day; at: string; mark: RecoveryDay; workout?: undefined };

export const periodStart = (period: LogFilter["period"], today: Day): Day =>
  period === "all" ? "" : period === "year" ? `${today.slice(0, 4)}-01-01` : addDays(today, 1 - Number(period));

/** Accents and capitals never hide a result. */
const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const cache = new WeakMap<Workout, { exercises: Exercise[]; text: string }>();
function textOf(workout: Workout, exercises: Exercise[], names: Map<Id, string>): string {
  const known = cache.get(workout);
  if (known?.exercises === exercises) return known.text;
  const text = plain([workout.name || "workout", workout.notes, ...workout.entries.flatMap((entry) => [names.get(entry.exerciseId) ?? "", entry.note])].join("\n"));
  cache.set(workout, { exercises, text });
  return text;
}

/** Workouts and recovery days that match, newest first. Every word has to appear somewhere. */
export function searchLog(derived: Derived, filter: LogFilter): LogItem[] {
  const { sources, training, today } = derived;
  const words = plain(filter.text).split(/\s+/).filter(Boolean);
  const from = periodStart(filter.period, today);
  const names = new Map(sources.exercises.map((exercise) => [exercise.id, exercise.name]));
  const items: LogItem[] = [];

  if (filter.kind !== "recovery") {
    for (const workout of training.workouts) {
      if (workout.day < from) continue;
      if (filter.kind === "records" && !training.recordsIn.has(workout.id)) continue;
      if (filter.exerciseId && !workout.entries.some((entry) => entry.exerciseId === filter.exerciseId)) continue;
      if (words.length) {
        const text = textOf(workout, sources.exercises, names);
        if (!words.every((word) => text.includes(word))) continue;
      }
      items.push({ day: workout.day, at: workout.createdAt, workout });
    }
  }
  if ((filter.kind === "all" || filter.kind === "recovery") && !filter.exerciseId) {
    for (const mark of sources.recovery) {
      if (mark.day < from) continue;
      if (words.length && !words.every((word) => plain(`recovery day rest ${mark.note}`).includes(word))) continue;
      items.push({ day: mark.day, at: mark.createdAt, mark });
    }
  }
  return items.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.at < b.at ? 1 : -1));
}
