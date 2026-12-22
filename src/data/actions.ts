import { isBuiltIn } from "@/domain/achievements.ts";
import { defaultSettings } from "@/domain/defaults.ts";
import type { Outcome } from "@/domain/outcome.ts";
import { addDays, dayNumber } from "@/domain/time.ts";
import type {
  Achievement,
  AvatarChoice,
  Challenge,
  Day,
  Exercise,
  ExerciseEntry,
  Id,
  InactivityRule,
  Instant,
  Milestone,
  Profile,
  Settings,
  Sources,
  Unlock,
  Workout,
  XpValues,
} from "@/domain/types.ts";
import { nowInstant } from "./clock.ts";
import { commit, today, type Edit } from "./store.ts";

/* Everything a player can do. Each one is a plain description of how the records change. */

export function newId(): Id {
  // randomUUID is missing when the app is opened over plain http, for example on the same Wi-Fi.
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const put = <T extends { id: Id }>(list: T[], record: T): T[] =>
  list.some((one) => one.id === record.id) ? list.map((one) => (one.id === record.id ? record : one)) : [...list, record];
const without = <T extends { id: Id }>(list: T[], id: Id): T[] => list.filter((one) => one.id !== id);

/* ------------------------------------------------------------------ workouts */

export type DraftEntry = Omit<ExerciseEntry, "exerciseId"> & { exercise: string };
export type WorkoutDraft = Pick<Workout, "id" | "day" | "name" | "notes"> & { entries: DraftEntry[] };

export const nameKey = (name: string): string => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");

export const findExercise = (exercises: Exercise[], name: string): Exercise | undefined => {
  const key = nameKey(name);
  return exercises.find((exercise) => nameKey(exercise.name) === key);
};

const uses = (current: Sources, id: Id): boolean =>
  current.workouts.some((workout) => workout.entries.some((entry) => entry.exerciseId === id)) ||
  [...current.milestones, ...current.challenges, ...current.achievements].some((goal) => goal.measure?.exerciseId === id);

/** Drops exercises that only the old version of a workout mentioned, such as a corrected typo. */
function tidy(current: Sources, old: Workout | undefined): Sources {
  const orphans = (old?.entries ?? []).map((entry) => entry.exerciseId).filter((id) => !uses(current, id));
  return orphans.length ? { ...current, exercises: current.exercises.filter((exercise) => !orphans.includes(exercise.id)) } : current;
}

/** Finds an exercise by name, or adds it. */
function placeExercise(exercises: Exercise[], name: string, now: Instant): { exercises: Exercise[]; id: Id } {
  const known = findExercise(exercises, name);
  if (known) return { exercises, id: known.id };
  const exercise: Exercise = { id: newId(), name: name.trim().replace(/\s+/g, " "), createdAt: now };
  return { exercises: [...exercises, exercise], id: exercise.id };
}

export const savingWorkout =
  (draft: WorkoutDraft): Edit =>
  (current) => {
    const now = nowInstant();
    const old = current.workouts.find((workout) => workout.id === draft.id);
    let { exercises } = current;
    const entries = draft.entries
      .filter((entry) => nameKey(entry.exercise))
      .map(({ exercise: name, ...entry }): ExerciseEntry => {
        const placed = placeExercise(exercises, name, now);
        exercises = placed.exercises;
        return { ...entry, exerciseId: placed.id, note: entry.note.trim(), sets: entry.sets.filter((set) => set.weight !== null || set.reps !== null) };
      });
    const workout: Workout = {
      id: draft.id,
      day: draft.day,
      name: draft.name.trim(),
      notes: draft.notes.trim(),
      entries,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
    return tidy({ ...current, exercises, workouts: put(current.workouts, workout) }, old);
  };

export const deletingWorkout =
  (id: Id): Edit =>
  (current) =>
    tidy({ ...current, workouts: without(current.workouts, id) }, current.workouts.find((workout) => workout.id === id));

export const saveWorkout = (draft: WorkoutDraft): Promise<Outcome> => commit(savingWorkout(draft));
export const deleteWorkout = (id: Id): Promise<Outcome> => commit(deletingWorkout(id), { quiet: true });

/** Puts a deleted workout back exactly as it was, with the exercises it needs. */
export const restoreWorkout = (workout: Workout, exercises: Exercise[]): Promise<Outcome> =>
  commit(
    (current) => {
      const needed = new Set(workout.entries.map((entry) => entry.exerciseId));
      const missing = exercises.filter((exercise) => needed.has(exercise.id) && !current.exercises.some((one) => one.id === exercise.id));
      return { ...current, exercises: [...current.exercises, ...missing], workouts: put(current.workouts, workout) };
    },
    { quiet: true },
  );

/** Renames an exercise. If the new name is already taken, the two become one. */
export const renamingExercise =
  (id: Id, name: string): Edit =>
  (current) => {
    const twin = findExercise(current.exercises, name);
    if (!twin || twin.id === id) {
      return { ...current, exercises: current.exercises.map((one) => (one.id === id ? { ...one, name: name.trim().replace(/\s+/g, " ") } : one)) };
    }
    const now = nowInstant();
    const move = <T extends { measure: { exerciseId?: Id } | null; updatedAt: string }>(list: T[]): T[] =>
      list.map((one) => (one.measure?.exerciseId === id ? { ...one, measure: { ...one.measure, exerciseId: twin.id }, updatedAt: now } : one));
    return {
      ...current,
      exercises: without(current.exercises, id),
      workouts: current.workouts.map((workout) =>
        workout.entries.some((entry) => entry.exerciseId === id)
          ? { ...workout, updatedAt: now, entries: workout.entries.map((entry) => (entry.exerciseId === id ? { ...entry, exerciseId: twin.id } : entry)) }
          : workout,
      ),
      milestones: move(current.milestones),
      challenges: move(current.challenges),
      achievements: move(current.achievements),
    };
  };
export const renameExercise = (id: Id, name: string): Promise<Outcome> => commit(renamingExercise(id, name), { quiet: true });

/** Puts everything back the way it was. Only while nothing else was saved in between, and the answer says so. */
export async function goBack(before: Sources, after: Sources): Promise<boolean> {
  let back = false;
  await commit(
    (current) => {
      back = current === after;
      return back ? before : current;
    },
    { quiet: true },
  );
  return back;
}

/* ------------------------------------------------------------------ recovery days */

export const markingRecovery =
  (from: Day, to: Day, note = ""): Edit =>
  (current) => {
    const now = nowInstant();
    const marked = new Set(current.recovery.map((mark) => mark.day));
    const fresh = [];
    for (let day = from; dayNumber(day) <= dayNumber(to); day = addDays(day, 1)) if (!marked.has(day)) fresh.push({ day, note: note.trim(), createdAt: now });
    return fresh.length ? { ...current, recovery: [...current.recovery, ...fresh] } : current;
  };

export const markRecovery = (from: Day, to: Day = from, note = ""): Promise<Outcome> => commit(markingRecovery(from, to, note));
export const noteRecovery = (day: Day, note: string): Promise<Outcome> =>
  commit((current) => ({ ...current, recovery: current.recovery.map((mark) => (mark.day === day ? { ...mark, note: note.trim() } : mark)) }), { quiet: true });
export const unmarkingRecovery =
  (days: Day[]): Edit =>
  (current) => ({ ...current, recovery: current.recovery.filter((mark) => !days.includes(mark.day)) });
export const unmarkRecovery = (...days: Day[]): Promise<Outcome> => commit(unmarkingRecovery(days), { quiet: true });

/* ------------------------------------------------------------------ milestones and challenges */

type GoalList = "milestones" | "challenges";
type Goal<L extends GoalList> = L extends "milestones" ? Milestone : Challenge;

type Measured = Milestone | Challenge | Achievement;

/** Saves something with a condition. Its exercise is given by name, because it may not exist yet. */
const saveMeasured =
  <T extends Measured>(record: T, exercise: string, place: (current: Sources, record: T) => Sources): Edit =>
  (current) => {
    const now = nowInstant();
    const next = { ...record, updatedAt: now };
    if (!record.measure || !nameKey(exercise)) return place(current, next);
    const { exercises, id } = placeExercise(current.exercises, exercise, now);
    return place({ ...current, exercises }, { ...next, measure: { ...record.measure, exerciseId: id } });
  };

export const saveMilestone = (milestone: Milestone, exercise = ""): Promise<Outcome> =>
  commit(saveMeasured(milestone, exercise, (current, next) => ({ ...current, milestones: put(current.milestones, next) })));
export const saveChallenge = (challenge: Challenge, exercise = ""): Promise<Outcome> =>
  commit(saveMeasured(challenge, exercise, (current, next) => ({ ...current, challenges: put(current.challenges, next) })));

export const deletingGoal =
  (list: GoalList, id: Id): Edit =>
  (current) => ({ ...current, [list]: without<Milestone | Challenge>(current[list], id) });
export const deleteGoal = (list: GoalList, id: Id): Promise<Outcome> => commit(deletingGoal(list, id), { quiet: true });
/** Puts a deleted goal back exactly as it was. */
export const restoreGoal = <L extends GoalList>(list: L, goal: Goal<L>): Promise<Outcome> => commit((current) => ({ ...current, [list]: put<Goal<L>>(current[list] as Goal<L>[], goal) }), { quiet: true });

function changeGoal<L extends GoalList>(list: L, id: Id, change: (goal: Goal<L>) => Partial<Goal<L>>, quiet = false): Promise<Outcome> {
  return commit(
    (current) => ({
      ...current,
      [list]: (current[list] as Goal<L>[]).map((goal) => (goal.id === id ? { ...goal, ...change(goal), updatedAt: nowInstant() } : goal)),
    }),
    { quiet },
  );
}

export const setProgress = (list: GoalList, id: Id, progress: number): Promise<Outcome> => changeGoal(list, id, () => ({ progress }));
export const completeGoal = (list: GoalList, id: Id): Promise<Outcome> =>
  commit((current) => {
    const now = nowInstant();
    const complete = <T extends Milestone | Challenge>(goals: T[]): T[] => goals.map((goal) => (goal.id === id && !goal.completedAt ? { ...goal, completedAt: now, updatedAt: now } : goal));
    return list === "milestones" ? { ...current, milestones: complete(current.milestones) } : { ...current, challenges: complete(current.challenges) };
  });
export const reopenGoal = (list: GoalList, id: Id): Promise<Outcome> => changeGoal(list, id, () => ({ completedAt: null }), true);
export const endChallenge = (id: Id): Promise<Outcome> => changeGoal("challenges", id, () => ({ endedAt: nowInstant() }), true);
export const resumeChallenge = (id: Id, deadline: Day | null): Promise<Outcome> => changeGoal("challenges", id, () => ({ endedAt: null, deadline }), true);

/* ------------------------------------------------------------------ achievements */

export const saveAchievement = (achievement: Achievement, exercise = ""): Promise<Outcome> =>
  commit(saveMeasured<Achievement>({ ...achievement, group: "own" }, exercise, (current, next) => ({ ...current, achievements: put(current.achievements, next) })));

export const deleteAchievement = (id: Id): Promise<Outcome> =>
  isBuiltIn(id)
    ? Promise.reject(new Error("Built-in achievements cannot be deleted."))
    : commit((current) => ({ ...current, achievements: without(current.achievements, id), unlocks: without(current.unlocks, id) }), { quiet: true });

/** Puts a deleted achievement back exactly as it was, unlocked or not. */
export const restoreAchievement = (achievement: Achievement, unlock: Unlock | undefined): Promise<Outcome> =>
  commit(
    (current) => ({ ...current, achievements: put(current.achievements, achievement), unlocks: unlock ? put(current.unlocks, unlock) : current.unlocks }),
    { quiet: true },
  );

export const unlockAchievement = (id: Id): Promise<Outcome> =>
  commit((current) => {
    if (current.unlocks.some((unlock) => unlock.id === id)) return current;
    const unlock: Unlock = { id, at: nowInstant(), day: today.peek(), by: "player" };
    return { ...current, unlocks: [...current.unlocks, unlock] };
  });

export const lockAchievement = (id: Id): Promise<Outcome> => commit((current) => ({ ...current, unlocks: without(current.unlocks, id) }), { quiet: true });

/* ------------------------------------------------------------------ player and rules */

export const saveProfile = (change: Partial<Profile>): Promise<Outcome> => commit((current) => ({ ...current, profile: { ...current.profile, ...change } }), { quiet: true });
/** What the player chose for the avatar. */
export const saveAvatar = (change: Partial<AvatarChoice>): Promise<Outcome> =>
  commit((current) => ({ ...current, profile: { ...current.profile, avatar: { ...current.profile.avatar, ...change } } }), { quiet: true });

export const changingSettings =
  (change: Partial<Settings>): Edit =>
  (current) => ({ ...current, settings: { ...current.settings, ...change } });
export const saveSettings = (change: Partial<Settings>): Promise<Outcome> => commit(changingSettings(change));

/** The settings that hold several values of their own. */
type Group = { [K in keyof Settings]: Settings[K] extends readonly unknown[] ? never : Settings[K] extends object ? K : never }[keyof Settings];
/** Some values of one group. They go into what is saved by then, so two quick changes never undo each other. */
export const saveGroup = <K extends Group>(group: K, change: Partial<Settings[K]>): Promise<Outcome> =>
  commit((current) => changingSettings({ [group]: { ...current.settings[group], ...change } })(current));

/** New XP values, either from now on or for everything that was ever logged. */
export const changingXp =
  (values: XpValues, scope: "future" | "all", goals?: Pick<Settings["xp"], "milestone" | "challenge">): Edit =>
  (current) => {
    const { xp } = current.settings;
    const rules = scope === "all" ? [{ ...values, from: "" }] : [...xp.rules, { ...values, from: nowInstant() }];
    return changingSettings({ xp: { ...xp, ...goals, rules } })(current);
  };
export const saveXp = (...change: Parameters<typeof changingXp>): Promise<Outcome> => commit(changingXp(...change), { quiet: true });

/** Starts a new version of the inactivity rule today, so days that already passed keep the old one. */
export const changingInactivity =
  (change: Partial<InactivityRule>): Edit =>
  (current) => {
    const rules = current.settings.inactivity;
    const last = rules[rules.length - 1]!;
    const next: InactivityRule = { ...last, ...change, from: today.peek(), at: nowInstant() };
    return changingSettings({ inactivity: last.from === next.from ? [...rules.slice(0, -1), next] : [...rules, next] })(current);
  };
export const saveInactivity = (change: Partial<InactivityRule>): Promise<Outcome> => commit(changingInactivity(change), { quiet: true });

/** Every rule of the game the way it was on the first day. Records are not touched. */
export const resettingRules: Edit = (current) => {
  const { xp, levels, ranks, streak, inactivity } = defaultSettings(today.peek(), nowInstant());
  return changingInactivity(inactivity[0]!)(changingSettings({ xp, levels, ranks, streak })(current));
};
export const resetRules = (): Promise<Outcome> => commit(resettingRules, { quiet: true });
