import { dayNumber } from "./time.ts";
import type { Day, Id, Instant, SetEntry, Unit, Workout } from "./types";

const KG_PER_LB = 0.45359237;
/** Closer than this counts as the same weight, so pounds and kilos can be compared. */
const SAME_KG = 0.05;

export const toKg = (weight: number, unit: Unit): number => (unit === "kg" ? weight : weight * KG_PER_LB);
export const fromKg = (kg: number, unit: Unit): number => (unit === "kg" ? kg : kg / KG_PER_LB);

export const byDay = (a: Workout, b: Workout): number =>
  a.day < b.day ? -1 : a.day > b.day ? 1 : a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** The strongest set of a session, exactly as it was recorded. */
export type Best = { kg: number; reps: number | null; weight: number | null; unit: Unit };

/**
 * Sets with a weight and sets without one are never compared with each other. If the weight was
 * simply left blank one day, that must not turn the next workout into a record.
 */
export type Session = {
  workoutId: Id;
  day: Day;
  createdAt: Instant;
  unit: Unit;
  sets: SetEntry[];
  weighted: Best | null;
  plain: Best | null;
  /** Estimated one-rep max in kg. Only from complete sets of 1 to 12 reps, otherwise null. */
  estimate: number | null;
};

export type RecordEvent = {
  exerciseId: Id;
  workoutId: Id;
  day: Day;
  createdAt: Instant;
  best: Best;
  previous: Best;
  kind: "weight" | "reps";
};

export type ExerciseHistory = {
  id: Id;
  sessions: Session[];
  weighted: { best: Best; day: Day } | null;
  plain: { best: Best; day: Day } | null;
  records: RecordEvent[];
};

export type TrainingIndex = {
  /** Oldest first. */
  workouts: Workout[];
  byDay: Map<number, Workout[]>;
  /** Day numbers with at least one workout, oldest first. */
  days: number[];
  exercises: Map<Id, ExerciseHistory>;
  records: RecordEvent[];
  recordsIn: Map<Id, RecordEvent[]>;
  /** Exercises that first appeared after the first detailed workout. */
  learned: { exerciseId: Id; day: Day }[];
};

export function beats(next: Best, held: Best): "weight" | "reps" | null {
  if (next.kg > held.kg + SAME_KG) return "weight";
  const sameWeight = Math.abs(next.kg - held.kg) <= SAME_KG;
  return sameWeight && next.reps !== null && held.reps !== null && next.reps > held.reps ? "reps" : null;
}

const stronger = (a: Best, b: Best | null): Best =>
  b === null || a.kg > b.kg + SAME_KG || (Math.abs(a.kg - b.kg) <= SAME_KG && (a.reps ?? 0) > (b.reps ?? 0)) ? a : b;

/** Epley's formula. It is an estimate and is always labeled as one. */
export function estimateMax(kg: number, reps: number | null): number | null {
  if (kg <= 0 || reps === null || reps < 1 || reps > 12) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export function indexTraining(workouts: Workout[]): TrainingIndex {
  const sorted = [...workouts].sort(byDay);
  const index: TrainingIndex = {
    workouts: sorted,
    byDay: new Map(),
    days: [],
    exercises: new Map(),
    records: [],
    recordsIn: new Map(),
    learned: [],
  };
  let firstDetailed: Id | null = null;

  for (const workout of sorted) {
    const number = dayNumber(workout.day);
    const same = index.byDay.get(number);
    if (same) same.push(workout);
    else {
      index.byDay.set(number, [workout]);
      index.days.push(number);
    }
    if (workout.entries.length && firstDetailed === null) firstDetailed = workout.id;

    const sessions = new Map<Id, Session>();
    for (const entry of workout.entries) {
      let session = sessions.get(entry.exerciseId);
      if (!session) {
        session = { workoutId: workout.id, day: workout.day, createdAt: workout.createdAt, unit: entry.unit, sets: [], weighted: null, plain: null, estimate: null };
        sessions.set(entry.exerciseId, session);
      }
      for (const set of entry.sets) {
        session.sets.push(set);
        // A set of zero reps is a missed lift. It stays in the log and counts for nothing else.
        if (set.reps === 0) continue;
        if (set.weight !== null && set.weight > 0) {
          const kg = toKg(set.weight, entry.unit);
          session.weighted = stronger({ kg, reps: set.reps, weight: set.weight, unit: entry.unit }, session.weighted);
          const estimate = estimateMax(kg, set.reps);
          if (estimate !== null) session.estimate = Math.max(session.estimate ?? 0, estimate);
        } else if (set.reps !== null) {
          session.plain = stronger({ kg: 0, reps: set.reps, weight: null, unit: entry.unit }, session.plain);
        }
      }
    }

    for (const [exerciseId, session] of sessions) {
      let history = index.exercises.get(exerciseId);
      if (!history) {
        history = { id: exerciseId, sessions: [], weighted: null, plain: null, records: [] };
        index.exercises.set(exerciseId, history);
        if (workout.id !== firstDetailed) index.learned.push({ exerciseId, day: workout.day });
      }
      history.sessions.push(session);

      let record: RecordEvent | null = null;
      for (const track of ["weighted", "plain"] as const) {
        const best = session[track];
        if (!best) continue;
        const held = history[track];
        // The first time sets a starting point. There is nothing to beat yet, so it is no record.
        const kind = held ? beats(best, held.best) : null;
        if (kind && held && !record) {
          record = { exerciseId, workoutId: workout.id, day: workout.day, createdAt: workout.createdAt, best, previous: held.best, kind };
        }
        const fillsGap = held && held.best.reps === null && best.reps !== null && Math.abs(best.kg - held.best.kg) <= SAME_KG;
        if (!held || kind || fillsGap) history[track] = { best, day: workout.day };
      }
      if (record) {
        history.records.push(record);
        index.records.push(record);
        const list = index.recordsIn.get(workout.id);
        if (list) list.push(record);
        else index.recordsIn.set(workout.id, [record]);
      }
    }
  }
  return index;
}

/** Position of the first number that is not below value. */
export function lowerBound(sorted: number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid]! < value) low = mid + 1;
    else high = mid;
  }
  return low;
}
