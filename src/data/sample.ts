import { emptySources } from "@/domain/defaults.ts";
import { settle } from "@/domain/derive.ts";
import { addDays, HOME_ZONE, dayIn, startOfDay } from "@/domain/time.ts";
import type { Challenge, Day, Exercise, ExerciseEntry, Instant, Milestone, SetEntry, Sources, Workout } from "@/domain/types.ts";

/*
  Seven months of made-up training, for looking around before starting. It is played through day by
  day with the real rules, so every level, streak and penalty in it is one the app worked out.
*/

type Lift = { name: string; from: number | null; to: number | null; reps: [number, number]; sets: number; step: number };

const PLANS: { name: string; lifts: Lift[] }[] = [
  {
    name: "Push day",
    lifts: [
      { name: "Bench press", from: 50, to: 77.5, reps: [5, 9], sets: 4, step: 2.5 },
      { name: "Overhead press", from: 27.5, to: 42.5, reps: [5, 9], sets: 3, step: 2.5 },
      { name: "Triceps pushdown", from: 20, to: 30, reps: [10, 14], sets: 3, step: 2.5 },
    ],
  },
  {
    name: "Pull day",
    lifts: [
      { name: "Pull-up", from: null, to: null, reps: [4, 11], sets: 4, step: 1 },
      { name: "Barbell row", from: 45, to: 65, reps: [6, 10], sets: 4, step: 2.5 },
      { name: "Biceps curl", from: 10, to: 16, reps: [8, 12], sets: 3, step: 1 },
    ],
  },
  {
    name: "Leg day",
    lifts: [
      { name: "Squat", from: 65, to: 105, reps: [5, 8], sets: 4, step: 5 },
      { name: "Romanian deadlift", from: 60, to: 85, reps: [7, 10], sets: 3, step: 5 },
      { name: "Calf raise", from: 50, to: 70, reps: [12, 16], sets: 3, step: 5 },
    ],
  },
];
const LATER = ["Dips", "Farmer's walk", "Face pull", "Front squat"];

/** The same numbers every time. */
function dice(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleSources(now: Instant): Sources {
  const DAYS = 212;
  const today = dayIn(now, HOME_ZONE);
  const start = addDays(today, -DAYS);
  const roll = dice(41);
  const moment = (day: Day, hour: number): Instant => {
    const at = new Date(Date.parse(startOfDay(day, HOME_ZONE)) + hour * 3_600_000).toISOString();
    return at < now ? at : new Date(Date.parse(now) - 60_000).toISOString();
  };

  let state = emptySources(start, moment(start, 8));
  state = { ...state, profile: { ...state.profile, name: "Alon", motto: "One floor at a time", crest: "phoenix" } };
  const change = (at: Instant, edit: (current: Sources) => Sources) => {
    state = settle(edit(state), at).sources;
  };

  let serial = 0;
  const id = (kind: string) => `sample-${kind}-${++serial}`;
  const exercise = (name: string, at: Instant): string => {
    const known = state.exercises.find((one) => one.name === name);
    if (known) return known.id;
    const fresh: Exercise = { id: id("exercise"), name, createdAt: at };
    state = { ...state, exercises: [...state.exercises, fresh] };
    return fresh.id;
  };
  const milestone = (part: Partial<Milestone> & Pick<Milestone, "name" | "measure">, at: Instant): Milestone => ({
    id: id("milestone"), description: "", progress: 0, from: null, deadline: null, xp: 150, createdAt: at, updatedAt: at, completedAt: null, ...part,
  });
  const challenge = (part: Partial<Challenge> & Pick<Challenge, "name" | "measure" | "startsOn">, at: Instant): Challenge => ({
    id: id("challenge"), description: "", progress: 0, deadline: null, xp: 200, completion: "target", createdAt: at, updatedAt: at, completedAt: null, endedAt: null, ...part,
  });

  // Days off that were rest, a trip without a gym, and the last few days.
  const resting = new Set([47, 48, 49, 50, 118, 163, 191, 192].map((day) => addDays(start, day)));
  const away = (day: number) => (day >= 88 && day <= 93) || (day >= 140 && day <= 143);
  const heaviest = new Map<string, number>();
  let turn = 0;
  let sinceLast = 9;

  for (let i = 0; i <= DAYS; i++) {
    const day = addDays(start, i);
    const evening = moment(day, 18 + Math.floor(roll() * 3) + roll());
    if (i === 6) change(moment(day, 9), (now) => ({ ...now, milestones: [milestone({ name: "Bench 60 kg", measure: { metric: "weight", target: 60, unit: "kg", exerciseId: exercise("Bench press", evening) } }, moment(day, 9)), milestone({ name: "Thirty workouts", description: "Enough to call it a habit.", measure: { metric: "workouts", target: 30 } }, moment(day, 9))], exercises: state.exercises }));
    if (i === 60) change(moment(day, 9), (now) => ({ ...now, challenges: [...now.challenges, challenge({ name: "Twelve days in a month", description: "Any twelve. No fixed days.", measure: { metric: "days", target: 12 }, startsOn: day, deadline: addDays(day, 31) }, moment(day, 9))] }));
    if (i === 110) change(moment(day, 9), (now) => ({ ...now, milestones: [...now.milestones, milestone({ name: "Bench 80 kg", description: "My own body weight.", measure: { metric: "weight", target: 80, unit: "kg", exerciseId: exercise("Bench press", evening) }, xp: 300 }, moment(day, 9)), milestone({ name: "Finish the mobility book", measure: { metric: "manual", target: 240, label: "pages" }, progress: 150 }, moment(day, 9))] }));
    if (i === 150) change(moment(day, 20), (now) => ({ ...now, achievements: [{ id: "sample-away", group: "own", name: "Trained out of town", description: "Found a gym in a city I had never been to.", rarity: "rare", glyph: "compass", measure: null, title: "the Wanderer", createdAt: moment(day, 20), updatedAt: moment(day, 20) }], unlocks: [...now.unlocks, { id: "sample-away", at: moment(day, 20), day, by: "player" }] }));
    if (i === 185) change(moment(day, 9), (now) => ({ ...now, challenges: [...now.challenges, challenge({ name: "Twenty workouts in six weeks", measure: { metric: "workouts", target: 20 }, startsOn: day, deadline: addDays(day, 41) }, moment(day, 9))] }));

    if (resting.has(day)) {
      change(moment(day, 10), (now) => ({ ...now, recovery: [...now.recovery, { day, note: i === 47 ? "Down with the flu" : "", createdAt: moment(day, 10) }] }));
      continue;
    }
    sinceLast++;
    const wants = sinceLast >= 4 ? 1 : sinceLast === 3 ? 0.96 : sinceLast === 2 ? 0.6 : 0.2;
    // The last stretch is fixed, so the dashboard has something to say.
    const plan = i > DAYS - 6 ? [DAYS - 5, DAYS - 3, DAYS - 2].includes(i) : roll() < wants;
    if (away(i) || !plan) continue;
    sinceLast = 0;

    const { name, lifts } = PLANS[turn++ % PLANS.length]!;
    const share = i / DAYS;
    const quick = roll() < 0.09;
    const entries = quick
      ? []
      : lifts.map((lift): ExerciseEntry => {
          const good = roll();
          const ease = 1 - (1 - share) ** 1.35;
          const weight = lift.from === null || lift.to === null ? null : Math.round((lift.from + (lift.to - lift.from) * ease - (good < 0.3 ? lift.step : 0)) / lift.step) * lift.step;
          // A new weight goes well the first time, so more reps at the same weight are rare.
          const fresh = weight !== null && weight > (heaviest.get(lift.name) ?? 0);
          if (fresh) heaviest.set(lift.name, weight);
          const range = lift.reps[1] - lift.reps[0];
          const top = weight === null ? Math.round(lift.reps[0] + range * ease - (good < 0.35 ? 1 : 0)) : Math.round(lift.reps[0] + range * (fresh ? 0.9 : good * 0.95));
          const sets = Array.from({ length: lift.sets }, (_, set): SetEntry => ({ weight, reps: Math.max(1, top - (set > 1 ? set - 1 : 0)) }));
          return { id: id("entry"), exerciseId: exercise(lift.name, evening), unit: "kg", sets, note: "" };
        });
    const extra = i > 70 && i % 29 === 0 ? LATER[Math.floor(i / 29) - 3] : undefined;
    if (extra && !quick) entries.push({ id: id("entry"), exerciseId: exercise(extra, evening), unit: "kg", sets: [{ weight: null, reps: 10 }, { weight: null, reps: 8 }], note: "First time" });
    const workout: Workout = {
      id: id("workout"),
      day,
      name: quick ? (roll() < 0.5 ? "Evening run" : "") : name,
      entries,
      notes: i === DAYS - 2 ? "Last set moved well. Go up next time." : "",
      createdAt: evening,
      updatedAt: evening,
    };
    change(evening, (now) => ({ ...now, exercises: state.exercises, workouts: [...now.workouts, workout] }));
  }
  return { ...state, profile: { ...state.profile, titleId: "achievement:a:unbroken" } };
}
