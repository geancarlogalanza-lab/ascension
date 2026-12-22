import type { Derived } from "./derive.ts";
import type { RecordEvent } from "./training.ts";
import type { Achievement, Challenge, Milestone, Rank } from "./types";
import { rankAt, type XpEntry } from "./xp.ts";

/** What one change did, so the app can celebrate it, explain it, or preview it before it happens. */
export type Outcome = {
  /** A workout was added. */
  logged: boolean;
  /** XP entries that did not exist before. */
  gains: XpEntry[];
  /** Change in total XP, counting XP a freeze is holding. */
  net: number;
  total: { from: number; to: number };
  level: { from: number; to: number };
  /** Set when the change reached a new rank. */
  rank: Rank | null;
  records: { gained: RecordEvent[]; lost: number };
  achievements: Achievement[];
  milestones: Milestone[];
  challenges: Challenge[];
  /** XP a lifted freeze gave back, with what the change itself earned under it. */
  released: number;
  /** XP the freeze was already holding before the change. */
  held: number;
  /** A training day just ended a stretch of inactivity that had reached the penalty. */
  returned: boolean;
  penalties: { added: number; removed: number };
  streak: { from: number; to: number };
  /** The rules changed too, so a new level may come from them and not from anything that was done. */
  rules: boolean;
};

/** Completed now, and not before. */
const finished = <T extends { id: string; completedAt: string | null }>(before: T[], after: T[]): T[] => {
  if (before === after) return [];
  const done = new Set(before.filter((one) => one.completedAt).map((one) => one.id));
  return after.filter((one) => one.completedAt && !done.has(one.id));
};

export function compare(before: Derived, after: Derived): Outcome {
  const known = new Set(before.progress.entries.map((entry) => entry.key));
  const fresh = after.progress.entries.filter((entry) => !known.has(entry.key));
  const [from, to] = [before.progress, after.progress];
  const recordKey = (record: RecordEvent) => `${record.workoutId}:${record.exerciseId}`;
  const oldRecords = new Set(before.training.records.map(recordKey));
  const gainedRecords = after.training.records.filter((record) => !oldRecords.has(recordKey(record)));
  const oldLapses = new Map(before.inactivity.lapses.map((lapse) => [lapse.key, lapse]));
  const newLapses = after.inactivity.lapses.filter((lapse) => !oldLapses.has(lapse.key));
  const { ranks } = after.sources.settings;
  const rank = rankAt(to.level, ranks);
  const had = new Set(before.sources.unlocks.map((unlock) => unlock.id));
  const unlocked = new Set(after.sources.unlocks.flatMap((unlock) => (had.has(unlock.id) ? [] : unlock.id)));
  const logged = after.sources.workouts.length > before.sources.workouts.length;

  return {
    logged,
    gains: fresh.filter((entry) => entry.amount > 0 && entry.kind !== "thaw"),
    net: to.total + to.held - from.total - from.held,
    total: { from: from.total, to: to.total },
    level: { from: from.level, to: to.level },
    rank: to.level > from.level && rank.id !== rankAt(from.level, ranks).id ? rank : null,
    records: { gained: gainedRecords, lost: before.training.records.length + gainedRecords.length - after.training.records.length },
    achievements: after.achievements.filter((achievement) => unlocked.has(achievement.id)),
    milestones: finished(before.sources.milestones, after.sources.milestones),
    challenges: finished(before.sources.challenges, after.sources.challenges),
    released: fresh.reduce((sum, entry) => (entry.kind === "thaw" ? sum + entry.amount : sum), 0),
    held: from.held,
    returned: after.inactivity.lapses.some((lapse) => lapse.endedOn !== null && oldLapses.get(lapse.key)?.endedOn === null),
    penalties: { added: newLapses.length, removed: before.inactivity.lapses.length + newLapses.length - after.inactivity.lapses.length },
    streak: { from: before.streaks.current?.length ?? 0, to: after.streaks.current?.length ?? 0 },
    rules: before.sources.settings !== after.sources.settings,
  };
}
