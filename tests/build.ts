import { emptySources } from "@/domain/defaults.ts";
import { Derived } from "@/domain/derive.ts";
import type { Challenge, Day, ExerciseEntry, InactivityRule, Instant, Milestone, Sources, Workout } from "@/domain/types.ts";

/** Noon in Manila on that day, or another hour. */
export const at = (day: Day, hour = 12, minute = 0): Instant =>
  new Date(Date.parse(`${day}T00:00:00Z`) + (hour - 8) * 3_600_000 + minute * 60_000).toISOString();

let serial = 0;
export const id = (prefix: string): string => `${prefix}${++serial}`;

export const entry = (exerciseId: string, sets: [number | null, number | null][], unit: "kg" | "lb" = "kg"): ExerciseEntry => ({
  id: id("e"),
  exerciseId,
  unit,
  sets: sets.map(([weight, reps]) => ({ weight, reps })),
  note: "",
});

/** Logged at noon on its own day unless said otherwise. */
export function workout(day: Day, entries: ExerciseEntry[] = [], options: Partial<Workout> = {}): Workout {
  const createdAt = options.createdAt ?? at(day);
  return { id: id("w"), day, name: "", entries, notes: "", createdAt, updatedAt: createdAt, ...options };
}

/** A player who started on that day, with achievements off so the numbers stay easy to follow. */
export function player(start: Day, change: Partial<Sources> = {}): Sources {
  const sources = emptySources(start, at(start, 0));
  sources.settings.achievements.on = false;
  return { ...sources, ...change };
}

export function withRule(sources: Sources, change: Partial<InactivityRule>): Sources {
  const inactivity = sources.settings.inactivity.map((rule, i, all) => (i === all.length - 1 ? { ...rule, ...change } : rule));
  return { ...sources, settings: { ...sources.settings, inactivity } };
}

export const on = (sources: Sources, today: Day): Derived => new Derived(sources, today);

export const milestone = (change: Partial<Milestone>): Milestone => ({
  id: id("m"),
  name: "Goal",
  description: "",
  measure: { metric: "workouts", target: 3 },
  progress: 0,
  from: null,
  deadline: null,
  xp: 150,
  createdAt: at("2026-12-01"),
  updatedAt: at("2026-12-01"),
  completedAt: null,
  ...change,
});

export const challenge = (change: Partial<Challenge>): Challenge => ({
  id: id("c"),
  name: "Trial",
  description: "",
  measure: { metric: "workouts", target: 3 },
  progress: 0,
  startsOn: "2026-12-01",
  deadline: null,
  xp: 200,
  completion: "target",
  createdAt: at("2026-12-01"),
  updatedAt: at("2026-12-01"),
  completedAt: null,
  endedAt: null,
  ...change,
});
