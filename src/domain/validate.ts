import { AURA_COLORS, EMOTES, LAST_STAGE, STANCE_CHOICES } from "./avatar.ts";
import { defaultInactivity, defaultProfile, defaultSettings } from "./defaults.ts";
import { METRICS } from "./measure.ts";
import { isDay, isTimeZone } from "./time.ts";
import {
  RARITIES,
  type Achievement,
  type AvatarChoice,
  type Challenge,
  type Day,
  type Exercise,
  type ExerciseEntry,
  type InactivityRule,
  type Instant,
  type Measure,
  type Metric,
  type Milestone,
  type Profile,
  type Rank,
  type RecoveryDay,
  type SetEntry,
  type Settings,
  type Sources,
  type Unlock,
  type Workout,
  type XpRule,
} from "./types";

/*
  Checks data that comes from outside the app: a backup file, or settings saved by an older version.
  Anything unreadable is dropped or replaced by the default, never guessed.
*/

/** Limits the forms use too, so a value that can be typed can always be restored. */
export const LIMITS = {
  name: 80,
  description: 400,
  notes: 4000,
  weight: 2000,
  reps: 1000,
  sets: 60,
  entries: 60,
  xp: 5000,
  target: 1_000_000,
} as const;

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): string => (typeof value === "string" ? value.slice(0, max) : "");
const within = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const num = (value: unknown, min: number, max: number, fallback: number): number => (within(value, min, max) ? value : fallback);
const int = (value: unknown, min: number, max: number, fallback: number): number => Math.round(num(value, min, max, fallback));
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);
const oneOf = <T extends string | number>(value: unknown, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);
const idOf = (value: unknown): string | null => (typeof value === "string" && value.length > 0 && value.length <= 100 ? value : null);
const isInstant = (value: unknown): value is Instant => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value));
const instantOrNull = (value: unknown): Instant | null => (isInstant(value) ? value : null);
const dayOrNull = (value: unknown): Day | null => (isDay(value) ? value : null);

function readSet(value: unknown): SetEntry | null {
  if (!isRaw(value)) return null;
  const weight = within(value.weight, 0, LIMITS.weight) ? value.weight : null;
  const reps = within(value.reps, 0, LIMITS.reps) ? Math.round(value.reps) : null;
  return { weight, reps };
}

function readEntry(value: unknown): ExerciseEntry | null {
  if (!isRaw(value)) return null;
  const id = idOf(value.id);
  const exerciseId = idOf(value.exerciseId);
  if (!id || !exerciseId) return null;
  const sets = (Array.isArray(value.sets) ? value.sets : []).slice(0, LIMITS.sets).map(readSet).filter((set) => set !== null);
  return { id, exerciseId, unit: oneOf(value.unit, ["kg", "lb"], "kg"), sets, note: text(value.note, LIMITS.description) };
}

function readWorkout(value: unknown): Workout | null {
  if (!isRaw(value)) return null;
  const id = idOf(value.id);
  if (!id || !isDay(value.day) || !isInstant(value.createdAt)) return null;
  return {
    id,
    day: value.day,
    name: text(value.name, LIMITS.name),
    entries: (Array.isArray(value.entries) ? value.entries : []).slice(0, LIMITS.entries).map(readEntry).filter((entry) => entry !== null),
    notes: text(value.notes, LIMITS.notes),
    createdAt: value.createdAt,
    updatedAt: isInstant(value.updatedAt) ? value.updatedAt : value.createdAt,
  };
}

function readExercise(value: unknown): Exercise | null {
  if (!isRaw(value)) return null;
  const id = idOf(value.id);
  const name = text(value.name, LIMITS.name).trim();
  return id && name ? { id, name, createdAt: isInstant(value.createdAt) ? value.createdAt : new Date(0).toISOString() } : null;
}

const readRecovery = (value: unknown): RecoveryDay | null =>
  isRaw(value) && isDay(value.day) && isInstant(value.createdAt) ? { day: value.day, note: text(value.note, LIMITS.description), createdAt: value.createdAt } : null;

function readMeasure(value: unknown): Measure | null {
  if (!isRaw(value) || typeof value.metric !== "string" || !(value.metric in METRICS)) return null;
  const metric = value.metric as Metric;
  if (!within(value.target, 0.01, LIMITS.target)) return null;
  const exerciseId = idOf(value.exerciseId);
  if (METRICS[metric].needsExercise && !exerciseId) return null;
  const measure: Measure = { metric, target: value.target };
  if (within(value.weeks, 1, 1000)) measure.weeks = value.weeks;
  if (exerciseId) measure.exerciseId = exerciseId;
  if (value.unit === "kg" || value.unit === "lb") measure.unit = value.unit;
  if (typeof value.label === "string") measure.label = value.label.slice(0, 40);
  return measure;
}

function readGoal(value: unknown) {
  if (!isRaw(value)) return null;
  const id = idOf(value.id);
  const measure = readMeasure(value.measure);
  const name = text(value.name, LIMITS.name).trim();
  if (!id || !measure || !name || !isInstant(value.createdAt)) return null;
  return {
    raw: value,
    goal: {
      id,
      name,
      description: text(value.description, LIMITS.description),
      measure,
      progress: num(value.progress, 0, LIMITS.target, 0),
      deadline: dayOrNull(value.deadline),
      xp: int(value.xp, 0, LIMITS.xp, 0),
      createdAt: value.createdAt,
      updatedAt: isInstant(value.updatedAt) ? value.updatedAt : value.createdAt,
      completedAt: instantOrNull(value.completedAt),
    },
  };
}

function readMilestone(value: unknown): Milestone | null {
  const read = readGoal(value);
  return read && { ...read.goal, from: dayOrNull(read.raw.from) };
}

function readChallenge(value: unknown): Challenge | null {
  const read = readGoal(value);
  if (!read || !isDay(read.raw.startsOn)) return null;
  return { ...read.goal, startsOn: read.raw.startsOn, completion: oneOf(read.raw.completion, ["target", "player"], "target"), endedAt: instantOrNull(read.raw.endedAt) };
}

function readAchievement(value: unknown): Achievement | null {
  if (!isRaw(value)) return null;
  const id = idOf(value.id);
  const name = text(value.name, LIMITS.name).trim();
  if (!id || !name || !isInstant(value.createdAt)) return null;
  return {
    id,
    group: "own",
    name,
    description: text(value.description, LIMITS.description),
    rarity: oneOf(value.rarity, RARITIES, "common"),
    glyph: text(value.glyph, 40),
    measure: value.measure === null ? null : readMeasure(value.measure),
    title: text(value.title, 40),
    createdAt: value.createdAt,
    updatedAt: isInstant(value.updatedAt) ? value.updatedAt : value.createdAt,
  };
}

const readUnlock = (value: unknown): Unlock | null =>
  isRaw(value) && idOf(value.id) && isInstant(value.at) && isDay(value.day)
    ? { id: value.id as string, at: value.at, day: value.day, by: oneOf(value.by, ["app", "player"], "app") }
    : null;

/** The first avatar had seven forms, one for each rank. This is the stage each of them stands for now. */
const FORMS = [0, 1, 1, 2, 2, 3, 4];

/** Records from before the avatar do not have this part. */
const readAvatar = (value: unknown, base: AvatarChoice): AvatarChoice =>
  isRaw(value)
    ? {
        stage: within(value.stage, 0, LAST_STAGE) ? Math.round(value.stage) : within(value.form, 0, FORMS.length - 1) ? FORMS[Math.round(value.form)]! : null,
        stance: STANCE_CHOICES.find((one) => one.id === value.stance)?.id ?? base.stance,
        color: AURA_COLORS.find((one) => one.id === value.color)?.id ?? base.color,
        emote: EMOTES.find((one) => one.id === value.emote)?.id ?? null,
      }
    : base;

export function readProfile(value: unknown, now: Instant): Profile {
  const base = defaultProfile(now);
  if (!isRaw(value)) return base;
  return {
    name: text(value.name, 40),
    motto: text(value.motto, 120),
    crest: text(value.crest, 40) || base.crest,
    titleId: idOf(value.titleId),
    avatar: readAvatar(value.avatar, base.avatar),
    createdAt: isInstant(value.createdAt) ? value.createdAt : now,
  };
}

function readXpRule(value: unknown, fallback: XpRule): XpRule {
  const raw = isRaw(value) ? value : {};
  const rarity = isRaw(raw.rarity) ? raw.rarity : {};
  return {
    from: isInstant(raw.from) ? raw.from : "",
    workout: int(raw.workout, 0, LIMITS.xp, fallback.workout),
    record: int(raw.record, 0, LIMITS.xp, fallback.record),
    perDay: int(raw.perDay, 1, 10, fallback.perDay),
    rarity: Object.fromEntries(RARITIES.map((one) => [one, int(rarity[one], 0, LIMITS.xp, fallback.rarity[one])])) as XpRule["rarity"],
  };
}

function readInactivityRule(value: unknown, today: Day, now: Instant): InactivityRule {
  const base = defaultInactivity(today, now);
  if (!isRaw(value)) return base;
  const part = (key: string): Raw => (isRaw(value[key]) ? value[key] : {});
  return {
    from: isDay(value.from) ? value.from : today,
    at: isInstant(value.at) ? value.at : now,
    on: flag(value.on, base.on),
    threshold: int(value.threshold, 2, 60, base.threshold),
    xp: { on: flag(part("xp").on, base.xp.on), amount: int(part("xp").amount, 0, LIMITS.xp, base.xp.amount), perExtraDay: int(part("xp").perExtraDay, 0, LIMITS.xp, 0) },
    freeze: { on: flag(part("freeze").on, base.freeze.on), days: int(part("freeze").days, 1, 14, base.freeze.days) },
    streak: { on: flag(part("streak").on, base.streak.on) },
    dormant: { on: flag(part("dormant").on, base.dormant.on) },
    recovery: oneOf(value.recovery, ["pause", "restart"], base.recovery),
  };
}

/** Ranks have to start at level 1 and keep rising. If they do not, the default ones are used. */
function readRanks(value: unknown, fallback: Rank[]): Rank[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) return fallback;
  const ranks = value.map((one): Rank | null => {
    if (!isRaw(one) || !idOf(one.id) || !within(one.level, 1, 999)) return null;
    const name = text(one.name, 30).trim();
    return name ? { id: one.id as string, name, level: Math.round(one.level) } : null;
  });
  const valid = ranks.every((rank, i) => rank !== null && (i === 0 ? rank.level === 1 : rank.level > (ranks[i - 1]?.level ?? 0)));
  return valid ? (ranks as Rank[]) : fallback;
}

export function readSettings(value: unknown, today: Day, now: Instant): Settings {
  const base = defaultSettings(today, now);
  if (!isRaw(value)) return base;
  const part = (key: string): Raw => (isRaw(value[key]) ? value[key] : {});
  const [xp, levels, streak, achievements, look, sound] = [part("xp"), part("levels"), part("streak"), part("achievements"), part("look"), part("sound")];
  const xpRules = (Array.isArray(xp.rules) && xp.rules.length ? xp.rules : base.xp.rules).map((rule) => readXpRule(rule, base.xp.rules[0]!));
  xpRules[0]!.from = "";
  const inactivity = (Array.isArray(value.inactivity) && value.inactivity.length ? value.inactivity : base.inactivity).map((rule) => readInactivityRule(rule, today, now));
  return {
    timeZone: isTimeZone(value.timeZone) ? value.timeZone : base.timeZone,
    unit: oneOf(value.unit, ["kg", "lb"], base.unit),
    weekStart: oneOf(value.weekStart, [0, 1], base.weekStart),
    xp: {
      on: flag(xp.on, true),
      rules: xpRules.sort((a, b) => (a.from < b.from ? -1 : 1)),
      milestone: int(xp.milestone, 0, LIMITS.xp, base.xp.milestone),
      challenge: int(xp.challenge, 0, LIMITS.xp, base.xp.challenge),
    },
    levels: { first: int(levels.first, 10, 100_000, base.levels.first), step: int(levels.step, 0, 100_000, base.levels.step) },
    ranks: readRanks(value.ranks, base.ranks),
    inactivity: inactivity.sort((a, b) => (a.at < b.at ? -1 : 1)),
    streak: {
      on: flag(streak.on, true),
      mode: oneOf(streak.mode, ["days", "weeks"], base.streak.mode),
      gap: int(streak.gap, 1, 60, base.streak.gap),
      perWeek: int(streak.perWeek, 1, 7, base.streak.perWeek),
      recoveryCounts: flag(streak.recoveryCounts, false),
    },
    achievements: { on: flag(achievements.on, true), announce: oneOf(achievements.announce, ["card", "notice", "none"], "card"), hideLocked: flag(achievements.hideLocked, false) },
    milestones: { on: flag(part("milestones").on, true) },
    challenges: { on: flag(part("challenges").on, true) },
    look: { light: text(look.light, 20) || base.look.light, stone: text(look.stone, 20) || base.look.stone, motion: oneOf(look.motion, ["auto", "full", "calm", "still"], "auto") },
    avatar: { show: oneOf(part("avatar").show, ["everywhere", "main", "off"], base.avatar.show), effects: oneOf(part("avatar").effects, ["auto", "full", "light"], base.avatar.effects) },
    sound: { on: flag(sound.on, false), volume: num(sound.volume, 0, 1, base.sound.volume) },
  };
}

export type ReadResult = { ok: true; sources: Sources; skipped: number } | { ok: false; reason: "not-json" | "not-ours" | "too-new" };

export const BACKUP_VERSION = 1;

export function readBackup(file: string, today: Day, now: Instant): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(file);
  } catch {
    return { ok: false, reason: "not-json" };
  }
  if (!isRaw(raw) || raw.app !== "ascension" || !isRaw(raw.data)) return { ok: false, reason: "not-ours" };
  if (typeof raw.version !== "number" || raw.version > BACKUP_VERSION) return { ok: false, reason: "too-new" };
  const { data } = raw;
  let skipped = 0;
  const read = <T extends object>(value: unknown, reader: (one: unknown) => T | null, key: keyof T): T[] => {
    const kept = new Map<unknown, T>();
    for (const one of Array.isArray(value) ? value : []) {
      const record = reader(one);
      if (record) kept.set(record[key], record);
      else skipped++;
    }
    return [...kept.values()];
  };

  const exercises = read(data.exercises, readExercise, "id");
  const workouts = read(data.workouts, readWorkout, "id");
  const known = new Set(exercises.map((exercise) => exercise.id));
  for (const workout of workouts) {
    for (const { exerciseId } of workout.entries) {
      if (known.has(exerciseId)) continue;
      known.add(exerciseId);
      exercises.push({ id: exerciseId, name: "Unnamed exercise", createdAt: workout.createdAt });
    }
  }
  return {
    ok: true,
    skipped,
    sources: {
      workouts,
      exercises,
      recovery: read(data.recovery, readRecovery, "day"),
      achievements: read(data.achievements, readAchievement, "id"),
      unlocks: read(data.unlocks, readUnlock, "id"),
      milestones: read(data.milestones, readMilestone, "id"),
      challenges: read(data.challenges, readChallenge, "id"),
      profile: readProfile(data.profile, now),
      settings: readSettings(data.settings, today, now),
    },
  };
}
