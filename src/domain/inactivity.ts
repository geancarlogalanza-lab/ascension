import { dayFrom, dayNumber } from "./time.ts";
import type { Day, InactivityRule } from "./types";

/*
  The inactivity rule, in one place.

  - Only calendar days count, never hours. A day is judged once it is over, so there is always
    until midnight to log something.
  - A day is inactive when it has no workout and is not marked as a recovery day.
  - Nothing is judged before the first logged workout, or before the rule was switched on.
  - Changing the rule starts a new version. Earlier days keep the version they were judged by.
  - One stretch of inactivity can only trigger the penalty once.

  It is a plain function of the records, so logging a forgotten workout or marking a past recovery
  day takes a penalty back by itself.
*/

export type Lapse = {
  key: string;
  /** The training day before the gap. */
  lastActive: Day;
  /** The inactive days that reached the threshold. */
  days: Day[];
  /** Inactive days after that. */
  extra: Day[];
  /** The penalty applies from the start of this day. */
  startsOn: Day;
  rule: InactivityRule;
  /** The training day that ended it, or null while it lasts. */
  endedOn: Day | null;
};

export type Vigil = {
  state: "off" | "waiting" | "trained" | "recovery" | "clear" | "warning" | "lapsed";
  threshold: number;
  /** Inactive days so far. Today is not one of them until it is over. */
  counted: Day[];
  lastActive: Day | null;
  /** The day the penalty would start if nothing more is logged or marked. */
  dueOn: Day | null;
  lapse: Lapse | null;
};

export type Inactivity = { lapses: Lapse[]; now: Vigil };

export function scanInactivity(trainingDays: number[], recovery: Set<number>, rules: InactivityRule[], today: Day): Inactivity {
  const current = rules[rules.length - 1]!;
  const end = dayNumber(today);
  const first = trainingDays[0];
  const lapses: Lapse[] = [];
  const off: Vigil = { state: "off", threshold: current.threshold, counted: [], lastActive: null, dueOn: null, lapse: null };

  if (first === undefined || first > end) return { lapses, now: { ...off, state: current.on ? "waiting" : "off" } };

  const starts = rules.map((rule) => dayNumber(rule.from));
  let version = -1;
  let next = 0;
  let lastActive = first;
  let counted: number[] = [];
  /** The lapse of the gap we are in, open or not. */
  let lapse: Lapse | null = null;

  for (let day = first; day < end; day++) {
    while (version + 1 < rules.length && starts[version + 1]! <= day) {
      version++;
      if (!lapse) counted = [];
    }
    if (trainingDays[next] === day) {
      next++;
      if (lapse) lapse.endedOn = dayFrom(day);
      lapse = null;
      counted = [];
      lastActive = day;
      continue;
    }
    const rule = rules[version];
    if (!rule) continue;
    if (!rule.on) {
      if (!lapse) counted = [];
      continue;
    }
    if (recovery.has(day)) {
      if (rule.recovery === "restart" && !lapse) counted = [];
      continue;
    }
    if (lapse) {
      if (lapse.rule === rule) lapse.extra.push(dayFrom(day));
      continue;
    }
    counted.push(day);
    if (counted.length === rule.threshold) {
      lapse = {
        key: `lapse:${dayFrom(lastActive)}`,
        lastActive: dayFrom(lastActive),
        days: counted.map(dayFrom),
        extra: [],
        startsOn: dayFrom(day + 1),
        rule,
        endedOn: null,
      };
      lapses.push(lapse);
    }
  }
  // A version that starts today judges nothing yet, but it does reset the count.
  while (version + 1 < rules.length && starts[version + 1]! <= end) {
    version++;
    if (!lapse) counted = [];
  }

  const trainedToday = trainingDays[next] === end;
  if (trainedToday) {
    if (lapse) lapse.endedOn = today;
    lapse = null;
    counted = [];
    lastActive = end;
  }
  if (!current.on) return { lapses, now: { ...off, lastActive: dayFrom(lastActive) } };

  const allCounted = lapse ? [...lapse.days, ...lapse.extra] : counted.map(dayFrom);
  let dueOn: Day | null = null;
  if (!lapse) {
    let count = counted.length;
    for (let day = trainedToday ? end + 1 : end; day < end + 400; day++) {
      if (recovery.has(day)) {
        if (current.recovery === "restart") count = 0;
        continue;
      }
      if (++count >= current.threshold) {
        dueOn = dayFrom(day + 1);
        break;
      }
    }
  }
  const state: Vigil["state"] = trainedToday
    ? "trained"
    : recovery.has(end)
      ? "recovery"
      : lapse
        ? "lapsed"
        : counted.length >= current.threshold - 1
          ? "warning"
          : "clear";
  return { lapses, now: { state, threshold: current.threshold, counted: allCounted, lastActive: dayFrom(lastActive), dueOn, lapse } };
}
