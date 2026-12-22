import { METRICS, targetOf } from "./measure.ts";
import { fromKg, type Best, type RecordEvent } from "./training.ts";
import type { Exercise, ExerciseEntry, Id, Measure, Milestone, SetEntry, Settings, Unit, Workout } from "./types";

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export const number = (value: number): string => decimal.format(value);
export const integer = (value: number): string => whole.format(value);
export const count = (value: number, one: string, many: string): string => `${number(value)} ${value === 1 ? one : many}`;
export const signed = (value: number): string => (value > 0 ? `+${integer(value)}` : value < 0 ? `-${integer(-value)}` : "0");

/** "a, b and c" */
export function list(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export const streakUnit = (settings: Settings, length: number): string =>
  settings.streak.mode === "weeks" ? (length === 1 ? "week" : "weeks") : length === 1 ? "training day" : "training days";

export const exerciseName = (exercises: Exercise[], id: Id | undefined): string =>
  exercises.find((exercise) => exercise.id === id)?.name ?? "a deleted exercise";

/** What a goal asks for, as one sentence without a full stop. */
export function describeMeasure(measure: Measure, exercises: Exercise[], settings: Settings): string {
  const target = targetOf(measure, settings);
  const amount = number(target);
  const exercise = () => exerciseName(exercises, measure.exerciseId);
  switch (measure.metric) {
    case "workouts":
      return target === 1 ? "Log a workout" : `Log ${amount} workouts`;
    case "days":
      return `Train on ${count(target, "day", "days")}`;
    case "sessions":
      return `Do ${exercise()} in ${count(target, "workout", "workouts")}`;
    case "weight":
      return `Lift ${amount} ${measure.unit ?? "kg"} on ${exercise()}`;
    case "reps":
      return `Do ${count(target, "rep", "reps")} of ${exercise()} in one set`;
    case "streak":
      return `Reach a streak of ${amount} ${streakUnit(settings, target)}`;
    case "records":
      return target === 1 ? "Set a personal record" : `Set ${amount} personal records`;
    case "exercises":
      return `Log ${amount} different exercises`;
    case "learned":
      return target === 1 ? "Log an exercise that was not in your first workout" : `Learn ${amount} new exercises`;
    case "level":
      return `Reach level ${amount}`;
    case "recovery":
      return target === 1 ? "Mark a recovery day" : `Mark ${amount} recovery days`;
    case "returns":
      return "Log a workout after an inactivity penalty";
    case "streak-records":
      return "Beat your longest streak, once it is at least 3";
    case "milestones":
      return target === 1 ? "Reach one of your milestones" : `Reach ${amount} of your milestones`;
    case "challenges":
      return target === 1 ? "Complete a challenge you created" : `Complete ${amount} challenges you created`;
    case "consistency-challenges":
      return "Complete a challenge about training days or a streak";
    case "manual":
      return target === 1 && !measure.label ? "Mark it as done yourself" : `Reach ${amount}${measure.label ? ` ${measure.label}` : ""}`;
  }
}

/** The line under a goal's name: its description, or what it asks for, unless the name already says that. */
export function describeGoal(goal: Pick<Milestone, "name" | "description" | "measure">, exercises: Exercise[], settings: Settings): string {
  const words = goal.description || describeMeasure(goal.measure, exercises, settings);
  return words.toLowerCase() === goal.name.toLowerCase() ? "" : words;
}

/** "34 of 50 workouts" */
export function describeAmount(measure: Measure, amount: number, settings: Settings): string {
  const target = targetOf(measure, settings);
  const [one, many] = METRICS[measure.metric].unit;
  const unit =
    measure.metric === "weight"
      ? (measure.unit ?? "kg")
      : measure.metric === "streak"
        ? streakUnit(settings, target)
        : measure.metric === "manual"
          ? (measure.label ?? "")
          : target === 1
            ? one
            : many;
  return `${number(amount)} of ${number(target)}${unit ? ` ${unit}` : ""}`;
}

export const formatWeight = (kg: number, unit: Unit): string => `${decimal.format(Math.round(fromKg(kg, unit) * 10) / 10)} ${unit}`;

/** "60 kg x 8", "12 reps" */
export function formatSet(set: SetEntry, unit: Unit): string {
  if (set.weight !== null && set.weight > 0) return set.reps === null ? `${number(set.weight)} ${unit}` : `${number(set.weight)} ${unit} x ${set.reps}`;
  return set.reps === null ? "" : count(set.reps, "rep", "reps");
}

export const formatBest = (best: Best): string => formatSet({ weight: best.weight, reps: best.reps }, best.unit);

/** "60 kg x 8, 8, 7" when the weight stays the same, otherwise each set in full. */
export function summarizeSets(entry: Pick<ExerciseEntry, "sets" | "unit">): string {
  const sets = entry.sets.filter((set) => set.weight !== null || set.reps !== null);
  if (!sets.length) return "";
  const groups: { weight: number | null; reps: (number | null)[] }[] = [];
  for (const set of sets) {
    const last = groups[groups.length - 1];
    if (last && last.weight === set.weight) last.reps.push(set.reps);
    else groups.push({ weight: set.weight, reps: [set.reps] });
  }
  return groups
    .map(({ weight, reps }) => {
      const known = reps.filter((value) => value !== null);
      if (weight === null || weight === 0) return `${known.join(", ")} ${known.length === 1 && known[0] === 1 ? "rep" : "reps"}`;
      if (!known.length) return reps.length > 1 ? `${number(weight)} ${entry.unit}, ${reps.length} sets` : `${number(weight)} ${entry.unit}`;
      return `${number(weight)} ${entry.unit} x ${reps.map((value) => value ?? "?").join(", ")}`;
    })
    .join(", then ");
}

export const workoutName = (workout: Workout): string => workout.name || "Workout";

export function summarizeWorkout(workout: Workout, exercises: Exercise[]): string {
  if (!workout.entries.length) return workout.notes ? workout.notes.split("\n")[0]! : "";
  return workout.entries.map((entry) => exerciseName(exercises, entry.exerciseId)).join(", ");
}

export function describeRecord(record: RecordEvent): string {
  return `${formatBest(record.best)}, up from ${formatBest(record.previous)}`;
}

/** How a streak works under the current rule. */
export function describeStreakRule(settings: Settings): string {
  const { mode, gap, perWeek, recoveryCounts } = settings.streak;
  if (mode === "weeks") {
    return `A streak counts weeks in a row with at least ${count(perWeek, "training day", "training days")}. ${recoveryCounts ? "Recovery days count towards that number, and a" : "A"} week with a recovery day in it never breaks the streak.`;
  }
  return `A streak counts training days. It survives up to ${count(gap, "day off", "days off")} in a row. ${recoveryCounts ? "Recovery days add to it." : "Recovery days are not days off, so they never break it."}`;
}
