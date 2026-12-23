import { clamp, mix } from "./math.ts";
import type { Pose } from "./pose.ts";

/*
  The five stages of the warrior. The body starts slender and grows with every level. The outfit
  opens up as it does: a closed tunic, a tunic without sleeves, an open vest, and in the end only a
  strap, a guard and a long waist cloth. Hood, scarf and wrapped wrists stay from first to last, so
  it is always the same person.
*/

export type Look = {
  /** The body: 0 is slender, 1 fully grown. */
  build: number;
  /** How clearly the muscles stand apart. */
  cut: number;
  /** Lines of light under the skin. */
  marks: number;
  /** 0 is a soft plain hood, 1 the full pointed arch. */
  peak: number;
  /** Scarf: how many tails and how long. */
  tails: number;
  tail: number;
  /** Tunic: whether there is one, how far it stands open, and how long its sleeves are. */
  vest: number;
  open: number;
  sleeves: number;
  /** Height of the belt above the hips. It sinks as the outfit opens. */
  belt: number;
  sash: number;
  /** Waist cloth: how far it falls, how wide it opens, and how torn its hem is. */
  skirt: number;
  flare: number;
  torn: number;
  /** Cloth around the forearms, from the wrist up. */
  wraps: number;
  bracers: number;
  /** A strap across the chest, and the guard it holds on the far shoulder. */
  strap: number;
  guard: number;
  cape: number;
  crown: number;
  /** How much of the trim is lit, and how much light the cloth holds inside. */
  trim: number;
  lining: number;
  eyes: number;
  /** How far cloth is carried by the aura while standing still. */
  lift: number;
  stance: Partial<Pose>;
};

export const LOOKS: Look[] = [
  // The Awakening. A loose tunic on narrow shoulders, head low, weight on one leg.
  {
    build: 0, cut: 0.06, marks: 0, peak: 0.1, tails: 1, tail: 36, vest: 1, open: 0, sleeves: 0.42, belt: 9, sash: 16, skirt: 19, flare: 0.2, torn: 0, wraps: 0.34, bracers: 0, strap: 0, guard: 0, cape: 0, crown: 0,
    trim: 0, lining: 0, eyes: 0.5, lift: 0.04,
    stance: { hipX: -3, lean: 0.055, bend: 0.07, roll: 0.06, nod: 1.15, turn: 0.42, nearX: -21, nearY: 55, nearElbow: 0.32, nearOpen: 0.45, farX: 18, farY: 54, farElbow: 0.32, farOpen: 0.45, nearFootX: -8, farFootX: 12, farKnee: 0.5, shrug: -2 },
  },
  // The Initiate. The sleeves are gone and the collar opens.
  {
    build: 0.3, cut: 0.36, marks: 0, peak: 0.5, tails: 2, tail: 62, vest: 1, open: 0.36, sleeves: 0, belt: 7, sash: 26, skirt: 27, flare: 0.24, torn: 0.2, wraps: 0.52, bracers: 0, strap: 0, guard: 0, cape: 0, crown: 0,
    trim: 0.12, lining: 0, eyes: 0.7, lift: 0.18,
    stance: { hipX: -3, lean: 0.03, bend: 0.02, roll: 0.03, nod: 0.6, nearX: -26, nearY: 53, nearElbow: 0.45, nearOpen: 0.15, farX: 23, farY: 52, farElbow: 0.45, farOpen: 0.15, nearFootX: -11, farFootX: 16, farKnee: 0.5, shrug: -0.4 },
  },
  // The Disciplined. An open vest over a strong chest.
  {
    build: 0.58, cut: 0.68, marks: 0, peak: 0.8, tails: 2, tail: 82, vest: 1, open: 0.92, sleeves: 0, belt: 2, sash: 36, skirt: 50, flare: 0.28, torn: 0.5, wraps: 0.72, bracers: 0.6, strap: 0, guard: 0, cape: 0, crown: 0,
    trim: 0.36, lining: 0.12, eyes: 0.84, lift: 0.36,
    stance: { hipX: -3, lean: 0.01, bend: 0, roll: 0.02, nod: 0.45, chest: 0.88, nearX: -31, nearY: 50, nearElbow: 0.55, nearOpen: 0, farX: 28, farY: 49, farElbow: 0.55, farOpen: 0, nearFootX: -14, farFootX: 20, farKnee: 0.45, shrug: 0.4 },
  },
  // The Ascendant. Bare to the waist, a guard on one shoulder, a long torn waist cloth.
  {
    build: 0.82, cut: 0.88, marks: 0.25, peak: 1, tails: 3, tail: 104, vest: 0, open: 1, sleeves: 0, belt: 1, sash: 46, skirt: 74, flare: 0.31, torn: 0.8, wraps: 0.8, bracers: 1, strap: 1, guard: 1, cape: 0, crown: 0,
    trim: 0.72, lining: 0.36, eyes: 0.95, lift: 0.62,
    stance: { hipX: -2, lean: 0, bend: -0.02, nod: 0.5, chest: 0.9, nearX: -35, nearY: 47, nearElbow: 0.64, nearOpen: 0, farX: 32, farY: 46, farElbow: 0.64, farOpen: 0, nearFootX: -18, farFootX: 24, farKnee: 0.4, shrug: 1 },
  },
  // The Transcendent. Light runs under the skin, and a crown of it stands over the hood.
  {
    build: 1, cut: 1, marks: 1, peak: 1.15, tails: 4, tail: 126, vest: 0, open: 1, sleeves: 0, belt: 0.5, sash: 54, skirt: 86, flare: 0.36, torn: 1, wraps: 0.84, bracers: 1, strap: 1, guard: 1, cape: 1, crown: 1,
    trim: 1, lining: 1, eyes: 1, lift: 1,
    stance: { hipX: 0, lean: -0.015, bend: -0.04, nod: 0.35, turn: 0.34, chest: 0.92, nearX: -40, nearY: 42, nearElbow: 0.72, nearOpen: 0.7, nearWrist: 0.25, farX: 37, farY: 41, farElbow: 0.72, farOpen: 0.7, farWrist: -0.25, nearFootX: -18, farFootX: 23, farKnee: 0.4, shrug: 1.4 },
  },
];

/** Parts that can be half of something. Everything else arrives with its stage. */
const GROWING = ["peak", "tail", "open", "sleeves", "belt", "sash", "skirt", "flare", "torn", "wraps", "marks", "trim", "lining", "eyes", "lift"] as const;

/**
 * The look at one point of the climb. The body follows every single level and is most of the way to
 * the next stage when that stage begins. The outfit changes a little in between and visibly when a
 * stage is reached.
 */
export function lookAt(stage: number, growth = 0): Look {
  const last = LOOKS.length - 1;
  const here = LOOKS[Math.max(0, Math.min(last, stage))]!;
  const next = LOOKS[Math.min(last, stage + 1)]!;
  const share = clamp(growth);
  if (!share || here === next) return here;
  const grown = { ...here };
  for (const key of ["build", "cut"] as const) grown[key] = mix(here[key], next[key], share * 0.78);
  for (const key of GROWING) grown[key] = mix(here[key], next[key], share * 0.5);
  // A vest that is about to go is still a vest.
  if (here.vest && !next.vest) grown.open = mix(here.open, 1, share);
  return grown;
}
