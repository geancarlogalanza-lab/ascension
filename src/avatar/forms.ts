import { mix } from "./math.ts";
import type { Pose } from "./pose.ts";

/*
  The seven forms. They only ever add craft: more cloth, better armor, more light, a surer stance.
  The body itself never changes.
*/

export type Form = {
  /** 0 is a soft plain hood, 1 the full pointed arch. */
  peak: number;
  /** Scarf: how many tails and how long. */
  tails: number;
  tail: number;
  /** Coat: how far it falls below the belt, and how wide it opens. */
  coat: number;
  flare: number;
  sleeves: number;
  sash: number;
  /** Present or not, in the order they are earned. */
  mantle: number;
  bracers: number;
  shoulder: number;
  crown: number;
  /** How much of the trim is lit, and how much light the coat holds inside. */
  trim: number;
  lining: number;
  eyes: number;
  /** How far cloth is carried by the aura while standing still. */
  lift: number;
  stance: Partial<Pose>;
};

export const FORMS: Form[] = [
  // A plain hood and training clothes. Arms loose, weight on one leg.
  {
    peak: 0.12, tails: 1, tail: 34, coat: 23, flare: 0.24, sleeves: 0.22, sash: 17, mantle: 0, bracers: 0, shoulder: 0, crown: 0, trim: 0, lining: 0, eyes: 0.55, lift: 0,
    stance: { hipX: -3, lean: 0.05, bend: 0.02, roll: 0.05, nod: 0.7, turn: 0.45, nearX: -23, nearY: 56, nearElbow: 0.3, farX: 20, farY: 55, farElbow: 0.3, nearFootX: -8, farFootX: 13, farKnee: 0.5, shrug: -1.4 },
  },
  // The arch takes shape, and the scarf grows a second tail.
  {
    peak: 0.55, tails: 2, tail: 60, coat: 34, flare: 0.25, sleeves: 0.4, sash: 24, mantle: 0, bracers: 0, shoulder: 0, crown: 0, trim: 0.12, lining: 0, eyes: 0.7, lift: 0.16,
    stance: { hipX: -3, lean: 0.04, bend: 0.01, roll: 0.04, nod: 0.5, nearX: -25, nearY: 55, nearElbow: 0.4, nearOpen: 0.2, farX: 22, farY: 54, farElbow: 0.4, farOpen: 0.2, nearFootX: -10, farFootX: 15, farKnee: 0.5 },
  },
  // A split coat to the knee.
  {
    peak: 0.8, tails: 2, tail: 76, coat: 52, flare: 0.27, sleeves: 0.65, sash: 32, mantle: 0, bracers: 0.5, shoulder: 0, crown: 0, trim: 0.3, lining: 0.08, eyes: 0.8, lift: 0.34,
    stance: { hipX: -3, lean: 0.03, roll: 0.03, nod: 0.4, nearX: -28, nearY: 53.5, nearElbow: 0.5, nearOpen: 0.05, farX: 25, farY: 52.5, farElbow: 0.5, farOpen: 0.05, nearFootX: -12, farFootX: 18, farKnee: 0.5 },
  },
  // The mantle, and bracers with slits.
  {
    peak: 0.95, tails: 2, tail: 88, coat: 60, flare: 0.3, sleeves: 0.85, sash: 38, mantle: 1, bracers: 1, shoulder: 0, crown: 0, trim: 0.48, lining: 0.18, eyes: 0.88, lift: 0.48,
    stance: { hipX: -2.5, lean: 0.02, bend: 0, roll: 0.02, nod: 0.4, chest: 0.88, nearX: -31, nearY: 51.5, nearElbow: 0.6, nearOpen: 0, farX: 28, farY: 50.5, farElbow: 0.6, farOpen: 0, nearFootX: -14, farFootX: 20, farKnee: 0.45, shrug: 0.4 },
  },
  // A long coat, trimmed with light.
  {
    peak: 1, tails: 2, tail: 98, coat: 82, flare: 0.3, sleeves: 1, sash: 44, mantle: 1, bracers: 1, shoulder: 1, crown: 0, trim: 0.7, lining: 0.34, eyes: 0.94, lift: 0.6,
    stance: { hipX: -2, lean: 0.01, bend: -0.01, nod: 0.45, chest: 0.9, nearX: -33, nearY: 49.5, nearElbow: 0.68, nearOpen: 0, farX: 30, farY: 48.5, farElbow: 0.68, farOpen: 0, nearFootX: -16, farFootX: 21, farKnee: 0.4, shrug: 0.8 },
  },
  // Four tails, half cloth and half light.
  {
    peak: 1.08, tails: 4, tail: 108, coat: 84, flare: 0.34, sleeves: 1, sash: 48, mantle: 1, bracers: 1, shoulder: 1, crown: 0, trim: 0.86, lining: 0.62, eyes: 1, lift: 0.8,
    stance: { hipX: -1, lean: -0.01, bend: -0.02, nod: 0.35, chest: 0.9, nearX: -35, nearY: 47, nearElbow: 0.7, nearOpen: 0.75, nearWrist: 0.2, farX: 32, farY: 46, farElbow: 0.7, farOpen: 0.75, nearFootX: -15, farFootX: 19, farKnee: 0.4, shrug: 1 },
  },
  // The crown.
  {
    peak: 1.15, tails: 4, tail: 122, coat: 88, flare: 0.38, sleeves: 1, sash: 52, mantle: 1, bracers: 1, shoulder: 1, crown: 1, trim: 1, lining: 1, eyes: 1, lift: 1,
    stance: { hipX: 0, lean: -0.02, bend: -0.03, nod: 0.3, turn: 0.36, chest: 0.92, nearX: -37, nearY: 45, nearElbow: 0.72, nearOpen: 0.9, nearWrist: 0.3, farX: 34, farY: 44, farElbow: 0.72, farOpen: 0.9, nearFootX: -15, farFootX: 18, farKnee: 0.4, shrug: 1.2 },
  },
];

export const LAST = FORMS.length - 1;

/**
 * The look at one point of the climb. Within a rank it moves part of the way to the next form, so
 * every level changes something small and every rank something large.
 */
export function formAt(index: number, growth = 0): Form {
  const here = FORMS[Math.max(0, Math.min(LAST, index))]!;
  const next = FORMS[Math.min(LAST, index + 1)]!;
  const share = Math.max(0, Math.min(1, growth)) * 0.55;
  if (!share || here === next) return here;
  const grown = { ...here };
  for (const key of ["peak", "tail", "coat", "flare", "sash", "trim", "lining", "eyes", "lift"] as const) grown[key] = mix(here[key], next[key], share);
  return grown;
}
