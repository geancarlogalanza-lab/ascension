import type { Derived } from "./derive.ts";
import { addDays, dayIn, formatRange, formatShort } from "./time.ts";
import { rankAt } from "./xp.ts";
import type { Id, Instant } from "./types";
import { count, describeRecord, exerciseName, workoutName } from "./words.ts";

export type FeedKind = "workout" | "record" | "achievement" | "level" | "milestone" | "challenge" | "recovery" | "penalty" | "thaw";

export type FeedItem = {
  key: string;
  at: Instant;
  kind: FeedKind;
  ref: Id;
  /** XP it changed, or null when it has none to show. */
  xp: number | null;
  /** Earned during a freeze, so it was not added yet. */
  held: boolean;
  /** Which record of a workout, or which level. */
  detail: number;
};

/** When several things happen at once, what caused them reads as the oldest. */
const ORDER: Record<FeedKind, number> = { penalty: 0, recovery: 1, workout: 2, record: 3, thaw: 4, milestone: 5, challenge: 6, achievement: 7, level: 8 };

/** Everything that happened, newest first. */
export function buildFeed(derived: Derived): FeedItem[] {
  const { sources } = derived;
  const items: FeedItem[] = [];
  const xpOn = sources.settings.xp.on;
  const earned = new Map<string, { xp: number; held: boolean }>();
  if (xpOn) {
    for (const entry of derived.progress.entries) {
      const key = entry.kind === "penalty" ? entry.ref : entry.key;
      const before = earned.get(key);
      const xp = entry.kind === "penalty" ? entry.applied : entry.amount;
      earned.set(key, { xp: (before?.xp ?? 0) + xp, held: entry.held });
      if (entry.kind === "thaw" && entry.amount) {
        items.push({ key: entry.key, at: entry.at, kind: "thaw", ref: entry.ref, xp: entry.amount, held: false, detail: 0 });
      }
    }
    for (const up of derived.progress.levelUps) {
      items.push({ key: `level:${up.level}`, at: up.at, kind: "level", ref: up.key, xp: null, held: false, detail: up.level });
    }
  }
  const add = (kind: FeedKind, key: string, ref: Id, at: Instant, detail = 0, award: string | null = key) => {
    const xp = award === null ? undefined : earned.get(award);
    items.push({ key, at, kind, ref, xp: xp?.xp ?? null, held: xp?.held ?? false, detail });
  };

  for (const workout of sources.workouts) {
    add("workout", `workout:${workout.id}`, workout.id, workout.createdAt);
    derived.training.recordsIn.get(workout.id)?.forEach((_, i) => {
      add("record", `record:${workout.id}:${i}`, workout.id, workout.createdAt, i, i === 0 ? `record:${workout.id}` : null);
    });
  }
  for (const mark of sources.recovery) add("recovery", `recovery:${mark.day}`, mark.day, mark.createdAt);
  if (sources.settings.achievements.on) for (const unlock of sources.unlocks) add("achievement", `achievement:${unlock.id}`, unlock.id, unlock.at);
  for (const milestone of sources.milestones) if (milestone.completedAt) add("milestone", `milestone:${milestone.id}`, milestone.id, milestone.completedAt);
  for (const challenge of sources.challenges) if (challenge.completedAt) add("challenge", `challenge:${challenge.id}`, challenge.id, challenge.completedAt);
  const lapseStarts = new Map(derived.progress.entries.filter((entry) => entry.kind === "penalty" && entry.key === entry.ref).map((entry) => [entry.ref, entry.at]));
  for (const lapse of derived.inactivity.lapses) add("penalty", lapse.key, lapse.key, lapseStarts.get(lapse.key) ?? `${lapse.startsOn}T00:00:00.000Z`);

  return items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : ORDER[b.kind] - ORDER[a.kind] || b.detail - a.detail));
}

/** The words for one item. Written when it is shown, because most of a long history never is. */
export function describeItem(item: FeedItem, derived: Derived): { title: string; detail: string } {
  const { sources, today } = derived;
  const { settings } = sources;
  switch (item.kind) {
    case "workout": {
      const workout = sources.workouts.find((one) => one.id === item.ref);
      if (!workout) return { title: "Workout", detail: "" };
      const logged = dayIn(workout.createdAt, settings.timeZone);
      const parts = [
        workout.entries.length ? count(workout.entries.length, "exercise", "exercises") : "Workout logged",
        logged === workout.day ? "" : `for ${formatShort(workout.day, today)}`,
      ];
      return { title: workoutName(workout), detail: parts.filter(Boolean).join(", ") };
    }
    case "record": {
      const record = derived.training.recordsIn.get(item.ref)?.[item.detail];
      return record
        ? { title: `Record on ${exerciseName(sources.exercises, record.exerciseId)}`, detail: describeRecord(record) }
        : { title: "Personal record", detail: "" };
    }
    case "achievement":
      return { title: derived.achievements.find((one) => one.id === item.ref)?.name ?? "Achievement", detail: "Achievement unlocked" };
    case "milestone":
      return { title: sources.milestones.find((one) => one.id === item.ref)?.name ?? "Milestone", detail: "Milestone reached" };
    case "challenge":
      return { title: sources.challenges.find((one) => one.id === item.ref)?.name ?? "Challenge", detail: "Challenge completed" };
    case "level": {
      const rank = rankAt(item.detail, settings.ranks);
      return { title: `Level ${item.detail}`, detail: rank.level === item.detail && item.detail > 1 ? `New rank, ${rank.name}` : "Level increased" };
    }
    case "recovery": {
      const mark = sources.recovery.find((one) => one.day === item.ref);
      return { title: "Recovery day", detail: mark?.note || formatShort(item.ref, today) };
    }
    case "penalty": {
      const lapse = derived.inactivity.lapses.find((one) => one.key === item.ref);
      if (!lapse) return { title: "Inactivity penalty", detail: "" };
      const days = lapse.days.length + lapse.extra.length;
      const last = lapse.extra[lapse.extra.length - 1] ?? lapse.days[lapse.days.length - 1]!;
      const from = addDays(lapse.lastActive, 1);
      return { title: "Inactivity penalty", detail: `${days} days without a workout, ${formatRange(from, last, today)}` };
    }
    case "thaw":
      return { title: "Freeze lifted", detail: "Held XP was released" };
  }
}
