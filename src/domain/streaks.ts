import type { Lapse } from "./inactivity.ts";
import { dayFrom, dayNumber, weekOf } from "./time.ts";
import type { Day, StreakRule } from "./types";

/*
  Streaks are separate from the inactivity rule. They only look back at what was recorded:

  - "days": a chain of training days. It survives up to `gap` unmarked days off in a row.
  - "weeks": weeks in a row that reach `perWeek` training days.

  Recovery days never break either one. The only link between the two systems is the optional
  penalty that resets the streak, and it is applied here so there is one answer to what a streak is.
*/

export type Streak = {
  from: Day;
  to: Day;
  /** Training days, or weeks, depending on the rule. */
  length: number;
  endedBy: "gap" | "penalty" | null;
};

export type Streaks = {
  /** Oldest first. The last one may still be running. */
  all: Streak[];
  current: Streak | null;
  longest: Streak | null;
  /** The last day a workout still keeps the current streak. */
  safeUntil: Day | null;
  /** How often a later streak passed the best one before it. */
  bestsBeaten: number;
};

const NONE: Streaks = { all: [], current: null, longest: null, safeUntil: null, bestsBeaten: 0 };

export function findStreaks(
  trainingDays: number[],
  recovery: Set<number>,
  rule: StreakRule,
  lapses: Lapse[],
  weekStart: 0 | 1,
  today: Day,
): Streaks {
  const end = dayNumber(today);
  const days = trainingDays.filter((day) => day <= end);
  if (!rule.on || !days.length) return NONE;
  const resets = lapses.filter((lapse) => lapse.rule.streak.on).map((lapse) => dayNumber(lapse.startsOn));
  const found = rule.mode === "days" ? chain(days, recovery, rule, resets, end) : weeks(days, recovery, rule, resets, weekStart, end);

  let longest: Streak | null = null;
  let bestsBeaten = 0;
  for (const streak of found.all) {
    if (longest && longest.length >= 3 && streak.length > longest.length) bestsBeaten++;
    if (!longest || streak.length > longest.length) longest = streak;
  }
  const last = found.all[found.all.length - 1];
  const current = last && last.endedBy === null ? last : null;
  return { all: found.all, current, longest, safeUntil: current ? found.safeUntil : null, bestsBeaten };
}

function chain(days: number[], recovery: Set<number>, rule: StreakRule, resets: number[], end: number) {
  const all: Streak[] = [];
  let from = days[0]!;
  let length = 1;
  let previous = from;
  let bonus = 0;

  const close = (to: number, endedBy: Streak["endedBy"]) =>
    all.push({ from: dayFrom(from), to: dayFrom(to), length: length + (rule.recoveryCounts ? bonus : 0), endedBy });

  /** Walks the days after `previous` up to, but not including, `until`. */
  const gapBefore = (until: number) => {
    let idle = 0;
    let rested = 0;
    for (let day = previous + 1; day < until; day++) {
      if (recovery.has(day)) rested++;
      else idle++;
      if (idle > rule.gap) break;
    }
    const reset = resets.some((day) => day > previous && day <= until);
    return { idle, rested, broken: reset ? ("penalty" as const) : idle > rule.gap ? ("gap" as const) : null };
  };

  for (const day of days.slice(1)) {
    const gap = gapBefore(day);
    if (gap.broken) {
      close(previous, gap.broken);
      from = day;
      length = 0;
      bonus = 0;
    } else bonus += gap.rested;
    length++;
    previous = day;
  }

  const gap = gapBefore(end);
  if (!gap.broken && previous !== end) bonus += gap.rested + (recovery.has(end) ? 1 : 0);
  close(previous, gap.broken);

  let safeUntil: Day | null = null;
  if (!gap.broken) {
    let idle = previous === end ? 0 : gap.idle;
    for (let day = previous === end ? end + 1 : end; day < end + 400; day++) {
      if (recovery.has(day)) continue;
      if (idle === rule.gap) {
        safeUntil = dayFrom(day);
        break;
      }
      idle++;
    }
  }
  return { all, safeUntil };
}

function weeks(days: number[], recovery: Set<number>, rule: StreakRule, resets: number[], weekStart: 0 | 1, end: number) {
  const trained = new Map<number, number>();
  const rested = new Map<number, number>();
  const add = (map: Map<number, number>, day: number) => {
    const week = weekOf(day, weekStart);
    map.set(week, (map.get(week) ?? 0) + 1);
  };
  const isTraining = new Set(days);
  for (const day of days) add(trained, day);
  for (const day of recovery) if (day <= end && !isTraining.has(day)) add(rested, day);

  const all: Streak[] = [];
  const thisWeek = weekOf(end, weekStart);
  let from: number | null = null;
  let last = 0;
  let length = 0;
  const close = (endedBy: Streak["endedBy"]) => {
    if (from !== null) all.push({ from: dayFrom(from), to: dayFrom(Math.min(last + 6, end)), length, endedBy });
    from = null;
    length = 0;
  };
  const reached = (week: number) => (trained.get(week) ?? 0) + (rule.recoveryCounts ? (rested.get(week) ?? 0) : 0) >= rule.perWeek;

  for (let week = weekOf(days[0]!, weekStart); week <= thisWeek; week += 7) {
    const reset = resets.some((day) => day >= week && day < week + 7 && day <= end);
    if (reset) close("penalty");
    if (reached(week)) {
      from ??= week;
      last = week;
      length++;
    } else if (week !== thisWeek && !rested.get(week)) close("gap");
  }
  const running = from !== null;
  close(null);
  const safeWeek = reached(thisWeek) ? thisWeek + 7 : thisWeek;
  return { all, safeUntil: running ? dayFrom(safeWeek + 6) : null };
}
