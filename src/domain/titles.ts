import type { Derived } from "./derive.ts";
import type { Achievement, Rank } from "./types";
import { describeMeasure } from "./words.ts";

export type Title = {
  id: string;
  text: string;
  unlocked: boolean;
  /** What it takes, as a sentence. */
  requirement: string;
  rank: Rank | null;
  achievement: Achievement | null;
};

/** Every title there is, ranks first. Some come from levels, the rest from achievements. */
export function titlesOf(derived: Derived): Title[] {
  const { settings, unlocks, exercises } = derived.sources;
  const titles: Title[] = [];
  if (settings.xp.on) {
    const { level } = derived.progress;
    for (const rank of settings.ranks) {
      titles.push({ id: `rank:${rank.id}`, text: rank.name, unlocked: level >= rank.level, requirement: rank.level === 1 ? "Yours from the start." : `Reach level ${rank.level}.`, rank, achievement: null });
    }
  }
  if (settings.achievements.on) {
    const unlocked = new Set(unlocks.map((unlock) => unlock.id));
    for (const achievement of derived.achievements) {
      if (!achievement.title) continue;
      const how = achievement.measure ? `${describeMeasure(achievement.measure, exercises, settings)}.` : "You unlock it yourself.";
      titles.push({ id: `achievement:${achievement.id}`, text: achievement.title, unlocked: unlocked.has(achievement.id), requirement: `Unlock ${achievement.name}. ${how}`, rank: null, achievement });
    }
  }
  return titles;
}

/** The title being worn. One that is no longer unlocked falls back to the current rank. */
export function wornTitle(derived: Derived): string {
  const { profile, settings } = derived.sources;
  const chosen = profile.titleId && titlesOf(derived).find((title) => title.id === profile.titleId && title.unlocked);
  return chosen ? chosen.text : settings.xp.on ? derived.rank.name : "";
}
