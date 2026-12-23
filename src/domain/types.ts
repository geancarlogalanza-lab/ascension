import type { AuraColor } from "./avatar.ts";

/*
  Everything the app stores is a fact the player recorded or confirmed. Levels, XP, streaks,
  records and penalties are never stored: they are worked out from these facts (see derive.ts).
*/

/** A calendar date in the player's time zone, like "2026-12-22". */
export type Day = string;
/** A moment in time, from Date.toISOString(). Sorts correctly as text. */
export type Instant = string;
export type Id = string;

export type Unit = "kg" | "lb";

/* ------------------------------------------------------------------ training */

export type SetEntry = { weight: number | null; reps: number | null };

export type ExerciseEntry = {
  id: Id;
  exerciseId: Id;
  /** Kept with the entry, so changing the default unit never rewrites old workouts. */
  unit: Unit;
  sets: SetEntry[];
  note: string;
};

export type Workout = {
  id: Id;
  day: Day;
  name: string;
  entries: ExerciseEntry[];
  notes: string;
  createdAt: Instant;
  updatedAt: Instant;
};

export type Exercise = { id: Id; name: string; createdAt: Instant };

export type RecoveryDay = { day: Day; note: string; createdAt: Instant };

/* ------------------------------------------------------------------ goals */

export type Metric =
  | "workouts"
  | "days"
  | "sessions"
  | "weight"
  | "reps"
  | "streak"
  | "records"
  | "exercises"
  | "learned"
  | "level"
  | "recovery"
  | "returns"
  | "streak-records"
  | "milestones"
  | "challenges"
  | "consistency-challenges"
  | "manual";

export type Measure = {
  metric: Metric;
  target: number;
  /** Used instead of target when the streak is counted in weeks. */
  weeks?: number;
  exerciseId?: Id;
  unit?: Unit;
  /** What a manual target counts, such as "km". */
  label?: string;
};

export type Milestone = {
  id: Id;
  name: string;
  description: string;
  measure: Measure;
  /** Only used when the measure is manual. */
  progress: number;
  /** Count from this day, or from the first workout when null. */
  from: Day | null;
  deadline: Day | null;
  xp: number;
  createdAt: Instant;
  updatedAt: Instant;
  completedAt: Instant | null;
};

export type Challenge = {
  id: Id;
  name: string;
  description: string;
  measure: Measure;
  progress: number;
  startsOn: Day;
  deadline: Day | null;
  xp: number;
  /** "target" completes by itself. "player" waits for the player to say so. */
  completion: "target" | "player";
  createdAt: Instant;
  updatedAt: Instant;
  completedAt: Instant | null;
  /** Set when the player ends it without completing it. */
  endedAt: Instant | null;
};

/* ------------------------------------------------------------------ achievements */

export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];

export type AchievementGroup = "workouts" | "consistency" | "growth" | "own";

export type Achievement = {
  id: Id;
  group: AchievementGroup;
  name: string;
  description: string;
  rarity: Rarity;
  glyph: string;
  /** Null means only the player can unlock it. */
  measure: Measure | null;
  /** A title it grants, if any. */
  title: string;
  createdAt: Instant;
  updatedAt: Instant;
};

/** Written once, never removed by the app. Only the player can take one back. */
export type Unlock = { id: Id; at: Instant; day: Day; by: "app" | "player" };

/* ------------------------------------------------------------------ player and rules */

/** What the player picked for the avatar. What there is to pick from comes from the level. */
export type AvatarChoice = {
  /** An earlier stage to keep, or null to grow with every level. */
  stage: number | null;
  stance: string;
  /** The aura in its own violet, or in the light of the app. */
  color: AuraColor;
  /** What it does when it is tapped, or null for something different every time. */
  emote: string | null;
};

export type Profile = {
  name: string;
  motto: string;
  crest: string;
  /** A title id, or null to wear the current rank. */
  titleId: string | null;
  avatar: AvatarChoice;
  createdAt: Instant;
};

export type XpValues = {
  workout: number;
  /** Once per workout that holds a record, however many it holds. Never scales with weight. */
  record: number;
  rarity: Record<Rarity, number>;
  /** How many workouts on one day earn XP. Extra ones are still recorded. */
  perDay: number;
};

/** Values apply from a moment on, so changing them does not have to rewrite the past. */
export type XpRule = XpValues & { from: Instant };

export type LevelCurve = {
  /** XP from level 1 to level 2. */
  first: number;
  /** How much more each level costs than the one before it. */
  step: number;
};

export type Rank = { id: string; name: string; level: number };

export type InactivityRule = {
  /** The first day this version judges. Earlier days are never judged by it. */
  from: Day;
  at: Instant;
  on: boolean;
  threshold: number;
  xp: { on: boolean; amount: number; perExtraDay: number };
  freeze: { on: boolean; days: number };
  streak: { on: boolean };
  dormant: { on: boolean };
  /** "pause" leaves the count where it is, "restart" sends it back to zero. */
  recovery: "pause" | "restart";
};

export type StreakRule = {
  on: boolean;
  /** "days" counts training days in a chain. "weeks" counts weeks that reach a target. */
  mode: "days" | "weeks";
  /** Unmarked days off in a row the chain survives. */
  gap: number;
  perWeek: number;
  /** Whether a recovery day adds to the streak, or only protects it. */
  recoveryCounts: boolean;
};

export type Settings = {
  timeZone: string;
  unit: Unit;
  /** 1 is Monday, 0 is Sunday. */
  weekStart: 0 | 1;
  xp: { on: boolean; rules: XpRule[]; milestone: number; challenge: number };
  levels: LevelCurve;
  ranks: Rank[];
  inactivity: InactivityRule[];
  streak: StreakRule;
  achievements: { on: boolean; announce: "card" | "notice" | "none"; hideLocked: boolean };
  milestones: { on: boolean };
  challenges: { on: boolean };
  look: { light: string; stone: string; motion: "auto" | "full" | "calm" | "still" };
  /** "main" keeps it to the dashboard, the profile and new levels. */
  avatar: { show: "everywhere" | "main" | "off"; effects: "auto" | "full" | "light" };
  sound: { on: boolean; volume: number };
};

/* ------------------------------------------------------------------ all of it */

export type Sources = {
  workouts: Workout[];
  exercises: Exercise[];
  recovery: RecoveryDay[];
  achievements: Achievement[];
  unlocks: Unlock[];
  milestones: Milestone[];
  challenges: Challenge[];
  profile: Profile;
  settings: Settings;
};
