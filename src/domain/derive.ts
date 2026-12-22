import { BUILT_IN } from "./achievements.ts";
import { scanInactivity, type Inactivity } from "./inactivity.ts";
import { amountOf, isReached, targetOf, windowOf, type World } from "./measure.ts";
import { findStreaks, type Streaks } from "./streaks.ts";
import { dayIn, dayNumber } from "./time.ts";
import { indexTraining, type TrainingIndex } from "./training.ts";
import type { Achievement, Challenge, Day, Instant, Milestone, RecoveryDay, Sources, Unlock } from "./types";
import { rankAt, replayXp, type Progress } from "./xp.ts";

/**
 * Remembers the last few answers by the identity of the inputs. Records are never changed in place,
 * so an unchanged list means an unchanged answer. Opening a page or typing in a form costs nothing.
 */
export function memo<A extends readonly unknown[], R>(compute: (...input: A) => R, keep = 3): (...input: A) => R {
  const seen: { input: A; output: R }[] = [];
  return (...input) => {
    const hit = seen.findIndex((entry) => entry.input.every((value, i) => Object.is(value, input[i])));
    if (hit >= 0) {
      const [entry] = seen.splice(hit, 1);
      seen.unshift(entry!);
      return entry!.output;
    }
    const output = compute(...input);
    seen.unshift({ input, output });
    if (seen.length > keep) seen.pop();
    return output;
  };
}

const trainingOf = memo(indexTraining);
const recoveryOf = memo((marks: RecoveryDay[]) => new Set(marks.map((mark) => dayNumber(mark.day))));
const inactivityOf = memo(scanInactivity);
const streaksOf = memo(findStreaks);
const achievementsOf = memo((own: Achievement[]) => [...BUILT_IN, ...own]);
const progressOf = memo(
  (
    index: TrainingIndex,
    achievements: Achievement[],
    unlocks: Unlock[],
    milestones: Milestone[],
    challenges: Challenge[],
    lapses: Inactivity["lapses"],
    inactivity: Sources["settings"]["inactivity"],
    xpRules: Sources["settings"]["xp"]["rules"],
    curve: Sources["settings"]["levels"],
    timeZone: string,
  ) => replayXp({ index, achievements, unlocks, milestones, challenges, lapses, inactivity, xpRules, curve, timeZone }),
);

/** Everything worked out from the records. Each part is only computed when something reads it. */
export class Derived {
  constructor(
    readonly sources: Sources,
    readonly today: Day,
  ) {}

  get training(): TrainingIndex {
    return trainingOf(this.sources.workouts);
  }
  get recovery(): Set<number> {
    return recoveryOf(this.sources.recovery);
  }
  get inactivity(): Inactivity {
    return inactivityOf(this.training.days, this.recovery, this.sources.settings.inactivity, this.today);
  }
  get streaks(): Streaks {
    const { streak, weekStart } = this.sources.settings;
    return streaksOf(this.training.days, this.recovery, streak, this.inactivity.lapses, weekStart, this.today);
  }
  get achievements(): Achievement[] {
    return achievementsOf(this.sources.achievements);
  }
  get progress(): Progress {
    const { unlocks, milestones, challenges, settings } = this.sources;
    return progressOf(
      this.training,
      this.achievements,
      unlocks,
      milestones,
      challenges,
      this.inactivity.lapses,
      settings.inactivity,
      settings.xp.rules,
      settings.levels,
      settings.timeZone,
    );
  }
  get rank() {
    return rankAt(this.progress.level, this.sources.settings.ranks);
  }
  get world(): World {
    const { milestones, challenges, settings } = this.sources;
    return {
      index: this.training,
      recovery: this.recovery,
      lapses: this.inactivity.lapses,
      streaks: this.streaks,
      level: () => this.progress.level,
      milestones,
      challenges,
      settings,
      today: this.today,
    };
  }

  goal(goal: Milestone | Challenge): { amount: number; target: number; share: number; reached: boolean } {
    return share(amountOf(goal.measure, this.world, windowOf(goal), goal.progress), targetOf(goal.measure, this.sources.settings));
  }
  achievement(achievement: Achievement): { amount: number; target: number; share: number; reached: boolean } | null {
    if (!achievement.measure) return null;
    return share(amountOf(achievement.measure, this.world), targetOf(achievement.measure, this.sources.settings));
  }
}

const share = (amount: number, target: number) => ({
  amount,
  target,
  share: target > 0 ? Math.min(1, Math.max(0, amount / target)) : 1,
  reached: isReached(amount, target),
});

export type Settled = { sources: Sources; unlocks: Unlock[]; milestones: Milestone[]; challenges: Challenge[] };

/**
 * Finds what the records have earned but nobody has written down yet: achievements to unlock and
 * goals to complete. One can lead to another, so it repeats until nothing changes. Running it again
 * on its own result finds nothing.
 */
export function settle(input: Sources, now: Instant): Settled {
  const today = dayIn(now, input.settings.timeZone);
  const found: Settled = { sources: input, unlocks: [], milestones: [], challenges: [] };

  for (let round = 0; round < 10; round++) {
    const { sources } = found;
    const derived = new Derived(sources, today);
    const next: Partial<Sources> = {};

    if (sources.settings.milestones.on) {
      const done = sources.milestones.filter((milestone) => !milestone.completedAt && derived.goal(milestone).reached);
      if (done.length) {
        const completed = new Map(done.map((milestone) => [milestone.id, { ...milestone, completedAt: now }]));
        next.milestones = sources.milestones.map((milestone) => completed.get(milestone.id) ?? milestone);
        found.milestones.push(...completed.values());
      }
    }
    if (sources.settings.challenges.on) {
      const done = sources.challenges.filter(
        (challenge) =>
          !challenge.completedAt &&
          !challenge.endedAt &&
          challenge.completion === "target" &&
          challenge.startsOn <= today &&
          derived.goal(challenge).reached,
      );
      if (done.length) {
        const completed = new Map(done.map((challenge) => [challenge.id, { ...challenge, completedAt: now }]));
        next.challenges = sources.challenges.map((challenge) => completed.get(challenge.id) ?? challenge);
        found.challenges.push(...completed.values());
      }
    }
    if (sources.settings.achievements.on) {
      const unlocked = new Set(sources.unlocks.map((unlock) => unlock.id));
      const fresh = derived.achievements
        .filter((achievement) => !unlocked.has(achievement.id) && derived.achievement(achievement)?.reached)
        .map((achievement): Unlock => ({ id: achievement.id, at: now, day: today, by: "app" }));
      if (fresh.length) {
        next.unlocks = [...sources.unlocks, ...fresh];
        found.unlocks.push(...fresh);
      }
    }
    if (!next.milestones && !next.challenges && !next.unlocks) break;
    found.sources = { ...sources, ...next };
  }
  return found;
}
