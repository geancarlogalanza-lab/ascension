import { DEFAULT_RANKS } from "./defaults.ts";
import type { AvatarChoice, Rank } from "./types";

/*
  The avatar has no progress of its own. What it looks like and what it can do follow from the level
  and from the ranks the player set. All that is ever stored is what the player chose to show.
*/

/** The five stages it grows through. The body is fiction, like the rest of the climb: it says nothing about the player's own. */
export const STAGES = [
  { name: "The Awakening", physique: "Slender", aura: "Faint wisps" },
  { name: "The Initiate", physique: "Athletic", aura: "First flames" },
  { name: "The Disciplined", physique: "Muscular", aura: "Open fire" },
  { name: "The Ascendant", physique: "Powerful", aura: "Fire and lightning" },
  { name: "The Transcendent", physique: "Peak form", aura: "The Presence" },
];
export const STAGE_COUNT = STAGES.length;
export const LAST_STAGE = STAGE_COUNT - 1;

/** A stage, and how far it has grown towards the next one, from 0 to 1. */
export type Appearance = { stage: number; growth: number };

/**
 * Where each stage begins on the way from the first rank to the last. With the ranks a new player
 * starts with, the second stage comes with the second rank, the fourth with the sixth and the fifth
 * with the last one.
 */
const BEGINS = [0, 1 / 6, 1 / 2, 5 / 6, 1];

/** The stages are spread over the player's own ranks, however many there are. */
export function appearanceAt(level: number, ranks: Rank[]): Appearance {
  const steps = ranks.length > 1 ? ranks : DEFAULT_RANKS;
  let i = 0;
  while (i + 1 < steps.length && steps[i + 1]!.level <= level) i++;
  const [here, next] = [steps[i]!, steps[i + 1]];
  const share = next ? (level - here.level) / (next.level - here.level) : 0;
  // A hair of rounding must not hold a stage back.
  const along = (i + share) / (steps.length - 1) + 1e-9;
  let stage = 0;
  while (stage < LAST_STAGE && BEGINS[stage + 1]! <= along) stage++;
  if (stage === LAST_STAGE) return { stage, growth: 0 };
  const [from, until] = [BEGINS[stage]!, BEGINS[stage + 1]!];
  const growth = (along - from) / (until - from);
  return { stage, growth: growth < 1e-6 ? 0 : growth };
}

/** The level at which each stage begins. */
export function stageLevels(ranks: Rank[]): number[] {
  const levels: number[] = [];
  for (let level = 1; levels.length < STAGE_COUNT; level++) while (levels.length <= appearanceAt(level, ranks).stage) levels.push(level);
  return levels;
}

/** Something the avatar can do from a stage on. The signature moves are the ones it is known for. */
export type Skill = { id: string; name: string; stage: number; signature?: true };

export const EMOTES: Skill[] = [
  { id: "ignite", name: "Aura ignition", stage: 0, signature: true },
  { id: "ready", name: "Combat stance", stage: 0, signature: true },
  { id: "bow", name: "Bow", stage: 0 },
  { id: "breathe", name: "Deep breath", stage: 0 },
  { id: "boxing", name: "Shadowbox", stage: 1 },
  { id: "crossed", name: "Dominance", stage: 1, signature: true },
  { id: "flow", name: "Slow form", stage: 1 },
  { id: "meditate", name: "Meditate", stage: 1 },
  { id: "surge", name: "Power surge", stage: 2, signature: true },
  { id: "kick", name: "High kick", stage: 2 },
  { id: "kata", name: "Full sequence", stage: 2 },
  { id: "hover", name: "Leave the ground", stage: 3 },
  { id: "cyclone", name: "Spinning kick", stage: 3 },
  { id: "dawn", name: "Ground breaker", stage: 4 },
  { id: "awaken", name: "Awakening", stage: 4, signature: true },
];

/** The colors the aura can have. A new one goes here and gets its palette in src/avatar/aura.ts. */
export const AURA_COLORS = [
  { id: "violet", name: "Violet" },
  { id: "light", name: "The light of the app" },
] as const;
export type AuraColor = (typeof AURA_COLORS)[number]["id"];

export const STANCE_CHOICES: Skill[] = [
  { id: "form", name: "At ease", stage: 0 },
  { id: "crossed", name: "Arms crossed", stage: 1 },
  { id: "guard", name: "On guard", stage: 1 },
  { id: "seated", name: "Seated", stage: 1 },
];

/** What is worn and done now. A choice that is not reached anymore waits until it is again. */
export function wornChoice(choice: AvatarChoice, reached: Appearance): { worn: Appearance; stance: string; color: AvatarChoice["color"]; emote: string | null } {
  const open = (skills: Skill[], id: string | null) => skills.find((skill) => skill.id === id && skill.stage <= reached.stage)?.id;
  return {
    worn: choice.stage !== null && choice.stage < reached.stage ? { stage: choice.stage, growth: 0 } : reached,
    stance: open(STANCE_CHOICES, choice.stance) ?? "form",
    color: choice.color,
    emote: open(EMOTES, choice.emote) ?? null,
  };
}
