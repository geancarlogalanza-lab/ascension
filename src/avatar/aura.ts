import type { AuraColor } from "@/domain/avatar.ts";
import type { Tones } from "./body.ts";
import type { Flow } from "./field.ts";
import { blend, clamp, mix, type Rgb } from "./math.ts";

/*
  What the aura is made of at each stage. It does not only get stronger. Every stage adds parts that
  were not there before:

    I    faint wisps, motes that rise from the skin, and a ribbon of light now and then
    II   flames with sharp tongues, and the first of the great flame around the body
    III  the great flame burns openly, with rays, a first bolt of lightning and ten windows of light
         on the ground, and it surges by itself
    IV   fire far above the hood, lightning again and again, stones that lift off
    V    the Presence: a second, larger self made of shadow, with orbiting embers and a crown

  The ten windows on the ground are the level: one lights with every tenth of its XP.
*/

export type Aura = {
  tones: Tones;
  /** Heat at the body, how it moves, and which parts of the body give it off. */
  heat: number;
  flow: Flow;
  hands: number;
  shoulders: number;
  trunk: number;
  legs: number;
  cloth: number;
  /** The fire on the body: how solid it is, how sharp its tongues are, and how much of it is white hot. */
  fire: number;
  crisp: number;
  hot: number;
  /** The great flame around everything: how solid, half its width and its height in units. */
  great: number;
  wide: number;
  tall: number;
  /** How much of it drifts in front of the figure. */
  haze: number;
  smoke: number;
  rays: number;
  /** Embers that rise, for every second, and embers that circle. */
  embers: number;
  orbit: number;
  ribbons: number;
  ring: number;
  /** Lightning for every second. */
  bolts: number;
  /** How long a fast hand or foot leaves light behind, in seconds. */
  trails: number;
  stones: number;
  presence: number;
  /** Surges it makes by itself, for every minute. */
  surges: number;
};

type Amounts = Omit<Aura, "tones">;

const STAGES: Amounts[] = [
  {
    heat: 0.66, flow: { rise: 0.72, sway: 0.42, grain: 0.05, loss: 0.0098 }, hands: 1, shoulders: 1, trunk: 0.8, legs: 0.62, cloth: 0, fire: 0.8, crisp: 0, hot: 0, great: 0, wide: 46, tall: 200,
    haze: 0.1, smoke: 0.35, rays: 0, embers: 2, orbit: 0, ribbons: 0.5, ring: 0, bolts: 0, trails: 0.1, stones: 0, presence: 0, surges: 0,
  },
  {
    heat: 0.72, flow: { rise: 0.84, sway: 0.44, grain: 0.05, loss: 0.0112 }, hands: 1, shoulders: 1, trunk: 0.85, legs: 0.7, cloth: 0.4, fire: 0.84, crisp: 0.45, hot: 0.2, great: 0.3, wide: 52, tall: 214,
    haze: 0.12, smoke: 0.4, rays: 0, embers: 3.2, orbit: 0, ribbons: 1, ring: 0, bolts: 0, trails: 0.16, stones: 0, presence: 0, surges: 0,
  },
  {
    heat: 0.78, flow: { rise: 1, sway: 0.46, grain: 0.052, loss: 0.0104 }, hands: 1, shoulders: 1, trunk: 1, legs: 0.9, cloth: 0.7, fire: 0.92, crisp: 0.75, hot: 0.5, great: 0.58, wide: 60, tall: 226,
    haze: 0.14, smoke: 0.6, rays: 0.25, embers: 4.8, orbit: 0, ribbons: 1.6, ring: 1, bolts: 0.12, trails: 0.2, stones: 0, presence: 0, surges: 2,
  },
  {
    heat: 0.88, flow: { rise: 1.14, sway: 0.5, grain: 0.054, loss: 0.0104 }, hands: 1, shoulders: 1, trunk: 1, legs: 1, cloth: 0.9, fire: 0.96, crisp: 0.95, hot: 0.75, great: 0.8, wide: 68, tall: 236,
    haze: 0.16, smoke: 0.8, rays: 0.65, embers: 6, orbit: 0, ribbons: 2, ring: 1, bolts: 0.6, trails: 0.26, stones: 1, presence: 0, surges: 4,
  },
  {
    heat: 0.96, flow: { rise: 1.24, sway: 0.52, grain: 0.054, loss: 0.0104 }, hands: 1, shoulders: 1, trunk: 1, legs: 1, cloth: 1, fire: 1, crisp: 1, hot: 1, great: 1, wide: 88, tall: 250,
    haze: 0.17, smoke: 0.9, rays: 1, embers: 7, orbit: 1, ribbons: 2.4, ring: 1, bolts: 1.1, trails: 0.32, stones: 1, presence: 1, surges: 5,
  },
];

const AMOUNTS = ["heat", "hands", "shoulders", "trunk", "legs", "cloth", "fire", "crisp", "hot", "great", "wide", "tall", "haze", "smoke", "rays", "embers", "ribbons", "bolts", "trails", "surges"] as const;

/** For pictures of the figure alone. */
export const noAura = (tones: Tones): Aura => ({
  tones, heat: 0, flow: STAGES[0]!.flow, hands: 0, shoulders: 0, trunk: 0, legs: 0, cloth: 0, fire: 0, crisp: 0, hot: 0, great: 0, wide: 50, tall: 200, haze: 0, smoke: 0, rays: 0, embers: 0, orbit: 0, ribbons: 0, ring: 0, bolts: 0, trails: 0, stones: 0, presence: 0, surges: 0,
});

/* ------------------------------------------------------------------ colors */

/** The colors of its own, with a step for every stage. */
export const VIOLET: Tones[] = [
  { deep: [45, 43, 104], body: [92, 90, 186], bright: [170, 172, 246], core: [214, 216, 255], spark: [168, 170, 246] },
  { deep: [28, 44, 156], body: [66, 98, 246], bright: [160, 180, 255], core: [222, 230, 255], spark: [150, 172, 255] },
  { deep: [52, 28, 168], body: [100, 74, 255], bright: [184, 162, 255], core: [234, 228, 255], spark: [140, 176, 255] },
  { deep: [70, 14, 184], body: [124, 42, 255], bright: [210, 154, 255], core: [250, 236, 255], spark: [150, 206, 255] },
  { deep: [52, 18, 176], body: [104, 52, 255], bright: [168, 204, 255], core: [246, 251, 255], spark: [255, 212, 136] },
];

const WHITE: Rgb = [255, 255, 255];
const NIGHT: Rgb = [30, 32, 44];

/** The same climb in the light of the app, from the three colors every light has: bright, middle and deep. */
const inLight = ([bright, middle, deep]: [Rgb, Rgb, Rgb]): Tones[] =>
  [0.5, 0.24, 0.1, 0, 0].map((dull, i) => {
    const near = i / 4;
    return {
      deep: blend(blend(deep, [0, 0, 0], 0.34), NIGHT, dull),
      body: blend(blend(deep, middle, 0.36 + near * 0.3), NIGHT, dull * 0.7),
      bright: blend(blend(middle, bright, 0.5 + near * 0.4), NIGHT, dull * 0.4),
      core: blend(bright, WHITE, 0.45 + near * 0.4),
      spark: blend(bright, WHITE, 0.2),
    };
  });

/** A palette for every color the player can choose. It may be made from the light of the app. */
const PALETTES: Record<AuraColor, (light: [Rgb, Rgb, Rgb]) => Tones[]> = { violet: () => VIOLET, light: inLight };
export const paletteOf = (color: AuraColor, light: [Rgb, Rgb, Rgb]): Tones[] => PALETTES[color](light);

/** While a penalty runs the fire loses its color. A freeze turns it to ice. */
const MOODS: Record<"dormant" | "frozen", Tones> = {
  dormant: { deep: [40, 41, 62], body: [78, 80, 112], bright: [140, 143, 178], core: [184, 187, 214], spark: [140, 143, 178] },
  frozen: { deep: [26, 60, 92], body: [84, 146, 190], bright: [170, 212, 236], core: [232, 246, 255], spark: [190, 224, 244] },
};

const mixTones = (a: Tones, b: Tones, share: number): Tones => ({
  deep: blend(a.deep, b.deep, share),
  body: blend(a.body, b.body, share),
  bright: blend(a.bright, b.bright, share),
  core: blend(a.core, b.core, share),
  spark: blend(a.spark, b.spark, share),
});

export const chill = (tones: Tones, mood: "dormant" | "frozen", share: number): Tones => (share <= 0 ? tones : mixTones(tones, MOODS[mood], share));

/** For a few seconds of glory it burns white and gold. */
const GLORY: Tones = { deep: [72, 24, 196], body: [122, 66, 255], bright: [214, 206, 255], core: [255, 255, 255], spark: [255, 222, 150] };
export const exalt = (tones: Tones, share: number): Tones => (share <= 0 ? tones : mixTones(tones, GLORY, share));

export function auraAt(stage: number, growth = 0, palette = VIOLET): Aura {
  const last = STAGES.length - 1;
  const [i, j] = [Math.max(0, Math.min(last, stage)), Math.min(last, stage + 1)];
  const [here, next] = [STAGES[i]!, STAGES[j]!];
  const share = clamp(growth) * 0.62;
  const grown: Aura = { ...here, flow: { ...here.flow }, tones: mixTones(palette[i]!, palette[j]!, share) };
  for (const key of AMOUNTS) grown[key] = mix(here[key], next[key], share);
  for (const key of ["rise", "sway", "grain", "loss"] as const) grown.flow[key] = mix(here.flow[key], next.flow[key], share);
  // Something new waits for its stage instead of fading in from nowhere.
  if (!here.bolts) grown.bolts = 0;
  if (!here.surges) grown.surges = 0;
  if (!here.rays) grown.rays = 0;
  return grown;
}
