import type { Flow } from "./field.ts";
import { clamp, mix } from "./math.ts";

/*
  What the aura is made of at each form. It does not only get brighter. Every form adds a part that
  was not there before:

    1  a faint warmth on the hands and shoulders
    2  it climbs from the whole upper body, and the first embers leave it
    3  a ring of ten windows opens on the ground
    4  wisps start to circle the body
    5  a rose window stands behind the hood
    6  the figure casts a second self of light, and stones lift off the ledge
    7  the rose window doubles, and rays come through it

  The ten windows of the ring and the rose are the level: one lights with every tenth of its XP.
*/

export type Aura = {
  /** Heat at the body, from 0 to 1. */
  heat: number;
  flow: Flow;
  /** Which parts of the body give off heat. */
  hands: number;
  shoulders: number;
  trunk: number;
  legs: number;
  cloth: number;
  /** How much of it drifts in front of the figure. */
  haze: number;
  embers: number;
  ring: number;
  wisps: number;
  rose: number;
  stones: number;
  echo: number;
  outer: number;
  rays: number;
};

export const AURAS: Aura[] = [
  { heat: 0.24, flow: { rise: 0.66, sway: 0.34, grain: 0.05, loss: 0.0058 }, hands: 1, shoulders: 0.9, trunk: 0.25, legs: 0, cloth: 0, haze: 0.05, embers: 0, ring: 0, wisps: 0, rose: 0, stones: 0, echo: 0, outer: 0, rays: 0 },
  { heat: 0.31, flow: { rise: 0.74, sway: 0.38, grain: 0.05, loss: 0.0068 }, hands: 1, shoulders: 1, trunk: 0.75, legs: 0.2, cloth: 0.2, haze: 0.07, embers: 1.2, ring: 0, wisps: 0, rose: 0, stones: 0, echo: 0, outer: 0, rays: 0 },
  { heat: 0.38, flow: { rise: 0.8, sway: 0.4, grain: 0.052, loss: 0.0084 }, hands: 1, shoulders: 1, trunk: 0.9, legs: 0.6, cloth: 0.5, haze: 0.09, embers: 2, ring: 1, wisps: 0, rose: 0, stones: 0, echo: 0, outer: 0, rays: 0 },
  { heat: 0.46, flow: { rise: 0.88, sway: 0.43, grain: 0.054, loss: 0.009 }, hands: 1, shoulders: 1, trunk: 1, legs: 0.75, cloth: 0.7, haze: 0.1, embers: 2.8, ring: 1, wisps: 1, rose: 0, stones: 0, echo: 0, outer: 0, rays: 0 },
  { heat: 0.54, flow: { rise: 0.95, sway: 0.45, grain: 0.055, loss: 0.0098 }, hands: 1, shoulders: 1, trunk: 1, legs: 0.8, cloth: 0.85, haze: 0.11, embers: 3.4, ring: 1, wisps: 2, rose: 1, stones: 0, echo: 0, outer: 0, rays: 0 },
  { heat: 0.62, flow: { rise: 1.05, sway: 0.48, grain: 0.056, loss: 0.0106 }, hands: 1, shoulders: 1, trunk: 1, legs: 0.9, cloth: 1, haze: 0.12, embers: 4, ring: 1, wisps: 2, rose: 1, stones: 1, echo: 1, outer: 0, rays: 0 },
  { heat: 0.72, flow: { rise: 1.15, sway: 0.5, grain: 0.056, loss: 0.0112 }, hands: 1, shoulders: 1, trunk: 1, legs: 1, cloth: 1, haze: 0.13, embers: 4.6, ring: 1, wisps: 3, rose: 1, stones: 1, echo: 1, outer: 1, rays: 1 },
];

/** For pictures of the figure alone. */
export const NO_AURA: Aura = { heat: 0, flow: AURAS[0]!.flow, hands: 0, shoulders: 0, trunk: 0, legs: 0, cloth: 0, haze: 0, embers: 0, ring: 0, wisps: 0, rose: 0, stones: 0, echo: 0, outer: 0, rays: 0 };

export function auraAt(index: number, growth = 0): Aura {
  const here = AURAS[Math.max(0, Math.min(AURAS.length - 1, index))]!;
  const next = AURAS[Math.min(AURAS.length - 1, index + 1)]!;
  const share = clamp(growth) * 0.6;
  if (!share || here === next) return here;
  const grown = { ...here, flow: { ...here.flow } };
  for (const key of ["heat", "hands", "shoulders", "trunk", "legs", "cloth", "haze", "embers"] as const) grown[key] = mix(here[key], next[key], share);
  for (const key of ["rise", "sway", "grain", "loss"] as const) grown.flow[key] = mix(here.flow[key], next.flow[key], share);
  return grown;
}
