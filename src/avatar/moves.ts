import { clamp, smooth } from "./math.ts";
import { KEYS, type Pose } from "./pose.ts";

/*
  Everything the avatar can do. A move is a list of poses with times. Poses only name what differs
  from the stance the figure is in, so the same move looks sure on a high form and careful on a low
  one. Hands are measured from the neck, see pose.ts.
*/

/** Glide lets a movement run through a pose instead of stopping there: 0 stops, 1 flows. */
export type Key = [at: number, pose: Partial<Pose>, glide?: number];

export type Cue =
  /** The aura flares up a little, or a lot. */
  | { at: number; do: "flare"; much: number }
  /** A ring runs out along the ground. */
  | { at: number; do: "shock"; much: number }
  /** Sparks fly from a hand or a foot. */
  | { at: number; do: "sparks"; from: "near" | "far" | "foot" | "both" | "ground"; count: number }
  | { at: number; do: "wisp"; count: number }
  /** Where a new form takes over. */
  | { at: number; do: "become" };

export type Move = {
  length: number;
  keys: Key[];
  cues?: Cue[];
  /** When the pose is at its clearest, for a picture of it. */
  peak?: number;
  /** Light over time, for the moments that have it. */
  flash?: (time: number) => number;
  pillar?: (time: number) => number;
};

/* ------------------------------------------------------------------ stances */

/** Ways to stand. The first one is the stance of the form itself. */
export const STANCES = {
  form: {},
  crossed: { nearX: 13, nearY: 21, nearElbow: 0.9, nearOpen: 0.25, nearWrist: -0.25, farX: -11, farY: 18, farElbow: 0.92, farOpen: 0.5, farWrist: 0.2, farFront: 1, chest: 0.9, nod: 0.25, nearFootX: -14, farFootX: 17 },
  guard: {
    hipX: -3, hipY: 9, lean: 0.05, bend: 0.07, chest: 0.55, pelvis: 0.6, shrug: 1, roll: 0, turn: 0.72, nod: 0.45,
    nearX: 7, nearY: 19, nearElbow: 0.8, nearOpen: 0.8, nearWrist: -0.75, farX: 38, farY: 6, farElbow: -0.75, farOpen: 0.95, farWrist: -0.85, farFront: 1,
    nearFootX: -29, nearToe: 0.4, nearKnee: -0.3, farFootX: 25, farToe: 1, farKnee: 0.85,
  },
  /** One knee up, one arm resting on it. How it waits, without asking for anything. */
  waiting: {
    hipX: -3, hipY: 84, lean: 0.05, bend: 0.1, chest: 0.9, pelvis: 0.9, shrug: -1.5, roll: 0.04, turn: 0.5, nod: 1.1, eyes: 0.3, sit: 1, up: 1,
    nearX: -29, nearY: 43, nearElbow: 0.55, nearOpen: 0.6, nearWrist: 0.4, farX: 37, farY: 26, farElbow: 0.75, farOpen: 0.45, farWrist: 0.9, farFront: 1,
    nearFootX: 8, nearFootY: 0, nearToe: 0.9, nearKnee: 1, farFootX: 33, farFootY: 0, farToe: 0.8, farKnee: 0.6,
  },
  seated: {
    hipX: 0, hipY: 79, lean: 0, bend: 0, chest: 0.95, pelvis: 0.95, shrug: -1.5, roll: 0, turn: 0.12, nod: 1.1, eyes: 0, sit: 1,
    nearX: -4, nearY: 41, nearElbow: 0.75, nearOpen: 0.7, nearWrist: -0.5, farX: 5, farY: 42, farElbow: 0.75, farOpen: 0.7, farWrist: 0.5, farFront: 1,
    nearFootX: 9, nearFootY: 0, nearToe: 0.9, nearKnee: 1, farFootX: -9, farFootY: 2, farToe: -0.9, farKnee: 1,
  },
} satisfies Record<string, Partial<Pose>>;
export type StanceName = keyof typeof STANCES;

/** Ways to stand that are not standing. Getting in and out of them goes through a crouch. */
export const CALM: readonly StanceName[] = ["seated", "waiting"];

/* ------------------------------------------------------------------ poses the moves share */

export const CROUCH: Partial<Pose> = { hipY: 34, lean: 0.14, bend: 0.08, nod: 1.2, nearX: -18, nearY: 40, nearElbow: 0.8, farX: 18, farY: 40, farElbow: 0.8, nearFootX: -15, farFootX: 15, nearKnee: 0.8, farKnee: 0.8 };

const guard = STANCES.guard as Partial<Pose>;
const fists: Partial<Pose> = { ...guard, chest: 0.5, nearX: 9, nearY: 9, nearOpen: 0, nearWrist: -0.2, farX: 34, farY: 5, farOpen: 0, farWrist: -0.1, nod: 0.7, shrug: 2 };
const jab: Partial<Pose> = { ...fists, hipX: 3, lean: 0.1, chest: 0.82, farX: 63, farY: 4, farElbow: -0.25, shrug: 2.5 };
const cross: Partial<Pose> = { ...fists, hipX: 6, hipY: 8, lean: 0.17, bend: 0.05, chest: -0.32, pelvis: 0.05, nearX: 60, nearY: 5, nearElbow: 0.2, farX: 15, farY: 11, farElbow: -0.9, nearToe: 0.95, nearPitch: -0.5, nearKnee: -0.5 };
const hook: Partial<Pose> = { ...fists, hipX: 2, lean: 0.06, chest: -0.05, pelvis: 0.1, farX: 31, farY: 0, farElbow: 0.65, nearX: 13, nearY: 8 };
const wound: Partial<Pose> = { ...fists, hipX: -4, hipY: 13, lean: 0.12, chest: 0.98, pelvis: 0.8, farX: 24, farY: 14, farElbow: 0.5 };
const low: Partial<Pose> = {
  hipX: 0, hipY: 25, lean: 0, bend: 0, chest: 0.96, pelvis: 0.96, turn: 0.35, nod: 0.35, nearFootX: -37, nearToe: -0.75, nearKnee: 0.95, farFootX: 38, farToe: 0.85, farKnee: 0.95,
  nearX: -20, nearY: 38, nearElbow: 0.95, nearOpen: 0, farX: 19, farY: 38, farElbow: 0.95, farOpen: 0,
};
const crane: Partial<Pose> = {
  hipX: -3, hipY: 1, lean: -0.03, bend: 0, chest: 0.85, pelvis: 0.7, turn: 0.55, nod: 0.1, nearFootX: -3, nearToe: 0.2, nearKnee: -0.15, farFootX: 13, farFootY: -54, farToe: 0.8, farPitch: -0.95, farKnee: 1,
  nearX: -46, nearY: -8, nearElbow: -0.35, nearOpen: 0.95, nearWrist: 0.9, farX: 45, farY: -10, farElbow: 0.35, farOpen: 0.95, farWrist: -0.9,
};
const chamber: Partial<Pose> = { ...fists, hipX: -8, hipY: 1, lean: -0.16, chest: 0.4, pelvis: 0.4, farFootX: 20, farFootY: -62, farToe: 0.9, farPitch: 0.5, farKnee: 1, nearFootX: -12, nearToe: -0.3, nearKnee: 0.1, farX: 26, farY: 14, nearX: 5, nearY: 12 };
const kick: Partial<Pose> = { ...chamber, hipX: -16, hipY: 1, lean: -0.62, bend: 0.12, pelvis: 0.55, farFootX: 72, farFootY: -121, farPitch: 1.32, farKnee: 0.05, turn: 0.85, nod: 0.2, farX: 13, farY: 27, farElbow: 0.6, farOpen: 0, nearX: -8, nearY: 15, shrug: 1 };
const salute: Partial<Pose> = { nearX: 2, nearY: 17, nearElbow: 0.9, nearOpen: 0, nearWrist: -0.15, farX: 9, farY: 15, farElbow: 0.9, farOpen: 1, farWrist: 1.25, farFront: 1, chest: 0.95, turn: 0.2, nearFootX: -7, farFootX: 8, hipX: 0 };
const gathered: Partial<Pose> = {
  hipX: -2, hipY: 27, lean: 0.17, bend: 0.22, chest: 0.72, turn: 0.4, nod: 2, eyes: 0.15, shrug: 1, nearX: 7, nearY: 32, nearElbow: 0.8, nearOpen: 0, farX: 13, farY: 34, farElbow: 0.7, farOpen: 0, farFront: 1,
  nearFootX: -22, nearToe: -0.3, nearKnee: 0.5, farFootX: 23, farToe: 0.9, farKnee: 0.9,
};
const unbound: Partial<Pose> = {
  hipX: 0, hipY: -3, lean: -0.05, bend: -0.16, chest: 0.98, pelvis: 0.85, turn: 0.12, nod: -1.9, eyes: 1, shrug: 2, nearX: -59, nearY: 25, nearElbow: 0.5, nearOpen: 1, nearWrist: 0.25, farX: 58, farY: 24, farElbow: 0.5, farOpen: 1, farWrist: -0.25,
  nearFootX: -9, nearToe: -0.25, nearPitch: -0.75, nearKnee: 0.35, farFootX: 11, farFootY: -7, farToe: 0.5, farPitch: -0.85, farKnee: 0.6, lift: 0.5,
};

/** Rises to 1 between a and b, stays, and is gone at d. */
const swell = (time: number, a: number, b: number, c: number, d: number): number => (time < b ? smooth(clamp((time - a) / (b - a))) : 1 - smooth(clamp((time - c) / (d - c))));

export const MOVES = {
  /* ---------------- small things it does by itself */
  glance: { length: 4.2, keys: [[0.9, { turn: -0.55, roll: -0.03, nod: 0.1 }], [2, { turn: -0.6, roll: -0.03, nod: 0 }], [3, { turn: 0.75, nod: 0.3 }, 0.4]] },
  viewer: { length: 3.6, keys: [[0.7, { turn: 0.02, nod: 0.5, roll: 0.02 }], [1.7, { turn: 0, nod: 0.6, roll: 0.02 }], [2.1, { turn: 0, nod: 1.5, roll: 0.01 }], [2.6, { turn: 0.02, nod: 0.5 }]] },
  shoulders: { length: 3.4, keys: [[0.8, { shrug: 4, bend: 0.05, nearX: -24, farX: 22 }, 0.6], [1.6, { shrug: 1, bend: -0.05, lean: -0.03, nod: -0.4, nearX: -31, farX: 29 }, 0.6], [2.4, { shrug: -1.5, bend: 0.01, roll: 0.09 }, 0.4]] },
  fist: {
    length: 4.6,
    keys: [[0.9, { nearX: -12, nearY: 24, nearElbow: 0.55, nearOpen: 0.9, nearWrist: -0.5, turn: -0.15, nod: 1.5 }], [1.9, { nearX: -12, nearY: 22, nearElbow: 0.55, nearOpen: 0.85, nearWrist: -0.6, turn: -0.18, nod: 1.6 }], [2.25, { nearX: -12, nearY: 23, nearElbow: 0.6, nearOpen: 0, nearWrist: -0.35, turn: -0.18, nod: 1.6 }], [3.3, { nearX: -12, nearY: 23, nearElbow: 0.6, nearOpen: 0, nearWrist: -0.35, turn: 0.1, nod: 0.6 }]],
    cues: [{ at: 2.2, do: "flare", much: 0.16 }, { at: 2.22, do: "sparks", from: "near", count: 4 }],
  },
  shift: { length: 5.5, keys: [[1, { hipX: 4, lean: -0.05, bend: 0.04, roll: -0.04, nearFootX: -17, nearKnee: 0.5 }], [4.2, { hipX: 4.4, lean: -0.05, bend: 0.04, roll: -0.04, nearFootX: -17, nearKnee: 0.5 }]] },
  fold: { length: 8.5, keys: [[0.8, STANCES.crossed], [7.4, { ...STANCES.crossed, turn: 0.55 }]] },

  /* ---------------- emotes, in the order the ranks open them */
  bow: {
    length: 3.4,
    peak: 1.75,
    keys: [[0.7, { ...salute, nod: 0.3 }], [1, { ...salute, nod: 0.3 }], [1.5, { ...salute, lean: 0.2, bend: 0.22, nod: 2.6, eyes: 0.1, hipX: -4 }], [2, { ...salute, lean: 0.2, bend: 0.22, nod: 2.6, eyes: 0.1, hipX: -4 }], [2.6, { ...salute, nod: 0.2 }]],
    cues: [{ at: 1.5, do: "flare", much: 0.22 }],
  },
  breathe: {
    length: 7,
    peak: 2.8,
    keys: [
      [1.6, { nearX: -20, nearY: 10, nearElbow: 0.5, nearOpen: 0.9, nearWrist: -0.6, farX: 20, farY: 9, farElbow: 0.5, farOpen: 0.9, farWrist: 0.6, nod: -0.7, bend: -0.03, eyes: 0.35, shrug: 1.5 }, 0.3],
      [2.8, { nearX: -26, nearY: -16, nearElbow: -0.2, nearOpen: 1, farX: 26, farY: -17, farElbow: -0.2, farOpen: 1, nod: -1.2, bend: -0.05, eyes: 0.2, shrug: 2.5 }, 0.4],
      [4.6, { nearX: -14, nearY: 26, nearElbow: 0.8, nearOpen: 0.9, nearWrist: 0.9, farX: 16, farY: 26, farElbow: 0.8, farOpen: 0.9, farWrist: -0.9, farFront: 1, nod: 0.9, hipY: 5, eyes: 0.2, shrug: -1 }, 0.5],
      [5.6, { nearX: -21, nearY: 47, nearElbow: 0.4, nearOpen: 0.8, farX: 21, farY: 46, farElbow: 0.4, farOpen: 0.8, nod: 0.8, eyes: 0.6 }, 0.4],
    ],
    cues: [{ at: 2.6, do: "flare", much: 0.3 }],
  },
  ready: { length: 6, peak: 3, keys: [[0.7, { ...low, hipY: 14, nearX: -19, nearY: 24, farX: 19, farY: 24 }, 0.3], [1.3, guard], [2.4, { ...guard, farX: 36, farY: 8, nearX: 8, nearY: 20 }], [3.1, { ...guard, hipX: 1, farX: 42, farY: 3 }], [5, { ...guard, hipX: -1, farX: 39, farY: 5 }]], cues: [{ at: 1.2, do: "flare", much: 0.3 }] },
  crossed: { length: 8, peak: 4, keys: [[0.8, STANCES.crossed], [4, { ...STANCES.crossed, turn: 0.1, nod: 0.5 }], [7, STANCES.crossed]] },
  boxing: {
    length: 7,
    peak: 2.25,
    keys: [
      [0.6, fists], [0.95, { ...fists, hipX: -5, hipY: 11 }], [1.09, jab], [1.18, jab], [1.42, fists], [1.62, { ...fists, hipX: -4 }], [1.74, jab], [1.82, jab], [2.02, { ...fists, chest: 0.7 }],
      [2.17, cross], [2.32, cross], [2.62, fists], [3.1, { ...fists, hipX: -8, hipY: 19, lean: -0.12, turn: 0.75 }, 0.5], [3.5, wound], [3.66, hook], [3.8, hook], [4.1, { ...fists, chest: 0.75 }], [4.26, cross], [4.5, cross], [5, fists], [6.1, { ...fists, hipX: 0 }],
    ],
    cues: [
      { at: 1.08, do: "sparks", from: "far", count: 3 }, { at: 1.73, do: "sparks", from: "far", count: 3 }, { at: 2.16, do: "sparks", from: "near", count: 6 }, { at: 2.14, do: "flare", much: 0.3 },
      { at: 3.65, do: "sparks", from: "far", count: 5 }, { at: 4.25, do: "sparks", from: "near", count: 7 }, { at: 4.23, do: "flare", much: 0.45 },
    ],
  },
  /** One slow circle after the other. The hands never stop, and the aura follows them. */
  flow: {
    length: 13,
    peak: 2.5,
    keys: [
      [1.2, { ...low, hipY: 12, nearX: -13, nearY: 32, nearOpen: 0.9, nearWrist: 0.4, farX: 13, farY: 31, farOpen: 0.9, farWrist: -0.4, nearFootX: -24, farFootX: 24, farFront: 1 }, 0.7],
      [2.5, { ...low, hipX: -8, hipY: 16, chest: 0.98, turn: -0.35, nearX: -40, nearY: 4, nearElbow: 0.4, nearOpen: 1, nearWrist: -0.9, farX: -6, farY: 22, farElbow: 0.8, farOpen: 1, farWrist: 0.5, farFront: 1, nearFootX: -31, farFootX: 31 }, 1],
      [3.9, { ...low, hipX: 0, hipY: 15, chest: 0.95, turn: 0.1, nearX: -6, nearY: -10, nearElbow: 0.45, nearOpen: 1, nearWrist: -0.6, farX: 15, farY: 33, farElbow: 0.7, farOpen: 1, farWrist: -0.6, farFront: 1, nearFootX: -31, farFootX: 31 }, 1],
      [5.2, { ...low, hipX: 9, hipY: 17, chest: 0.6, turn: 0.75, nearX: 14, nearY: 23, nearElbow: 0.7, nearOpen: 1, nearWrist: -0.4, farX: 47, farY: 1, farElbow: -0.45, farOpen: 1, farWrist: -1, farFront: 1, nearFootX: -31, nearToe: 0.2, nearKnee: -0.2, farFootX: 31 }, 1],
      [6.6, { ...low, hipX: 0, hipY: 14, chest: 0.9, turn: 0.3, nearX: -20, nearY: 30, nearElbow: 0.7, nearOpen: 1, nearWrist: -0.2, farX: 12, farY: -13, farElbow: 0.4, farOpen: 1, farWrist: 0.4, farFront: 1, nearFootX: -31, farFootX: 31 }, 1],
      [7.9, { ...low, hipX: -9, hipY: 18, chest: 0.8, turn: 0.2, nearX: -28, nearY: 14, nearElbow: 0.75, nearOpen: 1, nearWrist: -0.3, farX: 2, farY: 17, farElbow: 0.8, farOpen: 1, farWrist: 0.2, farFront: 1, nearFootX: -31, farFootX: 31 }, 0.8],
      [9.2, { ...low, hipX: 11, hipY: 17, lean: 0.08, chest: 0.35, pelvis: 0.4, turn: 0.85, nearX: 42, nearY: 8, nearElbow: 0.5, nearOpen: 1, nearWrist: -1.1, farX: 45, farY: 3, farElbow: -0.4, farOpen: 1, farWrist: -1.1, farFront: 1, nearFootX: -31, nearToe: 0.6, nearKnee: -0.4, farFootX: 31, farToe: 1 }, 0.3],
      [9.9, { ...low, hipX: 12, hipY: 17, lean: 0.08, chest: 0.35, pelvis: 0.4, turn: 0.85, nearX: 44, nearY: 8, nearElbow: 0.45, nearOpen: 1, nearWrist: -1.15, farX: 47, farY: 3, farElbow: -0.35, farOpen: 1, farWrist: -1.15, farFront: 1, nearFootX: -31, nearToe: 0.6, nearKnee: -0.4, farFootX: 31, farToe: 1 }, 0.3],
      [11.4, { hipY: 5, nearX: -17, nearY: 34, nearElbow: 0.6, nearOpen: 0.9, nearWrist: 0.8, farX: 18, farY: 33, farElbow: 0.6, farOpen: 0.9, farWrist: -0.8, farFront: 1, nod: 0.8, eyes: 0.5, nearFootX: -20, farFootX: 20 }, 0.6],
    ],
    cues: [{ at: 1.2, do: "wisp", count: 1 }, { at: 5, do: "wisp", count: 1 }, { at: 9.15, do: "flare", much: 0.6 }, { at: 9.2, do: "sparks", from: "both", count: 12 }, { at: 9.2, do: "shock", much: 0.35 }],
  },
  /** Sits down, and light gathers between the hands. */
  meditate: {
    length: 13,
    peak: 5,
    keys: [[0.7, { hipY: 32, lean: 0.12, nod: 1.4, nearX: -18, nearY: 40, farX: 18, farY: 40, nearFootX: -14, farFootX: 14, nearKnee: 0.8, farKnee: 0.8 }, 0.5], [1.5, STANCES.seated], [11, STANCES.seated], [12, { hipY: 34, lean: 0.14, nod: 1.2, nearX: -18, nearY: 38, farX: 18, farY: 38, nearFootX: -14, farFootX: 14, nearKnee: 0.8, farKnee: 0.8 }, 0.5]],
    cues: [{ at: 2.6, do: "wisp", count: 1 }, { at: 5.6, do: "wisp", count: 1 }, { at: 8.4, do: "wisp", count: 1 }, { at: 12.2, do: "flare", much: 0.4 }],
  },
  kick: {
    length: 4.6,
    peak: 2,
    keys: [[0.6, guard], [1.15, { ...fists, hipX: -6, hipY: 13 }], [1.42, chamber, 0.4], [1.58, kick], [2.25, { ...kick, hipX: -16.5, farFootY: -123 }], [2.55, chamber, 0.3], [2.95, { ...fists, hipY: 12 }], [3.7, guard]],
    cues: [{ at: 1.55, do: "flare", much: 0.7 }, { at: 1.57, do: "sparks", from: "foot", count: 12 }, { at: 2.95, do: "shock", much: 0.4 }],
  },
  /** A short form: salute, strikes, a crane, a kick, a stamp, and stillness. */
  kata: {
    length: 13.6,
    peak: 5.6,
    keys: [
      [0.6, { ...salute, nod: 1 }], [1.1, { ...salute, nod: 0.2 }], [1.7, low], [2.1, low], [2.25, { ...low, chest: 0.4, turn: 0.85, nearX: 50, nearY: 5, nearElbow: 0.2, farX: 14, farY: 34 }], [2.5, { ...low, chest: 0.4, turn: 0.85, nearX: 50, nearY: 5, nearElbow: 0.2, farX: 14, farY: 34 }],
      [2.66, { ...low, chest: 0.98, turn: 0.85, farX: 62, farY: 4, farElbow: -0.2, nearX: -22, nearY: 36 }], [3, { ...low, chest: 0.98, turn: 0.85, farX: 62, farY: 4, farElbow: -0.2, nearX: -22, nearY: 36 }],
      [3.8, { ...low, hipX: -10, hipY: 18, turn: -0.5, nearX: -44, nearY: 2, nearElbow: 0.3, nearOpen: 1, nearWrist: -0.9, farX: -4, farY: 24, farElbow: 0.8, farOpen: 1, farFront: 1 }, 0.6],
      [5, crane, 0.2], [6.1, { ...crane, nearY: -13, farY: -15 }], [6.45, { ...crane, hipY: 9, nearX: -30, nearY: 26, nearWrist: 0, farX: 28, farY: 26, farWrist: 0, farFootY: -34 }, 0.3],
      [6.75, chamber, 0.5], [6.9, kick], [7.5, { ...kick, hipX: -16.5, farFootY: -124 }], [7.8, chamber, 0.4], [8.1, { ...fists, hipX: 6, hipY: 18, lean: 0.14, nearX: -8, nearY: 34, farFootX: 32 }, 0.4],
      [8.3, { ...cross, hipX: 11, hipY: 17, farFootX: 32, nearFootX: -34 }], [8.9, { ...cross, hipX: 11, hipY: 17, farFootX: 32, nearFootX: -34 }],
      [9.9, { ...low, hipY: 12, nearX: -30, nearY: -16, nearElbow: -0.3, nearOpen: 1, farX: 30, farY: -17, farElbow: -0.3, farOpen: 1, nod: -0.8 }, 0.5],
      [10.9, { hipY: 4, nearX: -14, nearY: 27, nearElbow: 0.8, nearOpen: 0.9, nearWrist: 0.9, farX: 16, farY: 27, farElbow: 0.8, farOpen: 0.9, farWrist: -0.9, farFront: 1, nod: 0.9, eyes: 0.3, nearFootX: -14, farFootX: 14 }, 0.4], [12.2, { ...salute, nod: 1.4, eyes: 0.4 }],
    ],
    cues: [
      { at: 1.68, do: "shock", much: 0.45 }, { at: 2.24, do: "sparks", from: "near", count: 7 }, { at: 2.65, do: "sparks", from: "far", count: 7 }, { at: 2.63, do: "flare", much: 0.4 }, { at: 4.2, do: "wisp", count: 2 }, { at: 6.88, do: "flare", much: 0.9 },
      { at: 6.9, do: "sparks", from: "foot", count: 14 }, { at: 8.28, do: "shock", much: 0.8 }, { at: 8.28, do: "flare", much: 0.9 }, { at: 8.3, do: "sparks", from: "near", count: 14 }, { at: 10, do: "wisp", count: 2 },
    ],
  },
  /** Leaves the ground. */
  hover: {
    length: 9,
    peak: 4.4,
    keys: [
      [1, { hipY: 14, nod: 1.2, eyes: 0.3, nearX: -14, nearY: 36, nearOpen: 0.9, farX: 14, farY: 36, farOpen: 0.9, farFront: 1 }], [2.4, { ...unbound, rise: 16, nearX: -44, nearY: 40, farX: 43, farY: 39, nod: -0.8 }, 0.4], [4.4, { ...unbound, rise: 20, nearX: -55, nearY: 28, farX: 54, farY: 27, nod: -0.3, turn: 0.1 }, 0.4],
      [6.4, { ...unbound, rise: 17, nearX: -49, nearY: 36, farX: 48, farY: 35, nod: 0.2, turn: 0.2 }, 0.4], [7.6, { hipY: 11, nearX: -28, nearY: 40, farX: 27, farY: 40, nod: 0.9 }],
    ],
    cues: [{ at: 1.2, do: "flare", much: 0.7 }, { at: 1.3, do: "shock", much: 0.5 }, { at: 1.6, do: "wisp", count: 2 }, { at: 3.4, do: "wisp", count: 2 }, { at: 5.4, do: "wisp", count: 1 }, { at: 7.6, do: "shock", much: 0.45 }],
  },
  /** Only the last form knows this one. A fist to the ground, and every window at once. */
  dawn: {
    length: 7.4,
    peak: 1.35,
    keys: [
      [0.9, { ...low, hipY: 10, nearX: -10, nearY: -46, nearElbow: -0.35, nearOpen: 0, farX: 26, farY: 30, farOpen: 0, nod: -1.6, turn: 0, chest: 0.95 }], [1.5, { ...low, hipY: 8, nearX: -10, nearY: -48, nearElbow: -0.35, nearOpen: 0, farX: 26, farY: 30, farOpen: 0, nod: -1.7, turn: 0, chest: 0.95 }],
      [1.68, { ...gathered, hipY: 55, hipX: -4, lean: 0.34, bend: 0.3, nearX: 12, nearY: 46, nearElbow: 0.2, farX: 30, farY: 12, farElbow: -0.6, nearFootX: -34, farFootX: 24, nearKnee: -0.5 }], [2.7, { ...gathered, hipY: 55, hipX: -4, lean: 0.34, bend: 0.3, nearX: 12, nearY: 46, nearElbow: 0.2, farX: 30, farY: 12, farElbow: -0.6, nearFootX: -34, farFootX: 24, nearKnee: -0.5, eyes: 1, nod: 1.2 }],
      [3.9, { ...unbound, rise: 9 }, 0.3], [5.4, { ...unbound, rise: 12, nearX: -62, nearY: 14, farX: 61, farY: 12 }, 0.2], [6.4, { hipY: 7, nearX: -32, nearY: 44, farX: 30, farY: 43 }],
    ],
    cues: [{ at: 1.66, do: "shock", much: 1 }, { at: 1.66, do: "flare", much: 1.4 }, { at: 1.68, do: "sparks", from: "ground", count: 18 }, { at: 1.95, do: "shock", much: 0.6 }, { at: 3, do: "wisp", count: 3 }, { at: 3.6, do: "flare", much: 0.9 }],
    pillar: (time) => swell(time, 1.62, 1.75, 1.9, 3.4),
    flash: (time) => swell(time, 1.6, 1.7, 1.78, 2.5) * 0.75,
  },

  /* ---------------- how it answers what happens in the app */
  /** Some XP came in: a nod, and light runs through it. */
  pulse: { length: 1.9, keys: [[0.45, { nod: 1.7, shrug: 1.5, eyes: 0.5, turn: 0.15 }], [1, { nod: 0.1, shrug: 1, turn: 0.15 }]], cues: [{ at: 0.4, do: "flare", much: 0.6 }, { at: 0.42, do: "shock", much: 0.4 }, { at: 0.45, do: "sparks", from: "ground", count: 7 }] },
  /** A workout was logged: fist to the heart, and a nod. */
  acknowledge: {
    length: 3,
    keys: [[0.5, { nearX: 3, nearY: 19, nearElbow: 0.75, nearOpen: 0, nearWrist: 0.1, chest: 0.95, turn: 0.05, nod: 0.3, bend: -0.03 }], [0.85, { nearX: 3, nearY: 19, nearElbow: 0.75, nearOpen: 0, nearWrist: 0.1, chest: 0.95, turn: 0.05, nod: 1.7, eyes: 0.4 }], [1.35, { nearX: 3, nearY: 19, nearElbow: 0.75, nearOpen: 0, nearWrist: 0.1, chest: 0.95, turn: 0.05, nod: 0.3 }], [1.9, { nearX: 3, nearY: 20, nearElbow: 0.75, nearOpen: 0, turn: 0.1, nod: 0.3 }]],
    cues: [{ at: 0.5, do: "flare", much: 0.75 }, { at: 0.5, do: "shock", much: 0.55 }, { at: 0.52, do: "sparks", from: "near", count: 10 }],
  },
  /** An achievement: a fist raised, with a light on it. */
  triumph: {
    length: 4,
    peak: 1.6,
    keys: [[0.55, { hipY: 6, nearX: -16, nearY: 34, nearOpen: 0, nod: 1.2, chest: 0.8 }], [0.95, { hipY: -1, lean: -0.04, bend: -0.06, chest: 0.98, shrug: 1.5, nearX: -17, nearY: -47, nearElbow: -0.3, nearOpen: 0, turn: -0.15, nod: -1.7, farX: 27, farY: 44, farOpen: 0, nearFootX: -16, farFootX: 17 }], [2.6, { hipY: -1, lean: -0.04, bend: -0.06, chest: 0.98, shrug: 1.5, nearX: -17, nearY: -48, nearElbow: -0.3, nearOpen: 0, turn: 0.05, nod: -0.6, farX: 27, farY: 44, farOpen: 0, nearFootX: -16, farFootX: 17 }]],
    cues: [{ at: 0.95, do: "sparks", from: "near", count: 18 }, { at: 0.92, do: "flare", much: 0.95 }, { at: 0.95, do: "shock", much: 0.5 }, { at: 1.1, do: "wisp", count: 1 }],
  },
  /** A milestone: a hand over the eyes, and a look at how far it is. */
  horizon: {
    length: 4.4,
    keys: [[0.8, { farX: 17, farY: -31, farElbow: -0.62, farOpen: 1, farWrist: -0.28, farFront: 1, turn: 0.7, nod: -0.6, roll: 0.03, chest: 0.8, nearX: -18, nearY: 42, nearElbow: 0.95, nearOpen: 0 }], [2.4, { farX: 17, farY: -31, farElbow: -0.62, farOpen: 1, farWrist: -0.28, farFront: 1, turn: 0.8, nod: -0.7, roll: 0.03, chest: 0.8, nearX: -18, nearY: 42, nearElbow: 0.95, nearOpen: 0 }], [3.1, { farX: 30, farY: 24, farOpen: 0.6, turn: 0.2, nod: 0.9 }, 0.3]],
    cues: [{ at: 0.8, do: "flare", much: 0.6 }, { at: 0.9, do: "wisp", count: 2 }, { at: 1, do: "sparks", from: "ground", count: 12 }],
  },
  /** A challenge: one clean strike, and a salute to whoever set it. */
  answer: {
    length: 4.2,
    keys: [[0.5, { ...fists, hipX: -6, hipY: 14, chest: 0.85 }], [0.68, { ...cross, hipX: 9, hipY: 14, nearFootX: -33, farFootX: 30 }], [1.15, { ...cross, hipX: 9, hipY: 14, nearFootX: -33, farFootX: 30 }], [2, { ...salute, nod: 0.3 }], [2.5, { ...salute, nod: 1.7, lean: 0.08, eyes: 0.4 }], [3.1, { ...salute, nod: 0.3 }]],
    cues: [{ at: 0.66, do: "flare", much: 1 }, { at: 0.67, do: "shock", much: 0.8 }, { at: 0.68, do: "sparks", from: "near", count: 18 }],
  },
  /** Another form takes over, in one blink of light. */
  turn: {
    length: 1.6,
    keys: [[0.4, { hipY: 6, nod: 1.1, shrug: 1.5, eyes: 0.2 }], [0.8, { shrug: 1.4, nod: -0.4, lean: -0.02 }]],
    cues: [{ at: 0.42, do: "become" }, { at: 0.42, do: "flare", much: 1 }, { at: 0.42, do: "shock", much: 0.6 }, { at: 0.45, do: "sparks", from: "ground", count: 10 }],
    flash: (time) => swell(time, 0.08, 0.38, 0.5, 1.15),
  },
  /** A new level: everything drawn in, then let go. A new form takes over while the figure is light. */
  ascend: {
    length: 5.2,
    peak: 2.3,
    keys: [[0.85, gathered], [1.15, { ...gathered, hipY: 30 }], [1.6, { ...unbound, rise: 15 }], [2.3, { ...unbound, rise: 21, nearX: -62, nearY: 14, farX: 61, farY: 12 }, 0.3], [3, { ...unbound, rise: 13, nod: -0.4, nearY: 24, farY: 23 }, 0.4], [3.45, { hipY: 15, lean: 0.06, bend: 0.05, nod: 1, nearX: -31, nearY: 40, nearOpen: 0, farX: 30, farY: 39, farOpen: 0, nearFootX: -22, farFootX: 24, nearKnee: 0.6, farKnee: 0.7 }]],
    cues: [{ at: 0.5, do: "flare", much: 0.4 }, { at: 1.35, do: "become" }, { at: 1.3, do: "flare", much: 1.7 }, { at: 1.35, do: "shock", much: 1 }, { at: 1.38, do: "sparks", from: "ground", count: 20 }, { at: 1.6, do: "shock", much: 0.55 }, { at: 1.7, do: "wisp", count: 3 }, { at: 2.6, do: "flare", much: 0.7 }, { at: 3.45, do: "shock", much: 0.7 }],
    flash: (time) => swell(time, 0.75, 1.3, 1.55, 2.45),
    pillar: (time) => swell(time, 1.15, 1.42, 1.6, 2.9),
  },
  /** Back after a penalty: the eyes open first, then it stands up, and the light returns from the ground. */
  wake: {
    length: 4.6,
    keys: [[0.01, STANCES.waiting], [0.8, { ...STANCES.waiting, eyes: 1, nod: -0.3 }], [1.3, { ...STANCES.waiting, eyes: 1, nod: -0.3 }], [2.1, CROUCH, 0.5], [2.9, { lean: -0.03, bend: -0.05, nod: -0.6, shrug: 2, nearX: -31, nearY: 46, nearOpen: 0, farX: 29, farY: 45, farOpen: 0, chest: 0.95 }]],
    cues: [{ at: 0.8, do: "sparks", from: "ground", count: 8 }, { at: 1.5, do: "wisp", count: 2 }, { at: 2.7, do: "flare", much: 1.1 }, { at: 2.8, do: "shock", much: 0.8 }],
  },
} satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;

/* ------------------------------------------------------------------ reading a move */

/** The hips start a movement and the hands finish it. This is how much sooner or later each part is. */
const LEAD: Partial<Record<keyof Pose, number>> = {
  hipX: 0.045, hipY: 0.045, pelvis: 0.04, lean: 0.025, nearFootX: 0.02, farFootX: 0.02, chest: 0.02, nearWrist: -0.05, farWrist: -0.05, roll: -0.03, nod: -0.03, nearOpen: -0.03, farOpen: -0.03,
};

export type Track = { times: number[]; poses: Pose[]; glides: number[]; length: number };

/** Fills in what the poses of a move leave out, for one stance. */
export function trackOf(move: Move, stance: Pose): Track {
  const keys: Key[] = [...(move.keys[0]![0] > 0.02 ? [[0, {}] as Key] : []), ...move.keys, [move.length, {}]];
  return { times: keys.map(([at]) => at), poses: keys.map(([, change]) => ({ ...stance, ...change })), glides: keys.map(([, , glide]) => glide ?? 0), length: move.length };
}

function sample({ times, poses, glides }: Track, key: keyof Pose, time: number): number {
  const last = times.length - 1;
  if (time <= times[0]!) return poses[0]![key];
  if (time >= times[last]!) return poses[last]![key];
  let i = 0;
  while (time >= times[i + 1]!) i++;
  const [a, b] = [poses[i]![key], poses[i + 1]![key]];
  const span = times[i + 1]! - times[i]!;
  const u = (time - times[i]!) / span;
  const slope = (at: number) => {
    if (!glides[at] || at === 0 || at === last) return 0;
    return ((glides[at]! * (poses[at + 1]![key] - poses[at - 1]![key])) / (times[at + 1]! - times[at - 1]!)) * span;
  };
  const uu = u * u;
  const uuu = uu * u;
  return (2 * uuu - 3 * uu + 1) * a + (uuu - 2 * uu + u) * slope(i) + (3 * uu - 2 * uuu) * b + (uuu - uu) * slope(i + 1);
}

export function poseAt(track: Track, time: number): Pose {
  const out = { ...track.poses[0]! };
  for (const key of KEYS) out[key] = sample(track, key, time + (LEAD[key] ?? 0));
  return out;
}
