import type { Lapse } from "./inactivity.ts";
import { findStreaks, type Streaks } from "./streaks.ts";
import { dayFrom, dayNumber } from "./time.ts";
import { fromKg, lowerBound, type TrainingIndex } from "./training.ts";
import type { Challenge, Day, Measure, Metric, Milestone, Settings } from "./types";

/** Everything a goal can be measured against. */
export type World = {
  index: TrainingIndex;
  recovery: Set<number>;
  lapses: Lapse[];
  streaks: Streaks;
  /** Read on demand, because most goals do not depend on the level. */
  level: () => number;
  milestones: Milestone[];
  challenges: Challenge[];
  settings: Settings;
  today: Day;
};

export type Window = { from: Day | null; until: Day | null };
export const ALWAYS: Window = { from: null, until: null };

type MetricInfo = {
  /** How it reads in a list of choices. */
  label: string;
  /** What is being counted. */
  unit: [one: string, many: string];
  needsExercise?: boolean;
  /** Where players can choose it. Built-in achievements may use any. */
  offeredTo: ("milestone" | "challenge" | "achievement")[];
};

const ALL: MetricInfo["offeredTo"] = ["milestone", "challenge", "achievement"];

export const METRICS: Record<Metric, MetricInfo> = {
  workouts: { label: "Workouts logged", unit: ["workout", "workouts"], offeredTo: ALL },
  days: { label: "Training days", unit: ["training day", "training days"], offeredTo: ALL },
  sessions: { label: "Workouts with one exercise", unit: ["workout", "workouts"], needsExercise: true, offeredTo: ALL },
  weight: { label: "Weight on one exercise", unit: ["", ""], needsExercise: true, offeredTo: ALL },
  reps: { label: "Reps in one set", unit: ["rep", "reps"], needsExercise: true, offeredTo: ALL },
  streak: { label: "Streak", unit: ["in a row", "in a row"], offeredTo: ALL },
  records: { label: "Personal records", unit: ["record", "records"], offeredTo: ALL },
  exercises: { label: "Different exercises", unit: ["exercise", "exercises"], offeredTo: ALL },
  learned: { label: "New exercises learned", unit: ["exercise", "exercises"], offeredTo: [] },
  level: { label: "Level", unit: ["", ""], offeredTo: ["milestone", "achievement"] },
  recovery: { label: "Recovery days", unit: ["day", "days"], offeredTo: ["achievement"] },
  returns: { label: "Comebacks", unit: ["comeback", "comebacks"], offeredTo: [] },
  "streak-records": { label: "Times you beat your longest streak", unit: ["time", "times"], offeredTo: [] },
  milestones: { label: "Milestones reached", unit: ["milestone", "milestones"], offeredTo: ["achievement"] },
  challenges: { label: "Challenges completed", unit: ["challenge", "challenges"], offeredTo: ["achievement"] },
  "consistency-challenges": { label: "Consistency challenges completed", unit: ["challenge", "challenges"], offeredTo: [] },
  manual: { label: "I update it myself", unit: ["", ""], offeredTo: ["milestone", "challenge"] },
};

/** Streaks and training days are about showing up, not about one session. */
export const isConsistency = (metric: Metric): boolean => metric === "streak" || metric === "days";

export const targetOf = (measure: Measure, settings: Settings): number =>
  measure.metric === "streak" && settings.streak.mode === "weeks" && measure.weeks ? measure.weeks : measure.target;

export function amountOf(measure: Measure, world: World, window: Window = ALWAYS, manual = 0): number {
  const { index } = world;
  const low = window.from ? dayNumber(window.from) : -Infinity;
  const high = window.until ? dayNumber(window.until) : Infinity;
  const within = (day: Day) => {
    const number = dayNumber(day);
    return number >= low && number <= high;
  };
  const everything = low === -Infinity && high === Infinity;
  const history = measure.exerciseId ? index.exercises.get(measure.exerciseId) : undefined;

  switch (measure.metric) {
    case "manual":
      return manual;
    case "workouts": {
      if (everything) return index.workouts.length;
      let count = 0;
      for (let i = lowerBound(index.days, low); i < index.days.length && index.days[i]! <= high; i++) count += index.byDay.get(index.days[i]!)!.length;
      return count;
    }
    case "days":
      return lowerBound(index.days, high + 1) - lowerBound(index.days, low);
    case "sessions":
      return history ? history.sessions.filter((session) => within(session.day)).length : 0;
    case "weight": {
      let kg = 0;
      for (const session of history?.sessions ?? []) if (session.weighted && within(session.day)) kg = Math.max(kg, session.weighted.kg);
      return Math.round(fromKg(kg, measure.unit ?? "kg") * 100) / 100;
    }
    case "reps": {
      let reps = 0;
      for (const session of history?.sessions ?? []) if (within(session.day)) for (const set of session.sets) reps = Math.max(reps, set.reps ?? 0);
      return reps;
    }
    case "streak": {
      if (everything) return world.streaks.longest?.length ?? 0;
      // Only what happened inside the window counts, so a challenge never starts half finished.
      const days = index.days.filter((day) => day >= low && day <= high);
      const until = high < dayNumber(world.today) ? dayFrom(high) : world.today;
      return findStreaks(days, world.recovery, { ...world.settings.streak, on: true }, world.lapses, world.settings.weekStart, until).longest?.length ?? 0;
    }
    case "records":
      return everything ? index.records.length : index.records.filter((record) => within(record.day)).length;
    case "exercises": {
      if (everything) return index.exercises.size;
      let count = 0;
      for (const exercise of index.exercises.values()) if (exercise.sessions.some((session) => within(session.day))) count++;
      return count;
    }
    case "learned":
      return index.learned.length;
    case "level":
      return world.level();
    case "recovery": {
      const today = dayNumber(world.today);
      let count = 0;
      for (const day of world.recovery) if (day <= today && !index.byDay.has(day)) count++;
      return count;
    }
    case "returns":
      return world.lapses.filter((lapse) => lapse.endedOn !== null).length;
    case "streak-records":
      return world.streaks.bestsBeaten;
    case "milestones":
      return world.milestones.filter((milestone) => milestone.completedAt !== null).length;
    case "challenges":
      return world.challenges.filter((challenge) => challenge.completedAt !== null).length;
    case "consistency-challenges":
      return world.challenges.filter((challenge) => challenge.completedAt !== null && isConsistency(challenge.measure.metric)).length;
  }
}

export const isReached = (amount: number, target: number): boolean => amount >= target - 1e-6;

export const windowOf = (goal: Milestone | Challenge): Window =>
  "startsOn" in goal ? { from: goal.startsOn, until: goal.deadline } : { from: goal.from, until: null };

export type ChallengeState = "upcoming" | "active" | "completed" | "missed" | "ended";

export function challengeState(challenge: Challenge, today: Day): ChallengeState {
  if (challenge.completedAt) return "completed";
  if (challenge.endedAt) return "ended";
  if (challenge.startsOn > today) return "upcoming";
  return challenge.deadline && challenge.deadline < today ? "missed" : "active";
}
