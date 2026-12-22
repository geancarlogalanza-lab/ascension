import type { Lapse } from "./inactivity.ts";
import { addDays, dayIn, startOfDay } from "./time.ts";
import type { TrainingIndex } from "./training.ts";
import type { Achievement, Challenge, Day, Id, InactivityRule, Instant, LevelCurve, Milestone, Rank, Unlock, XpRule } from "./types";

/*
  XP is never added to a counter. The total is worked out by replaying everything that earns or
  costs XP, in the order it happened. Every entry comes from exactly one record and carries that
  record's id, so nothing can be awarded twice, and deleting a record takes its XP with it.
*/

/* ------------------------------------------------------------------ levels */

/** Total XP at which a level begins. */
export function xpAtLevel(level: number, curve: LevelCurve): number {
  const steps = level - 1;
  return curve.first * steps + (curve.step * steps * (steps - 1)) / 2;
}

/** XP needed to go from this level to the next. */
export const xpForNext = (level: number, curve: LevelCurve): number => curve.first + curve.step * (level - 1);

export function levelAt(total: number, curve: LevelCurve): number {
  const { first, step } = curve;
  let steps: number;
  if (step === 0) steps = total / first;
  else {
    const b = first - step / 2;
    steps = (-b + Math.sqrt(b * b + 2 * step * total)) / step;
  }
  let level = Math.max(1, Math.floor(steps) + 1);
  // The square root can land a hair off a whole number.
  while (xpAtLevel(level + 1, curve) <= total) level++;
  while (level > 1 && xpAtLevel(level, curve) > total) level--;
  return level;
}

export function rankAt(level: number, ranks: Rank[]): Rank {
  let current = ranks[0]!;
  for (const rank of ranks) if (rank.level <= level) current = rank;
  return current;
}

export const nextRank = (level: number, ranks: Rank[]): Rank | null => ranks.find((rank) => rank.level > level) ?? null;

export function valuesAt(rules: XpRule[], at: Instant): XpRule {
  for (let i = rules.length - 1; i > 0; i--) if (rules[i]!.from <= at) return rules[i]!;
  return rules[0]!;
}

/* ------------------------------------------------------------------ the replay */

export type XpKind = "penalty" | "workout" | "record" | "milestone" | "challenge" | "achievement" | "thaw";

export type XpEntry = {
  /** Unique, and made from the record it belongs to. */
  key: string;
  kind: XpKind;
  ref: Id;
  at: Instant;
  day: Day;
  /** What it is worth by the rules. Negative for a penalty. */
  amount: number;
  /** What it changed. A penalty stops at the start of the level, and frozen XP waits. */
  applied: number;
  held: boolean;
  total: number;
  level: number;
};

export type LevelUp = { level: number; at: Instant; day: Day; key: string };

export type Progress = {
  total: number;
  level: number;
  /** XP into the current level, and the size of that level. */
  into: number;
  need: number;
  /** XP waiting for a freeze to lift, and the training days left until it does. */
  held: number;
  frozen: number;
  entries: XpEntry[];
  levelUps: LevelUp[];
  bySource: Record<Exclude<XpKind, "thaw">, number>;
};

export type ReplayInput = {
  index: TrainingIndex;
  achievements: Achievement[];
  unlocks: Unlock[];
  milestones: Milestone[];
  challenges: Challenge[];
  lapses: Lapse[];
  inactivity: InactivityRule[];
  xpRules: XpRule[];
  curve: LevelCurve;
  timeZone: string;
};

type Step = { key: string; kind: XpKind | "lift"; ref: Id; at: Instant; day: Day; amount: number; lapse?: Lapse };

const ORDER: Record<Step["kind"], number> = {
  lift: 0,
  penalty: 1,
  workout: 2,
  record: 3,
  milestone: 4,
  challenge: 5,
  achievement: 6,
  thaw: 7,
};

function collect(input: ReplayInput): Step[] {
  const { index, xpRules, timeZone } = input;
  const steps: Step[] = [];

  for (const sameDay of index.byDay.values()) {
    sameDay.forEach((workout, position) => {
      const values = valuesAt(xpRules, workout.createdAt);
      const base = { ref: workout.id, at: workout.createdAt, day: workout.day };
      if (position < values.perDay) steps.push({ ...base, key: `workout:${workout.id}`, kind: "workout", amount: values.workout });
      if (index.recordsIn.has(workout.id)) steps.push({ ...base, key: `record:${workout.id}`, kind: "record", amount: values.record });
    });
  }

  const byId = new Map(input.achievements.map((achievement) => [achievement.id, achievement]));
  for (const unlock of input.unlocks) {
    const achievement = byId.get(unlock.id);
    if (!achievement) continue;
    const amount = valuesAt(xpRules, unlock.at).rarity[achievement.rarity];
    steps.push({ key: `achievement:${unlock.id}`, kind: "achievement", ref: unlock.id, at: unlock.at, day: unlock.day, amount });
  }
  for (const kind of ["milestone", "challenge"] as const) {
    for (const goal of kind === "milestone" ? input.milestones : input.challenges) {
      if (goal.completedAt === null) continue;
      steps.push({ key: `${kind}:${goal.id}`, kind, ref: goal.id, at: goal.completedAt, day: dayIn(goal.completedAt, timeZone), amount: goal.xp });
    }
  }

  for (const lapse of input.lapses) {
    const { xp } = lapse.rule;
    steps.push({
      key: lapse.key,
      kind: "penalty",
      ref: lapse.key,
      at: startOfDay(lapse.startsOn, timeZone),
      day: lapse.startsOn,
      amount: xp.on ? 0 - xp.amount : 0,
      lapse,
    });
    if (!xp.on || !xp.perExtraDay) continue;
    for (const day of lapse.extra) {
      const applies = addDays(day, 1);
      steps.push({ key: `${lapse.key}:${day}`, kind: "penalty", ref: lapse.key, at: startOfDay(applies, timeZone), day: applies, amount: -xp.perExtraDay });
    }
  }
  // Switching the freeze off lifts one that is still in force.
  for (const rule of input.inactivity) {
    if (!rule.on || !rule.freeze.on) steps.push({ key: `lift:${rule.at}`, kind: "lift", ref: "", at: rule.at, day: rule.from, amount: 0 });
  }

  return steps.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : ORDER[a.kind] - ORDER[b.kind]));
}

export function replayXp(input: ReplayInput): Progress {
  const { curve } = input;
  const entries: XpEntry[] = [];
  const levelUps: LevelUp[] = [];
  const bySource: Progress["bySource"] = { penalty: 0, workout: 0, record: 0, milestone: 0, challenge: 0, achievement: 0 };
  let total = 0;
  let level = 1;
  let held = 0;
  let frozen = 0;
  let frozenFrom: Day = "";
  let thawedOn: Day = "";

  const push = (step: Omit<Step, "kind" | "lapse"> & { kind: XpKind }, applied: number, isHeld: boolean) => {
    total += applied;
    while (total >= xpAtLevel(level + 1, curve)) {
      level++;
      levelUps.push({ level, at: step.at, day: step.day, key: step.key });
    }
    entries.push({ key: step.key, kind: step.kind, ref: step.ref, at: step.at, day: step.day, amount: step.amount, applied, held: isHeld, total, level });
  };
  const release = (step: Step) => {
    frozen = 0;
    const amount = held;
    held = 0;
    push({ key: `thaw:${step.key}`, kind: "thaw", ref: step.ref, at: step.at, day: step.day, amount }, amount, false);
  };

  for (const step of collect(input)) {
    if (step.kind === "lift") {
      if (frozen) release(step);
      continue;
    }
    const entry = step as Step & { kind: XpKind };
    if (step.kind === "penalty") {
      // A penalty can use up progress inside a level. It can never take the level itself.
      const room = total - xpAtLevel(level, curve);
      const taken = Math.min(0 - step.amount, room);
      bySource.penalty -= taken;
      push(entry, 0 - taken, false);
      if (step.lapse?.rule.freeze.on) {
        frozen = step.lapse.rule.freeze.days;
        frozenFrom = step.lapse.startsOn;
        thawedOn = "";
      }
      continue;
    }
    if (step.kind !== "thaw") bySource[step.kind] += step.amount;
    if (!frozen) {
      push(entry, step.amount, false);
      continue;
    }
    held += step.amount;
    push(entry, 0, true);
    if (step.kind === "workout" && step.day >= frozenFrom && step.day !== thawedOn) {
      thawedOn = step.day;
      frozen--;
      if (!frozen) release(step);
    }
  }

  return { total, level, into: total - xpAtLevel(level, curve), need: xpForNext(level, curve), held, frozen, entries, levelUps, bySource };
}
