import { clamp, smooth } from "./math.ts";
import { KEYS, type Pose } from "./pose.ts";

/*
  Everything the warrior can do. A move is a list of poses with times. Poses only name what differs
  from the stance the figure is in, so the same move looks sure on a high stage and careful on a low
  one. Hands are measured from the neck, see pose.ts.

  Every blow follows the same rule: wind up slowly the wrong way, strike in a tenth of a second, go
  a little too far, and settle. That is what makes it look strong.
*/

/** Glide lets a movement run through a pose instead of stopping there: 0 stops, 1 flows. */
export type Key = [at: number, pose: Partial<Pose>, glide?: number];

export type Source = "near" | "far" | "foot" | "both" | "ground";

export type Cue =
  /** The aura flares up a little, or a lot. */
  | { at: number; do: "flare"; much: number }
  /** A ring runs out along the ground. */
  | { at: number; do: "shock"; much: number }
  /** Embers fly from a hand, a foot or the ground. */
  | { at: number; do: "sparks"; from: Source; count: number }
  /** Ribbons climb around the body. */
  | { at: number; do: "ribbon"; count: number }
  /** Rings of light rise around the body. */
  | { at: number; do: "halo"; count: number }
  /** Light flows inward, to the heart or into a hand. */
  | { at: number; do: "gather"; count: number; from?: "near" }
  /** Lightning, for those who have it, or always. */
  | { at: number; do: "bolt"; count: number; from?: "near" | "far" | "both"; always?: boolean }
  | { at: number; do: "shake"; much: number }
  /** Where a new look takes over. */
  | { at: number; do: "become" };

type Curve = (time: number) => number;

export type Move = {
  length: number;
  keys: Key[];
  cues?: Cue[];
  /** When the pose is at its clearest, for a picture of it. */
  peak?: number;
  /** Power that is added while it lasts, or taken away. */
  power?: Curve;
  /** Light over time, for the moments that have it. */
  flash?: Curve;
  pillar?: Curve;
  rose?: Curve;
  glory?: Curve;
};

/* ------------------------------------------------------------------ stances */

/** Ways to stand. The first one is the stance of the stage itself. */
export const STANCES = {
  form: {},
  crossed: { nearX: 13, nearY: 29, nearElbow: 0.95, nearOpen: 0.2, nearWrist: -0.35, farX: -17, farY: 13, farElbow: 0.98, farOpen: 0.75, farWrist: 0.35, farFront: 1, chest: 0.94, nod: 0.25, nearFootX: -17, farFootX: 21 },
  guard: {
    hipX: -4, hipY: 13, lean: 0.06, bend: 0.08, chest: 0.52, pelvis: 0.6, shrug: 1.5, roll: 0, turn: 0.75, nod: 0.5,
    nearX: 5, nearY: 19, nearElbow: 0.85, nearOpen: 0.75, nearWrist: -0.75, farX: 40, farY: 4, farElbow: -0.8, farOpen: 0.95, farWrist: -0.85, farFront: 1,
    nearFootX: -36, nearToe: 0.4, nearKnee: -0.3, farFootX: 29, farToe: 1, farKnee: 0.9,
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

type P = Partial<Pose>;

export const CROUCH: P = { hipY: 34, lean: 0.14, bend: 0.08, nod: 1.2, nearX: -18, nearY: 40, nearElbow: 0.8, farX: 18, farY: 40, farElbow: 0.8, nearFootX: -15, farFootX: 15, nearKnee: 0.8, farKnee: 0.8 };

const guard = STANCES.guard as P;
const crossed = STANCES.crossed as P;

const fists: P = { ...guard, hipY: 10, chest: 0.5, nearX: 8, nearY: 8, nearOpen: 0, nearWrist: -0.2, farX: 34, farY: 3, farOpen: 0, farWrist: -0.1, nod: 0.75, shrug: 2.5, nearFootX: -31, farFootX: 25 };
const jab: P = { ...fists, hipX: 6, lean: 0.14, chest: 0.86, pelvis: 0.7, farX: 66, farY: 2, farElbow: -0.2, shrug: 3 };
/** The whole body turns behind this one. */
const cross: P = { ...fists, hipX: 11, hipY: 12, lean: 0.24, bend: 0.06, chest: -0.4, pelvis: -0.02, nearX: 66, nearY: 4, nearElbow: 0.16, farX: 15, farY: 10, farElbow: -0.9, nearToe: 0.95, nearPitch: -0.55, nearKnee: -0.5, shrug: 3 };
const hook: P = { ...fists, hipX: 5, hipY: 12, lean: 0.1, chest: -0.12, pelvis: 0.05, farX: 32, farY: -2, farElbow: 0.7, nearX: 12, nearY: 8 };
const uppercut: P = { ...fists, hipX: 7, hipY: 1, lean: 0.04, bend: -0.12, chest: -0.2, pelvis: 0.05, nearX: 34, nearY: -27, nearElbow: 0.55, farX: 18, farY: 14, farElbow: -0.9, nod: -0.8, nearToe: 0.95, nearPitch: -0.7, nearKnee: -0.3 };
const wound: P = { ...fists, hipX: -6, hipY: 20, lean: 0.16, chest: 0.98, pelvis: 0.8, farX: 22, farY: 18, farElbow: 0.5, nearX: 2, nearY: 14 };
/** Drawn back, one breath before the cross. */
const loaded: P = { ...fists, hipX: -9, hipY: 16, lean: -0.05, chest: 0.94, pelvis: 0.8, nearX: -15, nearY: 13, nearElbow: 0.8, farX: 37, farY: 5 };
const low: P = {
  hipX: 0, hipY: 28, lean: 0, bend: 0, chest: 0.96, pelvis: 0.96, turn: 0.35, nod: 0.35, nearFootX: -42, nearToe: -0.75, nearKnee: 0.95, farFootX: 43, farToe: 0.85, farKnee: 0.95,
  nearX: -20, nearY: 38, nearElbow: 0.95, nearOpen: 0, farX: 19, farY: 38, farElbow: 0.95, farOpen: 0,
};
const crane: P = {
  hipX: -3, hipY: 0, lean: -0.03, bend: 0, chest: 0.85, pelvis: 0.7, turn: 0.55, nod: 0.1, nearFootX: -3, nearToe: 0.2, nearKnee: -0.15, farFootX: 14, farFootY: -58, farToe: 0.8, farPitch: -0.95, farKnee: 1,
  nearX: -49, nearY: -11, nearElbow: -0.35, nearOpen: 0.95, nearWrist: 0.9, farX: 48, farY: -13, farElbow: 0.35, farOpen: 0.95, farWrist: -0.9,
};
const chamber: P = { ...fists, hipX: -10, hipY: 1, lean: -0.2, chest: 0.4, pelvis: 0.4, farFootX: 21, farFootY: -66, farToe: 0.9, farPitch: 0.5, farKnee: 1, nearFootX: -13, nearToe: -0.3, nearKnee: 0.1, farX: 26, farY: 14, nearX: 5, nearY: 12 };
const kick: P = { ...chamber, hipX: -18, hipY: 1, lean: -0.7, bend: 0.14, pelvis: 0.55, farFootX: 72, farFootY: -127, farPitch: 1.36, farKnee: 0.04, turn: 0.85, nod: 0.2, farX: 13, farY: 27, farElbow: 0.6, farOpen: 0, nearX: -10, nearY: 17, shrug: 1 };
const salute: P = { nearX: 2, nearY: 17, nearElbow: 0.9, nearOpen: 0, nearWrist: -0.15, farX: 9, farY: 15, farElbow: 0.9, farOpen: 1, farWrist: 1.25, farFront: 1, chest: 0.95, turn: 0.2, nearFootX: -8, farFootX: 9, hipX: 0 };
/** Everything drawn in: fists before the heart, head down. */
const gathered: P = {
  hipX: -2, hipY: 32, lean: 0.2, bend: 0.28, chest: 0.74, turn: 0.35, nod: 2.2, eyes: 0.1, shrug: 1.5, nearX: 7, nearY: 32, nearElbow: 0.85, nearOpen: 0, farX: 13, farY: 34, farElbow: 0.75, farOpen: 0, farFront: 1,
  nearFootX: -26, nearToe: -0.3, nearKnee: 0.55, farFootX: 27, farToe: 0.9, farKnee: 0.9,
};
/** Everything let go, standing: wide, chest out, fists low. */
const burst: P = {
  hipX: 0, hipY: 13, lean: -0.04, bend: -0.2, chest: 1, pelvis: 0.95, turn: 0.1, nod: -1.8, eyes: 1, shrug: 3, air: 0.7, nearX: -49, nearY: 38, nearElbow: 0.6, nearOpen: 0, farX: 47, farY: 37, farElbow: 0.6, farOpen: 0,
  nearFootX: -33, nearToe: -0.6, nearKnee: 0.7, farFootX: 34, farToe: 0.8, farKnee: 0.75, lift: 0.6,
};
/** Everything let go, off the ground. */
const unbound: P = {
  hipX: 0, hipY: -3, lean: -0.05, bend: -0.19, chest: 0.98, pelvis: 0.85, turn: 0.12, nod: -1.9, eyes: 1, shrug: 2, air: 0.6, nearX: -61, nearY: 23, nearElbow: 0.5, nearOpen: 1, nearWrist: 0.25, farX: 60, farY: 22, farElbow: 0.5, farOpen: 1, farWrist: -0.25,
  nearFootX: -9, nearToe: -0.25, nearPitch: -0.8, nearKnee: 0.35, farFootX: 11, farFootY: -9, farToe: 0.5, farPitch: -0.9, farKnee: 0.65, lift: 0.6,
};
/** One knee and one fist on the ground. */
const fallen: P = {
  hipX: -8, hipY: 78, lean: 0.5, bend: 0.45, chest: 0.8, pelvis: 0.8, shrug: -6, turn: 0.5, nod: 1.4, eyes: 0.6, nearX: -19, nearY: 55, nearElbow: 0.1, nearOpen: 0, farX: 44, farY: -14, farElbow: -0.35, farOpen: 0.9, farWrist: -0.4,
  nearFootX: -50, nearToe: 0.9, nearPitch: -0.6, nearKnee: -0.25, farFootX: 32, farToe: 0.9, farKnee: 0.95, lift: 0.5,
};
/** How it lands, and how it stands when nothing is left to prove. */
const landed: P = { hipY: 24, lean: 0.1, bend: 0.1, nod: 1.2, nearX: -38, nearY: 34, nearElbow: 0.7, nearOpen: 0, farX: 36, farY: 33, farElbow: 0.7, farOpen: 0, nearFootX: -31, farFootX: 33, nearKnee: 0.75, farKnee: 0.85 };
const proud: P = { hipY: 5, lean: -0.02, bend: -0.09, nod: -0.5, chest: 0.98, shrug: 2.4, air: 0.6, turn: 0.1, nearX: -39, nearY: 44, nearElbow: 0.7, nearOpen: 0, farX: 37, farY: 43, farElbow: 0.7, farOpen: 0, nearFootX: -23, farFootX: 26, lift: 0.4 };

/** Rises to 1 between a and b, stays, and is gone at d. */
const swell = (time: number, a: number, b: number, c: number, d: number): number => (time < b ? smooth(clamp((time - a) / (b - a))) : 1 - smooth(clamp((time - c) / (d - c))));

export const MOVES = {
  /* ---------------- small things it does by itself. The first five are all a beginner has. */
  glance: { length: 4.2, keys: [[0.9, { turn: -0.6, roll: -0.04, nod: 0.1, chest: 0.8 }], [2, { turn: -0.66, roll: -0.04, nod: 0 }], [3, { turn: 0.8, nod: 0.3, chest: 0.9 }, 0.4]] },
  viewer: { length: 3.6, keys: [[0.7, { turn: 0.02, nod: 0.5, roll: 0.02 }], [1.7, { turn: 0, nod: 0.6, roll: 0.02 }], [2.1, { turn: 0, nod: 1.6, roll: 0.01 }], [2.6, { turn: 0.02, nod: 0.5 }]], cues: [{ at: 2.05, do: "flare", much: 0.2 }] },
  shoulders: {
    length: 3.8,
    keys: [[0.8, { shrug: 5, bend: 0.07, nearX: -24, farX: 22, air: 0.4 }, 0.6], [1.6, { shrug: 1.5, bend: -0.08, lean: -0.04, nod: -0.5, nearX: -34, farX: 32, chest: 0.98, air: 1 }, 0.6], [2.3, { shrug: -2, bend: 0.01, roll: 0.12 }, 0.4], [2.9, { shrug: -1, roll: -0.08 }, 0.4]],
  },
  shift: { length: 5.5, keys: [[1, { hipX: 5, lean: -0.06, bend: 0.05, roll: -0.05, nearFootX: -19, nearKnee: 0.55 }], [4.2, { hipX: 5.4, lean: -0.06, bend: 0.05, roll: -0.05, nearFootX: -19, nearKnee: 0.55 }]] },
  /** Pulls the wrap on one wrist tight. */
  wraps: {
    length: 5.4,
    peak: 1.6,
    keys: [
      [0.9, { nearX: -5, nearY: 27, nearElbow: 0.75, nearOpen: 0.1, farX: 5, farY: 30, farElbow: 0.8, farOpen: 0.3, farFront: 1, nod: 1.7, turn: -0.1, eyes: 0.7 }], [1.3, { nearX: -6, nearY: 26, nearElbow: 0.75, nearOpen: 0, farX: 5, farY: 29, farElbow: 0.8, farOpen: 0, farFront: 1, nod: 1.8, turn: -0.1, eyes: 0.7 }],
      [1.65, { nearX: -8, nearY: 24, nearElbow: 0.75, nearOpen: 0, farX: 15, farY: 35, farElbow: 0.8, farOpen: 0, farFront: 1, nod: 1.7, turn: -0.05, eyes: 0.7, shrug: 1.5 }], [2.1, { nearX: -6, nearY: 26, nearElbow: 0.75, nearOpen: 0, farX: 6, farY: 29, farElbow: 0.8, farOpen: 0, farFront: 1, nod: 1.8, turn: -0.1, eyes: 0.7 }],
      [2.4, { nearX: -8, nearY: 23, nearElbow: 0.75, nearOpen: 0, farX: 17, farY: 36, farElbow: 0.8, farOpen: 0, farFront: 1, nod: 1.7, turn: 0, eyes: 0.8, shrug: 2 }], [3.3, { nearX: -10, nearY: 21, nearElbow: 0.7, nearOpen: 0.7, farOpen: 0.2, nod: 1.2, turn: -0.1 }], [3.75, { nearX: -10, nearY: 21, nearElbow: 0.72, nearOpen: 0, nod: 1.3, turn: -0.1 }],
    ],
    cues: [{ at: 2.36, do: "sparks", from: "near", count: 3 }, { at: 3.7, do: "flare", much: 0.28 }, { at: 3.72, do: "sparks", from: "near", count: 5 }],
  },
  /** Both fists close slowly, and the whole body tightens with them. */
  clench: {
    length: 5,
    peak: 2.6,
    keys: [[0.8, { nearX: -36, nearY: 40, nearElbow: 0.75, nearOpen: 1, farX: 33, farY: 39, farElbow: 0.75, farOpen: 1, nod: 1, shrug: 0 }], [2.5, { nearX: -39, nearY: 35, nearElbow: 0.85, nearOpen: 0, farX: 36, farY: 34, farElbow: 0.85, farOpen: 0, nod: 0.9, shrug: 3.4, bend: -0.07, chest: 0.96, air: 0.9 }], [3.4, { nearX: -39.5, nearY: 34.5, nearElbow: 0.85, nearOpen: 0, farX: 36.5, farY: 33.5, farElbow: 0.85, farOpen: 0, nod: 0.5, shrug: 3.6, bend: -0.08, chest: 0.96, air: 1 }]],
    cues: [{ at: 1.2, do: "gather", count: 6 }, { at: 2.45, do: "flare", much: 0.5 }, { at: 2.5, do: "sparks", from: "both", count: 8 }, { at: 2.6, do: "bolt", count: 1 }],
  },
  /** Drops into a guard, light on its feet, and lets it go again. */
  bounce: {
    length: 4.4,
    peak: 1.4,
    keys: [[0.5, { ...guard, hipY: 17 }], [0.85, { ...guard, hipY: 8, hipX: -1 }, 0.4], [1.15, { ...guard, hipY: 15, hipX: -5 }, 0.4], [1.5, { ...guard, hipY: 8, hipX: 1 }, 0.4], [1.9, { ...guard, hipY: 14, farX: 43, farY: 1 }], [2.8, { ...guard, hipY: 13 }]],
    cues: [{ at: 0.45, do: "flare", much: 0.3 }, { at: 1.85, do: "sparks", from: "far", count: 4 }],
  },
  fold: { length: 8.5, peak: 3, keys: [[0.8, { ...crossed, shrug: 2 }], [1.6, crossed], [4, { ...crossed, turn: 0, nod: 0.6 }], [7.4, { ...crossed, turn: 0.55 }]], cues: [{ at: 0.9, do: "flare", much: 0.3 }, { at: 4, do: "ribbon", count: 1 }] },
  /** Light runs together over an open hand, and the hand closes on it. */
  channel: {
    length: 5.6,
    peak: 2.3,
    keys: [
      [0.9, { nearX: -17, nearY: 23, nearElbow: 0.6, nearOpen: 1, nearWrist: -0.9, turn: -0.3, nod: 1.2, chest: 0.94 }], [2.5, { nearX: -18, nearY: 19, nearElbow: 0.6, nearOpen: 1, nearWrist: -1, turn: -0.32, nod: 1.1, chest: 0.94, shrug: 1 }],
      [2.8, { nearX: -19, nearY: 14, nearElbow: 0.65, nearOpen: 0, nearWrist: -0.4, turn: -0.2, nod: 0.6, chest: 0.98, shrug: 2.5 }], [3.7, { nearX: -19, nearY: 14, nearElbow: 0.65, nearOpen: 0, nearWrist: -0.4, turn: 0.05, nod: 0.4, chest: 0.98, shrug: 2.5 }],
    ],
    cues: [{ at: 0.9, do: "gather", count: 7, from: "near" }, { at: 1.4, do: "gather", count: 7, from: "near" }, { at: 1.9, do: "bolt", count: 1, from: "near" }, { at: 2.3, do: "bolt", count: 1, from: "near" }, { at: 2.76, do: "flare", much: 0.7 }, { at: 2.78, do: "sparks", from: "near", count: 12 }, { at: 2.8, do: "bolt", count: 2, from: "near" }],
    power: (time) => swell(time, 0.8, 2.6, 2.8, 4.4) * 0.25,
  },
  /** The aura breaks out for a moment, and the body holds against it. */
  swell: {
    length: 4.6,
    peak: 1.6,
    keys: [[0.7, { ...gathered, hipY: 16, nod: 1.5, eyes: 0.4 }], [1.05, { ...burst, hipY: 9, nearFootX: -24, farFootX: 27 }], [2.3, { ...burst, hipY: 8, nearFootX: -24, farFootX: 27, nod: -1.2, nearY: 40, farY: 39 }], [3.2, proud]],
    cues: [{ at: 0.2, do: "gather", count: 10 }, { at: 1, do: "flare", much: 1 }, { at: 1.02, do: "shock", much: 0.6 }, { at: 1.05, do: "sparks", from: "ground", count: 10 }, { at: 1.05, do: "bolt", count: 3 }, { at: 1.3, do: "ribbon", count: 1 }, { at: 1.9, do: "bolt", count: 2 }],
    power: (time) => swell(time, 0.95, 1.2, 1.9, 3.4) * 0.35,
  },
  /** Three quick blows into the air, for nobody. */
  combo: {
    length: 3.9,
    peak: 1.55,
    keys: [[0.5, fists], [0.66, jab], [0.74, jab], [0.94, loaded], [1.08, cross], [1.22, { ...cross, hipX: 12 }], [1.42, wound], [1.56, uppercut], [1.85, { ...uppercut, hipY: 2 }], [2.5, fists], [3, { ...fists, hipX: 0, hipY: 6 }]],
    cues: [{ at: 0.64, do: "sparks", from: "far", count: 3 }, { at: 1.06, do: "flare", much: 0.45 }, { at: 1.07, do: "sparks", from: "near", count: 7 }, { at: 1.54, do: "flare", much: 0.75 }, { at: 1.55, do: "sparks", from: "near", count: 10 }, { at: 1.55, do: "bolt", count: 2, from: "near" }, { at: 1.55, do: "shake", much: 0.4 }],
  },
  /** Only the last stage stands like this: a hand's width off the ground, while the other self leans over it. */
  reign: {
    length: 10,
    peak: 4,
    keys: [
      [1.4, { nod: 1.5, eyes: 0, nearX: -30, nearY: 47, farX: 28, farY: 46, shrug: 0, hipY: 5 }], [2.8, { ...unbound, rise: 7, nearX: -47, nearY: 38, farX: 45, farY: 37, nod: -0.2, bend: -0.12, turn: 0.05, eyes: 0.2 }, 0.3], [3.4, { ...unbound, rise: 9, nearX: -50, nearY: 34, farX: 48, farY: 33, nod: 0.3, bend: -0.12, turn: 0, eyes: 1 }, 0.3],
      [5.4, { ...unbound, rise: 11, nearX: -52, nearY: 30, farX: 26, farY: 14, farElbow: 0.75, farWrist: -0.6, nod: 0.5, bend: -0.1, turn: 0.4 }, 0.3], [6.8, { ...unbound, rise: 9, nearX: -49, nearY: 35, farX: 27, farY: 13, farElbow: 0.75, farOpen: 0, farWrist: -0.2, nod: 0.4, bend: -0.1, turn: 0.35 }, 0.2], [8.2, { hipY: 6, nod: 0.7, nearX: -40, nearY: 40, farX: 37, farY: 39 }, 0.3],
    ],
    cues: [{ at: 1.5, do: "ribbon", count: 2 }, { at: 2.4, do: "shock", much: 0.45 }, { at: 3.3, do: "flare", much: 0.8 }, { at: 3.4, do: "bolt", count: 3 }, { at: 4.4, do: "bolt", count: 1, from: "near" }, { at: 5, do: "bolt", count: 2, from: "far" }, { at: 5.6, do: "bolt", count: 2, from: "far" }, { at: 6.2, do: "bolt", count: 2, from: "far" }, { at: 6.7, do: "flare", much: 0.7 }, { at: 6.7, do: "sparks", from: "far", count: 12 }, { at: 8.1, do: "shock", much: 0.4 }],
    power: (time) => swell(time, 1.4, 3.4, 6.6, 9) * 0.3 - swell(time, 0.2, 1.3, 1.6, 2.8) * 0.4,
  },

  /* ---------------- emotes, in the order the stages open them */
  /** The head comes up slowly, and the fire comes up with it. */
  ignite: {
    length: 6,
    peak: 3.7,
    keys: [
      [0.8, { hipY: 8, lean: 0.08, bend: 0.17, nod: 2.7, eyes: 0, shrug: -2, nearX: -20, nearY: 51, nearOpen: 0.7, farX: 18, farY: 50, farOpen: 0.7, turn: 0.3 }], [1.8, { hipY: 8, lean: 0.08, bend: 0.17, nod: 2.7, eyes: 0, shrug: -2, nearX: -22, nearY: 50, nearOpen: 0.6, farX: 20, farY: 49, farOpen: 0.6, turn: 0.28 }],
      [2.8, { hipY: 4, lean: 0.03, bend: 0.04, nod: 1.2, eyes: 0.5, shrug: 0.5, nearX: -31, nearY: 46, nearElbow: 0.7, nearOpen: 0.2, farX: 29, farY: 45, farElbow: 0.7, farOpen: 0.2, turn: 0.18, lift: 0.3 }, 0.6], [3.5, { ...proud, nod: -0.6, turn: 0.06, lift: 0.7 }, 0.2], [4.8, { ...proud, nod: -0.2, turn: 0.06, lift: 0.5 }],
    ],
    cues: [{ at: 1.5, do: "gather", count: 8 }, { at: 1.9, do: "sparks", from: "ground", count: 6 }, { at: 2, do: "ribbon", count: 2 }, { at: 2.5, do: "sparks", from: "ground", count: 6 }, { at: 3.3, do: "flare", much: 1 }, { at: 3.35, do: "shock", much: 0.7 }, { at: 3.35, do: "sparks", from: "both", count: 10 }, { at: 3.4, do: "bolt", count: 2 }],
    power: (time) => swell(time, 2.2, 3.4, 4.4, 5.9) * 0.45 - swell(time, 0.1, 0.8, 1.7, 2.7) * 0.8,
  },
  /** The arms draw a wide circle, and the body sinks into its guard. */
  ready: {
    length: 5.8,
    peak: 2.6,
    keys: [
      [0.5, { hipY: 9, nearX: -7, nearY: 38, nearOpen: 0.9, farX: 9, farY: 36, farOpen: 0.9, farFront: 1, nod: 1.2, nearFootX: -8, farFootX: 9 }], [1, { ...low, hipY: 13, nearX: -47, nearY: -12, nearElbow: 0.3, nearOpen: 1, nearWrist: 0.6, farX: 45, farY: -14, farElbow: 0.3, farOpen: 1, farWrist: -0.6, nod: -0.7 }, 0.8],
      [1.4, { ...low, hipY: 26, chest: 0.75, nearX: -22, nearY: 26, nearElbow: 0.9, nearOpen: 0.8, farX: 47, farY: 18, farElbow: 0.2, farOpen: 1, turn: 0.6 }, 0.8], [1.68, { ...guard, hipY: 23, farX: 42, farY: 8 }], [1.95, { ...guard, hipY: 17, farX: 44, farY: 1 }], [3.2, { ...guard, hipX: 1, hipY: 18, farX: 45, farY: 0 }], [4.9, { ...guard, hipX: -2, hipY: 15 }],
    ],
    cues: [{ at: 0.9, do: "ribbon", count: 1 }, { at: 1.64, do: "flare", much: 0.75 }, { at: 1.66, do: "shock", much: 0.7 }, { at: 1.68, do: "sparks", from: "ground", count: 9 }, { at: 1.9, do: "bolt", count: 2, from: "far" }],
  },
  bow: {
    length: 3.4,
    peak: 1.75,
    keys: [[0.7, { ...salute, nod: 0.3 }], [1, { ...salute, nod: 0.3 }], [1.5, { ...salute, lean: 0.24, bend: 0.26, nod: 2.6, eyes: 0.1, hipX: -5 }], [2, { ...salute, lean: 0.24, bend: 0.26, nod: 2.6, eyes: 0.1, hipX: -5 }], [2.6, { ...salute, nod: 0.2 }]],
    cues: [{ at: 1.5, do: "flare", much: 0.35 }, { at: 1.5, do: "ribbon", count: 1 }],
  },
  breathe: {
    length: 7,
    peak: 2.8,
    keys: [
      [1.6, { nearX: -22, nearY: 10, nearElbow: 0.5, nearOpen: 0.9, nearWrist: -0.6, farX: 21, farY: 9, farElbow: 0.5, farOpen: 0.9, farWrist: 0.6, nod: -0.7, bend: -0.05, eyes: 0.35, shrug: 2, air: 0.6 }, 0.3],
      [2.8, { nearX: -30, nearY: -18, nearElbow: -0.2, nearOpen: 1, farX: 30, farY: -19, farElbow: -0.2, farOpen: 1, nod: -1.3, bend: -0.1, eyes: 0.2, shrug: 3, air: 1.2 }, 0.4],
      [4.6, { nearX: -14, nearY: 26, nearElbow: 0.8, nearOpen: 0.9, nearWrist: 0.9, farX: 16, farY: 26, farElbow: 0.8, farOpen: 0.9, farWrist: -0.9, farFront: 1, nod: 0.9, hipY: 7, eyes: 0.2, shrug: -1 }, 0.5],
      [5.6, { nearX: -23, nearY: 47, nearElbow: 0.4, nearOpen: 0.8, farX: 23, farY: 46, farElbow: 0.4, farOpen: 0.8, nod: 0.8, eyes: 0.6 }, 0.4],
    ],
    cues: [{ at: 0.6, do: "gather", count: 6 }, { at: 1.4, do: "gather", count: 6 }, { at: 2.6, do: "flare", much: 0.4 }, { at: 4.4, do: "ribbon", count: 1 }],
    power: (time) => swell(time, 0.4, 2.8, 3, 5) * 0.35,
  },
  boxing: {
    length: 7.8,
    peak: 2.3,
    keys: [
      [0.5, { ...fists, hipY: 15 }], [0.8, { ...fists, hipX: -6, hipY: 12, farX: 30 }], [0.93, jab], [1.02, { ...jab, farX: 64 }], [1.24, { ...fists, hipX: -3 }], [1.4, { ...fists, hipX: -6, farX: 30 }], [1.52, jab], [1.6, { ...jab, farX: 64 }],
      [1.94, loaded], [2.08, cross], [2.34, { ...cross, hipX: 13, nearX: 67 }], [2.66, fists], [3.1, { ...fists, hipX: -11, hipY: 27, lean: -0.16, turn: 0.75 }, 0.5], [3.45, wound], [3.6, hook], [3.78, { ...hook, hipX: 7 }], [4.1, { ...wound, chest: 0.94, nearX: -8, nearY: 24, nearElbow: 0.8 }], [4.26, uppercut], [4.6, { ...uppercut, hipY: 2, nearY: -29 }],
      [5, loaded], [5.16, cross], [5.6, { ...cross, hipX: 14, nearX: 67 }], [6.4, fists], [7, { ...fists, hipX: 0, hipY: 6 }],
    ],
    cues: [
      { at: 0.92, do: "sparks", from: "far", count: 4 }, { at: 1.51, do: "sparks", from: "far", count: 4 }, { at: 2.06, do: "flare", much: 0.55 }, { at: 2.07, do: "sparks", from: "near", count: 9 }, { at: 2.07, do: "shake", much: 0.25 },
      { at: 3.59, do: "sparks", from: "far", count: 7 }, { at: 3.59, do: "flare", much: 0.4 }, { at: 4.24, do: "flare", much: 0.6 }, { at: 4.25, do: "sparks", from: "near", count: 8 }, { at: 4.25, do: "bolt", count: 1, from: "near" },
      { at: 5.14, do: "flare", much: 1 }, { at: 5.15, do: "sparks", from: "near", count: 16 }, { at: 5.15, do: "shock", much: 0.6 }, { at: 5.15, do: "shake", much: 0.6 }, { at: 5.16, do: "bolt", count: 3, from: "near" },
    ],
  },
  /** Dominance. The arms cross, and everything else grows. */
  crossed: {
    length: 7.8,
    peak: 3.8,
    keys: [
      [0.55, { nearX: -42, nearY: 30, nearElbow: 0.6, nearOpen: 0.6, farX: 40, farY: 29, farElbow: 0.6, farOpen: 0.6, chest: 0.98, shrug: 2.5, nod: 0.6, bend: -0.06 }], [1.1, { ...crossed, shrug: 2.6, nod: 0.2, bend: -0.03 }], [1.4, { ...crossed, shrug: 1.2, nod: 0.6 }],
      [2.6, { ...crossed, turn: 0.04, nod: 1.1, eyes: 0.3 }], [3.2, { ...crossed, turn: 0, nod: -0.5, bend: -0.07, lean: -0.02, shrug: 2.2, air: 0.6, eyes: 1, lift: 0.7 }], [6.2, { ...crossed, turn: 0.04, nod: -0.2, bend: -0.06, lean: -0.02, shrug: 1.8, air: 0.5, lift: 0.6 }],
    ],
    cues: [{ at: 1.1, do: "flare", much: 0.3 }, { at: 1.6, do: "gather", count: 12 }, { at: 2.1, do: "gather", count: 8 }, { at: 3.05, do: "flare", much: 1.15 }, { at: 3.1, do: "shock", much: 0.9 }, { at: 3.1, do: "sparks", from: "ground", count: 14 }, { at: 3.1, do: "bolt", count: 4 }, { at: 3.4, do: "ribbon", count: 2 }, { at: 4, do: "bolt", count: 2 }, { at: 4.6, do: "shock", much: 0.45 }, { at: 5, do: "bolt", count: 2 }],
    power: (time) => swell(time, 1.2, 3.2, 5.6, 7.5) * 0.6,
  },
  /** One slow circle after the other. The hands never stop, and the aura follows them. */
  flow: {
    length: 13,
    peak: 2.5,
    keys: [
      [1.2, { ...low, hipY: 13, nearX: -13, nearY: 32, nearOpen: 0.9, nearWrist: 0.4, farX: 13, farY: 31, farOpen: 0.9, farWrist: -0.4, nearFootX: -26, farFootX: 26, farFront: 1 }, 0.7],
      [2.5, { ...low, hipX: -11, hipY: 21, chest: 0.98, turn: -0.35, nearX: -45, nearY: 0, nearElbow: 0.4, nearOpen: 1, nearWrist: -0.9, farX: -6, farY: 22, farElbow: 0.8, farOpen: 1, farWrist: 0.5, farFront: 1, nearFootX: -36, farFootX: 36 }, 1],
      [3.9, { ...low, hipX: 0, hipY: 17, chest: 0.95, turn: 0.1, nearX: -6, nearY: -14, nearElbow: 0.45, nearOpen: 1, nearWrist: -0.6, farX: 15, farY: 33, farElbow: 0.7, farOpen: 1, farWrist: -0.6, farFront: 1, nearFootX: -36, farFootX: 36 }, 1],
      [5.2, { ...low, hipX: 13, hipY: 22, lean: 0.05, chest: 0.6, turn: 0.75, nearX: 14, nearY: 23, nearElbow: 0.7, nearOpen: 1, nearWrist: -0.4, farX: 50, farY: -2, farElbow: -0.45, farOpen: 1, farWrist: -1, farFront: 1, nearFootX: -36, nearToe: 0.2, nearKnee: -0.2, farFootX: 36 }, 1],
      [6.6, { ...low, hipX: 0, hipY: 15, chest: 0.9, turn: 0.3, nearX: -20, nearY: 30, nearElbow: 0.7, nearOpen: 1, nearWrist: -0.2, farX: 12, farY: -17, farElbow: 0.4, farOpen: 1, farWrist: 0.4, farFront: 1, nearFootX: -36, farFootX: 36 }, 1],
      [7.9, { ...low, hipX: -13, hipY: 24, chest: 0.8, turn: 0.2, nearX: -28, nearY: 14, nearElbow: 0.75, nearOpen: 1, nearWrist: -0.3, farX: 2, farY: 17, farElbow: 0.8, farOpen: 1, farWrist: 0.2, farFront: 1, nearFootX: -36, farFootX: 36 }, 0.8],
      [9.1, { ...low, hipX: 15, hipY: 21, lean: 0.12, chest: 0.32, pelvis: 0.4, turn: 0.85, nearX: 46, nearY: 7, nearElbow: 0.45, nearOpen: 1, nearWrist: -1.1, farX: 49, farY: 2, farElbow: -0.35, farOpen: 1, farWrist: -1.1, farFront: 1, nearFootX: -36, nearToe: 0.6, nearKnee: -0.4, farFootX: 36, farToe: 1 }, 0.3],
      [9.9, { ...low, hipX: 16, hipY: 21, lean: 0.12, chest: 0.32, pelvis: 0.4, turn: 0.85, nearX: 48, nearY: 7, nearElbow: 0.4, nearOpen: 1, nearWrist: -1.15, farX: 51, farY: 2, farElbow: -0.3, farOpen: 1, farWrist: -1.15, farFront: 1, nearFootX: -36, nearToe: 0.6, nearKnee: -0.4, farFootX: 36, farToe: 1 }, 0.3],
      [11.4, { hipY: 6, nearX: -17, nearY: 34, nearElbow: 0.6, nearOpen: 0.9, nearWrist: 0.8, farX: 18, farY: 33, farElbow: 0.6, farOpen: 0.9, farWrist: -0.8, farFront: 1, nod: 0.8, eyes: 0.5, nearFootX: -20, farFootX: 20 }, 0.6],
    ],
    cues: [{ at: 1.2, do: "ribbon", count: 1 }, { at: 3, do: "ribbon", count: 1 }, { at: 5, do: "ribbon", count: 1 }, { at: 7.4, do: "gather", count: 14, from: "near" }, { at: 9.02, do: "flare", much: 1 }, { at: 9.05, do: "sparks", from: "both", count: 18 }, { at: 9.05, do: "shock", much: 0.7 }, { at: 9.06, do: "bolt", count: 2, from: "far" }],
    power: (time) => swell(time, 1, 5, 9, 11.5) * 0.3,
  },
  /** Sits down, and light flows into the body from all around. */
  meditate: {
    length: 13,
    peak: 5,
    keys: [[0.7, { hipY: 32, lean: 0.12, nod: 1.4, nearX: -18, nearY: 40, farX: 18, farY: 40, nearFootX: -14, farFootX: 14, nearKnee: 0.8, farKnee: 0.8 }, 0.5], [1.5, STANCES.seated], [11, STANCES.seated], [12, { hipY: 34, lean: 0.14, nod: 1.2, nearX: -18, nearY: 38, farX: 18, farY: 38, nearFootX: -14, farFootX: 14, nearKnee: 0.8, farKnee: 0.8 }, 0.5]],
    cues: [{ at: 2.6, do: "ribbon", count: 1 }, { at: 3, do: "gather", count: 10 }, { at: 4.4, do: "halo", count: 1 }, { at: 5.6, do: "ribbon", count: 1 }, { at: 6, do: "gather", count: 10 }, { at: 7.4, do: "halo", count: 1 }, { at: 8.4, do: "ribbon", count: 1 }, { at: 9, do: "gather", count: 10 }, { at: 12.2, do: "flare", much: 0.6 }],
    power: (time) => swell(time, 2, 8, 10.5, 12.5) * 0.3,
  },
  /** A sudden burst: drawn in, let go, and held against its own force. */
  surge: {
    length: 5,
    peak: 1.55,
    keys: [
      [0.55, gathered], [0.98, { ...gathered, hipY: 38, bend: 0.32 }], [1.12, { ...burst, hipY: 22, nearFootX: -37, farFootX: 38 }], [1.34, { ...burst, hipY: 17, bend: -0.24, nearFootX: -37, farFootX: 38, nearX: -53, nearY: 33, farX: 51, farY: 32 }],
      [2, { ...burst, hipY: 19, nearFootX: -37, farFootX: 38 }], [2.9, { ...burst, hipY: 17, nearFootX: -37, farFootX: 38, nod: -1.2, nearX: -50, nearY: 35, farX: 48, farY: 34 }], [3.9, { ...proud, nod: 0.2 }],
    ],
    cues: [
      { at: 0.1, do: "gather", count: 12 }, { at: 0.4, do: "gather", count: 12 }, { at: 1.08, do: "flare", much: 1.7 }, { at: 1.1, do: "shock", much: 1 }, { at: 1.1, do: "shake", much: 1 }, { at: 1.12, do: "sparks", from: "ground", count: 22 }, { at: 1.12, do: "bolt", count: 5, always: true },
      { at: 1.32, do: "shock", much: 0.7 }, { at: 1.4, do: "ribbon", count: 3 }, { at: 1.7, do: "bolt", count: 3 }, { at: 2.1, do: "flare", much: 1.1 }, { at: 2.1, do: "shock", much: 0.6 }, { at: 2.1, do: "bolt", count: 3 }, { at: 2.6, do: "bolt", count: 2 },
    ],
    power: (time) => swell(time, 1.05, 1.2, 2.6, 4.2) * 0.6 - swell(time, 0.1, 0.7, 0.95, 1.08) * 0.5,
    flash: (time) => swell(time, 1.02, 1.1, 1.12, 1.5) * 0.5,
  },
  kick: {
    length: 4.8,
    peak: 2,
    keys: [[0.5, { ...guard, hipY: 18 }], [1.1, { ...fists, hipX: -9, hipY: 22, chest: 0.8, lean: 0.12 }], [1.38, chamber, 0.4], [1.52, kick], [2.25, { ...kick, hipX: -18.6, farFootY: -129 }], [2.55, chamber, 0.3], [2.92, { ...fists, hipX: 4, hipY: 21, lean: 0.12 }], [3.8, guard]],
    cues: [{ at: 1.49, do: "flare", much: 1 }, { at: 1.51, do: "sparks", from: "foot", count: 16 }, { at: 1.51, do: "shake", much: 0.35 }, { at: 1.53, do: "bolt", count: 2 }, { at: 2.92, do: "shock", much: 0.7 }, { at: 2.92, do: "sparks", from: "ground", count: 8 }],
  },
  /** A whole form: salute, strikes, a crane, a kick, a stamp, and stillness. */
  kata: {
    length: 13.8,
    peak: 5.6,
    keys: [
      [0.6, { ...salute, nod: 1 }], [1.1, { ...salute, nod: 0.2 }], [1.55, { ...low, hipY: 12, nearX: -30, nearY: 20, farX: 29, farY: 19 }], [1.72, { ...low, hipY: 33 }], [2.1, low], [2.23, { ...low, chest: 0.36, turn: 0.85, hipX: 5, nearX: 55, nearY: 4, nearElbow: 0.2, farX: 14, farY: 34 }], [2.52, { ...low, chest: 0.36, turn: 0.85, hipX: 6, nearX: 56, nearY: 4, nearElbow: 0.2, farX: 14, farY: 34 }],
      [2.65, { ...low, hipX: 3, chest: 1, turn: 0.85, farX: 65, farY: 3, farElbow: -0.2, nearX: -24, nearY: 35 }], [3, { ...low, hipX: 3, chest: 1, turn: 0.85, farX: 65, farY: 3, farElbow: -0.2, nearX: -24, nearY: 35 }],
      [3.8, { ...low, hipX: -14, hipY: 24, turn: -0.5, nearX: -48, nearY: -1, nearElbow: 0.3, nearOpen: 1, nearWrist: -0.9, farX: -4, farY: 24, farElbow: 0.8, farOpen: 1, farFront: 1 }, 0.6],
      [5, crane, 0.2], [6.1, { ...crane, nearY: -16, farY: -18, hipY: -1 }], [6.42, { ...crane, hipY: 14, nearX: -30, nearY: 26, nearWrist: 0, farX: 28, farY: 26, farWrist: 0, farFootY: -34 }, 0.3],
      [6.72, chamber, 0.5], [6.86, kick], [7.5, { ...kick, hipX: -18.6, farFootY: -130 }], [7.8, chamber, 0.4], [8.08, { ...fists, hipX: -2, hipY: 14, lean: 0.02, chest: 0.92, nearX: -16, nearY: 20, farFootX: 36, farFootY: -14 }, 0.3],
      [8.26, { ...cross, hipX: 16, hipY: 25, farFootX: 40, nearFootX: -40 }], [9, { ...cross, hipX: 17, hipY: 25, farFootX: 40, nearFootX: -40, nearX: 67 }],
      [9.9, { ...low, hipY: 13, nearX: -34, nearY: -19, nearElbow: -0.3, nearOpen: 1, farX: 34, farY: -20, farElbow: -0.3, farOpen: 1, nod: -0.9 }, 0.5],
      [10.9, { hipY: 5, nearX: -14, nearY: 27, nearElbow: 0.8, nearOpen: 0.9, nearWrist: 0.9, farX: 16, farY: 27, farElbow: 0.8, farOpen: 0.9, farWrist: -0.9, farFront: 1, nod: 0.9, eyes: 0.3, nearFootX: -14, farFootX: 14 }, 0.4], [12.3, { ...salute, nod: 1.4, eyes: 0.4 }],
    ],
    cues: [
      { at: 1.68, do: "shock", much: 0.7 }, { at: 1.68, do: "shake", much: 0.4 }, { at: 2.22, do: "sparks", from: "near", count: 9 }, { at: 2.63, do: "flare", much: 0.6 }, { at: 2.64, do: "sparks", from: "far", count: 9 }, { at: 4.2, do: "ribbon", count: 2 }, { at: 5.2, do: "gather", count: 12 },
      { at: 6.84, do: "flare", much: 1.1 }, { at: 6.85, do: "sparks", from: "foot", count: 16 }, { at: 6.86, do: "bolt", count: 2 }, { at: 8.24, do: "shock", much: 1 }, { at: 8.24, do: "flare", much: 1.3 }, { at: 8.24, do: "shake", much: 0.9 }, { at: 8.25, do: "sparks", from: "near", count: 20 }, { at: 8.26, do: "bolt", count: 4, from: "near" }, { at: 10, do: "ribbon", count: 2 },
    ],
  },
  /** Leaves the ground. */
  hover: {
    length: 9,
    peak: 4.4,
    keys: [
      [1, { ...gathered, hipY: 26, eyes: 0.2 }], [2.2, { ...unbound, rise: 17, nearX: -46, nearY: 40, farX: 45, farY: 39, nod: -0.8 }, 0.4], [4.4, { ...unbound, rise: 24, nearX: -58, nearY: 26, farX: 57, farY: 25, nod: -0.3, turn: 0.1 }, 0.4],
      [6.4, { ...unbound, rise: 20, nearX: -51, nearY: 35, farX: 50, farY: 34, nod: 0.2, turn: 0.2 }, 0.4], [7.4, landed], [8.1, proud],
    ],
    cues: [{ at: 0.4, do: "gather", count: 12 }, { at: 1.1, do: "flare", much: 1.1 }, { at: 1.15, do: "shock", much: 0.8 }, { at: 1.2, do: "sparks", from: "ground", count: 12 }, { at: 1.6, do: "ribbon", count: 2 }, { at: 2.6, do: "halo", count: 2 }, { at: 3.4, do: "ribbon", count: 2 }, { at: 3.6, do: "bolt", count: 2 }, { at: 4.6, do: "bolt", count: 2, from: "both" }, { at: 5.4, do: "halo", count: 1 }, { at: 7.35, do: "shock", much: 0.8 }, { at: 7.35, do: "shake", much: 0.4 }, { at: 7.35, do: "sparks", from: "ground", count: 10 }],
    power: (time) => swell(time, 1, 2.4, 6.4, 8.2) * 0.4,
  },
  /** Winds up, leaves the ground, turns its back, and the foot comes around. */
  cyclone: {
    length: 5,
    peak: 1.74,
    keys: [
      [0.5, { ...guard, hipY: 18 }], [1.05, { ...fists, hipX: -10, hipY: 32, lean: -0.08, chest: 1, pelvis: 0.95, turn: 0.55, nearX: -30, nearY: 26, nearElbow: 0.8, farX: 2, farY: 22, farElbow: 0.9, farFront: 1 }],
      [1.24, { ...fists, hipX: -4, hipY: 4, lean: 0.06, chest: 0, pelvis: 0, turn: 1, nearX: 18, nearY: 18, nearElbow: 0.6, farX: 6, farY: 16, farElbow: -0.8, rise: 10, nearFootX: 2, nearFootY: -6, nearToe: 0.6, nearPitch: -0.7, farFootX: -14, farFootY: -26, farToe: 0.4, farPitch: -0.8 }, 0.6],
      [1.44, { ...fists, hipX: -6, hipY: 2, lean: -0.12, chest: -0.96, pelvis: -0.9, turn: 1.8, nearX: 22, nearY: 26, nearElbow: 0.7, farX: -20, farY: 22, farElbow: 0.7, rise: 25, nearFootX: 4, nearFootY: -22, nearToe: 0.6, nearPitch: -0.9, farFootX: -24, farFootY: -58, farToe: 0.6, farPitch: -0.3, farKnee: 0.8 }, 0.6],
      [1.62, { ...fists, hipX: -14, hipY: 1, lean: -0.52, bend: 0.1, chest: -0.36, pelvis: 0.2, turn: 0.95, nearX: 10, nearY: 24, farX: -4, farY: 28, rise: 26, nearFootX: -10, nearFootY: -16, nearToe: 0.4, nearPitch: -0.8, farFootX: 76, farFootY: -98, farToe: 1, farPitch: 1.2, farKnee: 0.03, lift: 0.6 }],
      [1.82, { ...fists, hipX: -14, hipY: 1, lean: -0.5, bend: 0.1, chest: -0.2, pelvis: 0.3, turn: 0.95, nearX: 6, nearY: 26, farX: 0, farY: 28, rise: 22, nearFootX: -12, nearFootY: -12, nearToe: 0.4, nearPitch: -0.7, farFootX: 75, farFootY: -90, farToe: 1, farPitch: 1.2, farKnee: 0.05, lift: 0.6 }, 0.3],
      [2.16, { ...landed, hipX: 4, hipY: 38, lean: 0.24, chest: 0.6, turn: 0.75, nearX: -30, nearY: 22, farX: 30, farY: 42, farOpen: 0.6, nearFootX: -38, farFootX: 36 }], [3, { ...landed, hipX: 4, hipY: 36, lean: 0.2, chest: 0.6, turn: 0.75, nearX: -30, nearY: 22, farX: 30, farY: 40, farOpen: 0.6, nearFootX: -38, farFootX: 36 }], [4.1, proud],
    ],
    cues: [{ at: 0.6, do: "gather", count: 12 }, { at: 1.14, do: "shock", much: 0.6 }, { at: 1.16, do: "flare", much: 0.9 }, { at: 1.58, do: "flare", much: 1.4 }, { at: 1.6, do: "sparks", from: "foot", count: 22 }, { at: 1.6, do: "shake", much: 0.6 }, { at: 1.62, do: "bolt", count: 4 }, { at: 2.14, do: "shock", much: 1 }, { at: 2.14, do: "shake", much: 0.8 }, { at: 2.16, do: "sparks", from: "ground", count: 16 }, { at: 3.6, do: "ribbon", count: 1 }],
  },
  /** Only the last stage knows this one. A fist to the ground, and the ground answers. */
  dawn: {
    length: 7.6,
    peak: 1.35,
    keys: [
      [0.9, { ...low, hipY: 8, bend: -0.12, nearX: -13, nearY: -46, nearElbow: -0.35, nearOpen: 0, farX: 29, farY: 28, farOpen: 0, nod: -1.7, turn: 0, chest: 0.95 }], [1.45, { ...low, hipY: 5, bend: -0.17, nearX: -14, nearY: -49, nearElbow: -0.35, nearOpen: 0, farX: 30, farY: 27, farOpen: 0, nod: -1.9, turn: 0, chest: 0.95 }],
      [1.6, fallen], [2.6, { ...fallen, eyes: 1, nod: 0.6 }],
      [3.8, { ...unbound, rise: 11 }, 0.3], [5.5, { ...unbound, rise: 15, nearX: -64, nearY: 12, farX: 63, farY: 10 }, 0.2], [6.6, proud],
    ],
    cues: [
      { at: 0.5, do: "gather", count: 14, from: "near" }, { at: 1, do: "bolt", count: 3, from: "near" }, { at: 1.3, do: "bolt", count: 2, from: "near" }, { at: 1.58, do: "shock", much: 1 }, { at: 1.58, do: "flare", much: 1.7 }, { at: 1.58, do: "shake", much: 1.4 }, { at: 1.6, do: "sparks", from: "ground", count: 24 }, { at: 1.6, do: "bolt", count: 5 },
      { at: 1.8, do: "shock", much: 0.8 }, { at: 2.05, do: "shock", much: 0.6 }, { at: 2.9, do: "halo", count: 3 }, { at: 3, do: "ribbon", count: 3 }, { at: 3.6, do: "flare", much: 1.1 }, { at: 4.2, do: "bolt", count: 3 }, { at: 5, do: "bolt", count: 2, from: "both" },
    ],
    power: (time) => swell(time, 1.55, 1.7, 5.2, 7.2) * 0.5,
    pillar: (time) => swell(time, 1.54, 1.66, 1.9, 3.4),
    rose: (time) => swell(time, 2.8, 3.8, 5.2, 6.6) * 0.9,
    flash: (time) => swell(time, 1.52, 1.62, 1.7, 2.4) * 0.8,
  },
  /** For a few seconds it is someone else. */
  awaken: {
    length: 9.4,
    peak: 3.6,
    keys: [
      [0.8, { ...gathered, hipY: 24 }], [1.6, { ...gathered, hipY: 44, bend: 0.34, nearX: 4, nearY: 36, farX: 9, farY: 37 }], [1.86, { ...unbound, rise: 18, bend: -0.28, nearX: -58, nearY: 8, farX: 57, farY: 6 }], [3.2, { ...unbound, rise: 27, nearX: -64, nearY: 10, farX: 63, farY: 8, nod: -1.6 }, 0.3],
      [5, { ...unbound, rise: 24, nearX: -55, nearY: 28, farX: 54, farY: 27, nod: 0.1, turn: 0, bend: -0.12 }, 0.4], [6.2, { ...unbound, rise: 20, nearX: -50, nearY: 34, farX: 49, farY: 33, nod: 0.4, turn: 0, bend: -0.1 }, 0.4], [6.9, landed], [7.8, proud],
    ],
    cues: [
      { at: 0.2, do: "gather", count: 16 }, { at: 0.7, do: "gather", count: 16 }, { at: 1.1, do: "bolt", count: 2, always: true }, { at: 1.4, do: "bolt", count: 3, always: true }, { at: 1.76, do: "flare", much: 1.8 }, { at: 1.78, do: "shock", much: 1 }, { at: 1.78, do: "shake", much: 1.4 }, { at: 1.8, do: "sparks", from: "ground", count: 24 }, { at: 1.82, do: "bolt", count: 6, always: true },
      { at: 2, do: "shock", much: 0.8 }, { at: 2.3, do: "halo", count: 3 }, { at: 2.4, do: "ribbon", count: 4 }, { at: 3.2, do: "bolt", count: 3, always: true }, { at: 4, do: "flare", much: 0.9 }, { at: 4.1, do: "bolt", count: 3, always: true }, { at: 4.8, do: "halo", count: 2 }, { at: 5.6, do: "bolt", count: 2, from: "both", always: true }, { at: 6.85, do: "shock", much: 1 }, { at: 6.85, do: "shake", much: 0.8 }, { at: 6.85, do: "flare", much: 1 }, { at: 6.87, do: "sparks", from: "ground", count: 16 },
    ],
    power: (time) => swell(time, 1.75, 1.95, 6.4, 8.8) * 0.5 - swell(time, 0.1, 0.9, 1.6, 1.78) * 0.5,
    flash: (time) => swell(time, 1.2, 1.82, 2, 2.9),
    pillar: (time) => swell(time, 1.7, 1.9, 2.2, 3.6),
    rose: (time) => swell(time, 1.8, 2.8, 5.8, 7),
    glory: (time) => swell(time, 1.7, 2, 6.6, 8.6),
  },

  /* ---------------- how it answers what happens in the app */
  /** Some XP came in: light flows into the chest, and it straightens up. */
  pulse: {
    length: 2.6,
    peak: 1.2,
    keys: [[0.6, { nod: 1.7, shrug: 0.5, eyes: 0.4, turn: 0.15, bend: 0.06, hipY: 3 }], [1.15, { nod: -0.3, shrug: 2.6, bend: -0.09, turn: 0.12, chest: 0.97, air: 1 }], [1.7, { nod: 0.2, shrug: 1.4, turn: 0.15 }]],
    cues: [{ at: 0.01, do: "gather", count: 10 }, { at: 0.25, do: "gather", count: 9 }, { at: 1.05, do: "flare", much: 0.7 }, { at: 1.06, do: "shock", much: 0.45 }],
  },
  /** A workout was logged: fist to the heart, and a nod. */
  acknowledge: {
    length: 3.4,
    peak: 1,
    keys: [
      [0.35, { nearX: -40, nearY: 28, nearElbow: 0.7, nearOpen: 0, chest: 0.98, nod: 0.2, shrug: 1.5 }], [0.55, { nearX: 3, nearY: 19, nearElbow: 0.8, nearOpen: 0, nearWrist: 0.1, chest: 0.95, turn: 0.05, nod: 0.3, bend: -0.06, shrug: 2.2 }], [0.95, { nearX: 3, nearY: 19, nearElbow: 0.8, nearOpen: 0, nearWrist: 0.1, chest: 0.95, turn: 0.05, nod: 1.9, eyes: 0.4 }],
      [1.5, { nearX: 3, nearY: 19, nearElbow: 0.8, nearOpen: 0, nearWrist: 0.1, chest: 0.97, turn: 0.05, nod: 0.1, bend: -0.05, air: 0.7 }], [2.2, { nearX: 3, nearY: 20, nearElbow: 0.8, nearOpen: 0, turn: 0.1, nod: 0.3 }],
    ],
    cues: [{ at: 0.54, do: "flare", much: 1 }, { at: 0.54, do: "shock", much: 0.75 }, { at: 0.55, do: "sparks", from: "near", count: 16 }, { at: 0.56, do: "bolt", count: 2 }, { at: 0.8, do: "ribbon", count: 2 }],
    power: (time) => swell(time, 0.5, 0.8, 1.6, 3.2) * 0.3,
  },
  /** An achievement: a fist raised, with lightning on it. */
  triumph: {
    length: 4.4,
    peak: 1.7,
    keys: [
      [0.55, { hipY: 14, bend: 0.1, nearX: -18, nearY: 38, nearElbow: 0.8, nearOpen: 0, nod: 1.6, chest: 0.8, nearFootX: -20, farFootX: 21 }], [0.82, { hipY: -2, lean: -0.05, bend: -0.13, chest: 1, shrug: 2.5, nearX: -27, nearY: -48, nearElbow: -0.16, nearOpen: 0, turn: -0.2, nod: -1.9, farX: 34, farY: 40, farElbow: 0.7, farOpen: 0, nearFootX: -20, farFootX: 21, air: 0.8, lift: 0.5 }],
      [1, { hipY: 0, lean: -0.05, bend: -0.1, chest: 1, shrug: 2.2, nearX: -27, nearY: -46, nearElbow: -0.18, nearOpen: 0, turn: -0.2, nod: -1.7, farX: 34, farY: 40, farElbow: 0.7, farOpen: 0, nearFootX: -20, farFootX: 21, air: 0.8, lift: 0.5 }], [2.9, { hipY: 0, lean: -0.04, bend: -0.09, chest: 0.98, shrug: 2.2, nearX: -27, nearY: -47, nearElbow: -0.18, nearOpen: 0, turn: 0.05, nod: -0.5, farX: 34, farY: 40, farElbow: 0.7, farOpen: 0, nearFootX: -20, farFootX: 21, air: 0.7, lift: 0.4 }],
    ],
    cues: [{ at: 0.1, do: "gather", count: 10, from: "near" }, { at: 0.79, do: "flare", much: 1.2 }, { at: 0.8, do: "shock", much: 0.8 }, { at: 0.82, do: "sparks", from: "near", count: 24 }, { at: 0.83, do: "bolt", count: 3, from: "near", always: true }, { at: 1.1, do: "ribbon", count: 2 }, { at: 1.4, do: "bolt", count: 2, from: "near" }, { at: 2, do: "bolt", count: 2, from: "near" }],
    power: (time) => swell(time, 0.75, 0.95, 2.6, 4.2) * 0.3,
  },
  /** A milestone: both arms rise, and rings of light rise with them, one for every part of the way. */
  horizon: {
    length: 5,
    peak: 2,
    keys: [
      [0.6, { hipY: 12, nearX: -16, nearY: 44, nearOpen: 0.9, farX: 16, farY: 43, farOpen: 0.9, farFront: 1, nod: 1.8, bend: 0.12, eyes: 0.4 }], [1.9, { hipY: -2, bend: -0.13, lean: -0.02, nearX: -43, nearY: -25, nearElbow: 0.35, nearOpen: 1, nearWrist: -0.3, farX: 42, farY: -27, farElbow: 0.35, farOpen: 1, farWrist: 0.3, nod: -1.7, chest: 1, turn: 0.05, shrug: 2.5, air: 1, lift: 0.7 }, 0.3],
      [2.9, { hipY: -2, bend: -0.12, lean: -0.02, nearX: -45, nearY: -22, nearElbow: 0.35, nearOpen: 1, nearWrist: -0.3, farX: 44, farY: -24, farElbow: 0.35, farOpen: 1, farWrist: 0.3, nod: -1.3, chest: 1, turn: 0.05, shrug: 2.3, air: 1, lift: 0.6 }], [3.8, { nearX: -34, nearY: 40, nearOpen: 0.4, farX: 32, farY: 39, farOpen: 0.4, nod: 0.4 }, 0.3],
    ],
    cues: [{ at: 0.5, do: "halo", count: 4 }, { at: 0.6, do: "flare", much: 0.7 }, { at: 0.6, do: "shock", much: 0.7 }, { at: 1, do: "sparks", from: "ground", count: 14 }, { at: 1.8, do: "flare", much: 1 }, { at: 1.9, do: "ribbon", count: 2 }],
    power: (time) => swell(time, 0.5, 1.9, 2.9, 4.7) * 0.4,
    rose: (time) => swell(time, 1.1, 2, 2.9, 4.2) * 0.75,
  },
  /** A challenge: one clean strike, and a salute to whoever set it. */
  answer: {
    length: 4.4,
    peak: 0.9,
    keys: [[0.5, { ...loaded, hipX: -12, hipY: 24 }], [0.64, { ...cross, hipX: 15, hipY: 21, nearFootX: -40, farFootX: 36 }], [1.25, { ...cross, hipX: 16, hipY: 21, nearFootX: -40, farFootX: 36, nearX: 67 }], [2.1, { ...salute, nod: 0.3 }], [2.6, { ...salute, nod: 1.7, lean: 0.1, eyes: 0.4 }], [3.2, { ...salute, nod: 0.3 }]],
    cues: [{ at: 0.05, do: "gather", count: 10, from: "near" }, { at: 0.62, do: "flare", much: 1.3 }, { at: 0.63, do: "shock", much: 1 }, { at: 0.63, do: "shake", much: 0.8 }, { at: 0.64, do: "sparks", from: "near", count: 24 }, { at: 0.65, do: "bolt", count: 4, from: "near", always: true }],
  },
  /** Another look takes over, in one blink of light. */
  turn: {
    length: 1.8,
    keys: [[0.4, { hipY: 9, nod: 1.4, bend: 0.08, shrug: 1.5, eyes: 0.2 }], [0.75, { shrug: 2.4, nod: -0.7, lean: -0.02, bend: -0.09, air: 0.8 }]],
    cues: [{ at: 0.42, do: "become" }, { at: 0.42, do: "flare", much: 1.1 }, { at: 0.42, do: "shock", much: 0.7 }, { at: 0.45, do: "sparks", from: "ground", count: 12 }],
    flash: (time) => swell(time, 0.08, 0.38, 0.5, 1.15),
  },
  /**
   * A new level. All light flows in, breaks out as a pillar, and carries it off the ground with the
   * rose window open behind it. The new body is there when the light goes.
   */
  ascend: {
    length: 6.4,
    peak: 2.7,
    keys: [
      [0.75, gathered], [1.25, { ...gathered, hipY: 42, bend: 0.34 }], [1.48, { ...unbound, rise: 16, bend: -0.27, nearX: -57, nearY: 10, farX: 56, farY: 8 }], [2.6, { ...unbound, rise: 25, nearX: -64, nearY: 10, farX: 63, farY: 8 }, 0.3], [3.7, { ...unbound, rise: 19, nod: -0.3, nearX: -54, nearY: 28, farX: 53, farY: 27, turn: 0.04 }, 0.4],
      [4.15, landed], [4.35, { ...landed, hipY: 27 }], [5.1, proud],
    ],
    cues: [
      { at: 0.05, do: "gather", count: 16 }, { at: 0.45, do: "gather", count: 16 }, { at: 0.9, do: "bolt", count: 2, always: true }, { at: 1.36, do: "become" }, { at: 1.36, do: "flare", much: 1.9 }, { at: 1.37, do: "shock", much: 1 }, { at: 1.37, do: "shake", much: 1.3 }, { at: 1.4, do: "sparks", from: "ground", count: 24 }, { at: 1.42, do: "bolt", count: 5, always: true },
      { at: 1.62, do: "shock", much: 0.75 }, { at: 1.8, do: "halo", count: 3 }, { at: 1.9, do: "ribbon", count: 4 }, { at: 2.4, do: "bolt", count: 3, always: true }, { at: 2.8, do: "flare", much: 0.9 }, { at: 3.1, do: "bolt", count: 2, from: "both", always: true }, { at: 4.12, do: "shock", much: 1 }, { at: 4.12, do: "flare", much: 0.9 }, { at: 4.12, do: "shake", much: 0.7 }, { at: 4.14, do: "sparks", from: "ground", count: 14 },
    ],
    power: (time) => swell(time, 1.34, 1.5, 3.9, 6) * 0.5 - swell(time, 0.05, 0.7, 1.2, 1.36) * 0.5,
    flash: (time) => swell(time, 0.8, 1.38, 1.6, 2.5),
    pillar: (time) => swell(time, 1.3, 1.5, 1.8, 3.1),
    rose: (time) => swell(time, 1.4, 2.3, 3.6, 4.7),
    glory: (time) => swell(time, 1.3, 1.6, 3.7, 5.4) * 0.9,
  },
  /** Back after a penalty: the eyes open first, then it stands up, and the fire returns from the ground. */
  wake: {
    length: 5.4,
    peak: 3.6,
    keys: [[0.01, STANCES.waiting], [0.8, { ...STANCES.waiting, eyes: 1, nod: -0.3 }], [1.3, { ...STANCES.waiting, eyes: 1, nod: -0.3 }], [2.1, CROUCH, 0.5], [2.8, { ...proud, hipY: 9, nod: 0.6, bend: 0.02 }], [3.3, { ...proud, hipY: 2, nod: -1, bend: -0.13, nearOpen: 0, farOpen: 0, lift: 0.7 }], [4.3, { ...proud, nod: 0 }]],
    cues: [{ at: 0.8, do: "sparks", from: "ground", count: 8 }, { at: 1.2, do: "gather", count: 12 }, { at: 1.5, do: "ribbon", count: 2 }, { at: 1.9, do: "gather", count: 12 }, { at: 3.1, do: "flare", much: 1.4 }, { at: 3.12, do: "shock", much: 1 }, { at: 3.14, do: "sparks", from: "ground", count: 18 }, { at: 3.15, do: "bolt", count: 2 }, { at: 3.4, do: "halo", count: 2 }],
    power: (time) => swell(time, 2.4, 3.3, 4, 5.3) * 0.4,
  },
} satisfies Record<string, Move>;

export type MoveName = keyof typeof MOVES;

/** What it does by itself, for each stage. The later ones say goodbye to the shy ones. */
export const IDLES: MoveName[][] = [
  ["glance", "viewer", "shoulders", "shift", "wraps"],
  ["glance", "viewer", "shoulders", "shift", "wraps", "clench", "bounce"],
  ["viewer", "shoulders", "shift", "wraps", "clench", "bounce", "channel", "fold"],
  ["viewer", "wraps", "clench", "channel", "fold", "combo", "swell"],
  ["viewer", "clench", "channel", "fold", "combo", "swell", "reign", "reign"],
];
const OWN = new Set(IDLES.flat());
export const isIdle = (name: MoveName): boolean => OWN.has(name);

/* ------------------------------------------------------------------ reading a move */

/** The hips start a movement and the hands finish it. This is how much sooner or later each part is. */
const LEAD: Partial<Record<keyof Pose, number>> = {
  hipX: 0.05, hipY: 0.05, pelvis: 0.045, lean: 0.03, nearFootX: 0.02, farFootX: 0.02, chest: 0.025, bend: 0.01, nearWrist: -0.05, farWrist: -0.05, roll: -0.03, nod: -0.04, nearOpen: -0.03, farOpen: -0.03, air: 0.03,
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
