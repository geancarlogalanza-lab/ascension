import { addMonths, dayFrom, dayNumber, monthOf, weekOf } from "./time.ts";
import { fromKg, lowerBound, type Best, type ExerciseHistory, type RecordEvent, type TrainingIndex } from "./training.ts";
import type { Day, Exercise, Id, Unit } from "./types";

/*
  Counting for the statistics page. Everything here is a count or a set that was really logged. The
  one estimate, a one-rep max, is kept apart and always named as one.
*/

export type Period = "3" | "6" | "12" | "all";
export const PERIODS: { id: Period; name: string }[] = [
  { id: "3", name: "3 months" },
  { id: "6", name: "6 months" },
  { id: "12", name: "12 months" },
  { id: "all", name: "All time" },
];

export type Span = { from: Day; to: Day };

/** Whole calendar months up to today, but never earlier than the first workout. */
export function spanOf(period: Period, index: TrainingIndex, today: Day): Span {
  const first = index.days.length ? dayFrom(index.days[0]!) : today;
  const start = period === "all" ? first : `${addMonths(monthOf(today), 1 - Number(period))}-01`;
  const from = start > first ? start : first;
  return { from: from < today ? from : today, to: today };
}

export type Bucket = Span & { trained: number; rested: number; workouts: number };

function bucketsOf(ranges: Span[], index: TrainingIndex, recovery: Set<number>): Bucket[] {
  const resting = [...recovery].filter((day) => !index.byDay.has(day)).sort((a, b) => a - b);
  return ranges.map(({ from, to }) => {
    const [low, high] = [dayNumber(from), dayNumber(to) + 1];
    const [first, last] = [lowerBound(index.days, low), lowerBound(index.days, high)];
    let workouts = 0;
    for (let i = first; i < last; i++) workouts += index.byDay.get(index.days[i]!)!.length;
    return { from, to, trained: last - first, rested: lowerBound(resting, high) - lowerBound(resting, low), workouts };
  });
}

/** One bucket for each week. The first and last are cut to the span, and say so in their dates. */
export function weeksIn(span: Span, index: TrainingIndex, recovery: Set<number>, weekStart: 0 | 1): Bucket[] {
  const [low, high] = [dayNumber(span.from), dayNumber(span.to)];
  const ranges: Span[] = [];
  for (let week = weekOf(low, weekStart); week <= high; week += 7) ranges.push({ from: dayFrom(Math.max(week, low)), to: dayFrom(Math.min(week + 6, high)) });
  return bucketsOf(ranges, index, recovery);
}

export function monthsIn(span: Span, index: TrainingIndex, recovery: Set<number>): Bucket[] {
  const ranges: Span[] = [];
  for (let month = monthOf(span.from); month <= monthOf(span.to); month = addMonths(month, 1)) {
    const last = dayFrom(dayNumber(`${addMonths(month, 1)}-01`) - 1);
    ranges.push({ from: `${month}-01` < span.from ? span.from : `${month}-01`, to: last > span.to ? span.to : last });
  }
  return bucketsOf(ranges, index, recovery);
}

export type Summary = Omit<Bucket, "from" | "to"> & {
  records: number;
  /** Training days per week, or null while there are not two weeks to average. */
  perWeek: number | null;
};

export function summarize(span: Span, index: TrainingIndex, recovery: Set<number>): Summary {
  const { trained, rested, workouts } = bucketsOf([span], index, recovery)[0]!;
  const days = dayNumber(span.to) - dayNumber(span.from) + 1;
  return { trained, rested, workouts, records: recordsIn(span, index).length, perWeek: days >= 14 ? (trained / days) * 7 : null };
}

/** Newest first. */
export const recordsIn = (span: Span, index: TrainingIndex): RecordEvent[] => index.records.filter((record) => record.day >= span.from && record.day <= span.to).reverse();

/* ------------------------------------------------------------------ one exercise */

export type Track = "weighted" | "plain";

export type Point = {
  workoutId: Id;
  day: Day;
  best: Best;
  /** Weight in the player's unit, or reps. */
  value: number;
  /** Estimated one-rep max in the player's unit. */
  estimate: number | null;
  record: boolean;
};

const round = (value: number) => Math.round(value * 10) / 10;

/** The best set of every session, oldest first. Sessions without a usable set are left out. */
export function pointsOf(history: ExerciseHistory, span: Span, track: Track, unit: Unit): Point[] {
  const records = new Set(history.records.filter((record) => record.best.kg > 0 === (track === "weighted")).map((record) => record.workoutId));
  return history.sessions.flatMap((session) => {
    const best = session[track];
    if (!best || session.day < span.from || session.day > span.to) return [];
    return {
      workoutId: session.workoutId,
      day: session.day,
      best,
      value: track === "weighted" ? round(fromKg(best.kg, unit)) : best.reps!,
      estimate: track === "weighted" && session.estimate !== null ? round(fromKg(session.estimate, unit)) : null,
      record: records.has(session.workoutId),
    };
  });
}

/** Which track says more about an exercise: whichever was logged more often. */
export function mainTrack(history: ExerciseHistory): Track {
  let weighted = 0;
  let plain = 0;
  for (const session of history.sessions) {
    if (session.weighted) weighted++;
    if (session.plain) plain++;
  }
  return plain > weighted ? "plain" : "weighted";
}

export type ExerciseRow = {
  id: Id;
  name: string;
  sessions: number;
  records: number;
  last: Day;
  track: Track;
  /** The best set in the span, with the day it was done. */
  best: Point | null;
  points: Point[];
};

/** Every exercise done in the span, the most trained first. */
export function exercisesIn(span: Span, index: TrainingIndex, exercises: Exercise[], unit: Unit): ExerciseRow[] {
  const rows: ExerciseRow[] = [];
  for (const exercise of exercises) {
    const history = index.exercises.get(exercise.id);
    const sessions = history?.sessions.filter((session) => session.day >= span.from && session.day <= span.to);
    if (!history || !sessions?.length) continue;
    const track = mainTrack(history);
    const points = pointsOf(history, span, track, unit);
    let best: Point | null = null;
    for (const point of points) if (!best || point.best.kg > best.best.kg + 0.05 || (Math.abs(point.best.kg - best.best.kg) <= 0.05 && (point.best.reps ?? 0) > (best.best.reps ?? 0))) best = point;
    rows.push({
      id: exercise.id,
      name: exercise.name,
      sessions: sessions.length,
      records: history.records.filter((record) => record.day >= span.from && record.day <= span.to).length,
      last: sessions[sessions.length - 1]!.day,
      track,
      best,
      points,
    });
  }
  return rows.sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------ scales */

const STEPS = [1, 2, 2.5, 5, 10];

function niceStep(range: number, count: number, whole: boolean): number {
  const raw = range / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = STEPS.map((one) => one * power).find((one) => one >= raw - 1e-9)!;
  return whole ? Math.max(1, Math.ceil(step)) : step;
}

/** Round numbers from below min to above max. */
export function ticksBetween(min: number, max: number, count = 4, whole = false): number[] {
  if (max <= min) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    return ticksBetween(Math.max(0, min - pad), max + pad, count, whole);
  }
  const step = niceStep(max - min, count, whole);
  const ticks: number[] = [];
  const last = Math.ceil(max / step - 1e-9);
  for (let i = Math.floor(min / step + 1e-9); i <= last; i++) ticks.push(Math.round(i * step * 1000) / 1000);
  return ticks;
}
