import type { Rarity } from "@/domain/types.ts";

type Rgb = readonly [number, number, number];
type Metal = readonly [shadow: Rgb, middle: Rgb, light: Rgb];

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;

/** Rarity is the material a relic is made of. "stone" is any relic that is still locked. */
const METALS: Record<Rarity | "stone", Metal> = {
  common: [rgb("#262a30"), rgb("#6d737d"), rgb("#c9ced6")],
  uncommon: [rgb("#2e1a10"), rgb("#9d613b"), rgb("#f3c19a")],
  rare: [rgb("#3a424d"), rgb("#a3afbe"), rgb("#fbfdff")],
  epic: [rgb("#432807"), rgb("#cc9136"), rgb("#ffecb8")],
  legendary: [rgb("#5c1d0c"), rgb("#e8953a"), rgb("#fffbe8")],
  stone: [rgb("#0e1012"), rgb("#1f2328"), rgb("#383d45")],
};

const cache = new Map<string, string>();

export function shade(metal: Rarity | "stone", tone: number): string {
  const key = `${metal}${tone}`;
  let color = cache.get(key);
  if (!color) {
    const [shadow, middle, light] = METALS[metal];
    const [a, b, t] = tone < 0.5 ? [shadow, middle, tone * 2] : [middle, light, tone * 2 - 1];
    color = `rgb(${a.map((channel, i) => Math.round(channel + (b[i]! - channel) * t)).join(" ")})`;
    cache.set(key, color);
  }
  return color;
}

export const RARITY_NAMES: Record<Rarity, string> = { common: "Common", uncommon: "Uncommon", rare: "Rare", epic: "Epic", legendary: "Legendary" };
