import { DEFAULT_RANKS } from "./defaults.ts";
import type { AvatarChoice, Rank } from "./types";

/*
  The avatar has no progress of its own. What it looks like and what it can do follow from the level
  and from the ranks the player set. All that is ever stored is what the player chose to show.
*/

/** What each form adds, from the first to the last. */
export const FORM_NAMES = ["Plain hood", "Long scarf", "Split coat", "Mantle", "Spiked guard", "Four tails", "Crown"];
export const FORM_COUNT = FORM_NAMES.length;

/** A form, and how far it has grown towards the next one, from 0 to 1. */
export type Appearance = { form: number; growth: number };

/** The seven forms are spread over the player's own ranks, however many there are. */
export function appearanceAt(level: number, ranks: Rank[]): Appearance {
  const steps = ranks.length > 1 ? ranks : DEFAULT_RANKS;
  let i = 0;
  while (i + 1 < steps.length && steps[i + 1]!.level <= level) i++;
  const [here, next] = [steps[i]!, steps[i + 1]];
  const share = next ? (level - here.level) / (next.level - here.level) : 0;
  const along = ((i + share) * (FORM_COUNT - 1)) / (steps.length - 1);
  // A hair of rounding must not hold a form back.
  const form = Math.floor(along + 1e-9);
  return { form, growth: Math.max(0, along - form) };
}

/** The level at which each form begins. */
export function formLevels(ranks: Rank[]): number[] {
  const levels: number[] = [];
  for (let level = 1; levels.length < FORM_COUNT; level++) while (levels.length <= appearanceAt(level, ranks).form) levels.push(level);
  return levels;
}

/** Something the avatar can do from a form on. */
export type Skill = { id: string; name: string; form: number };

export const EMOTES: Skill[] = [
  { id: "bow", name: "Bow", form: 0 },
  { id: "breathe", name: "Deep breath", form: 0 },
  { id: "ready", name: "On guard", form: 0 },
  { id: "boxing", name: "Shadowbox", form: 1 },
  { id: "crossed", name: "Cross arms", form: 1 },
  { id: "flow", name: "Slow form", form: 2 },
  { id: "meditate", name: "Meditate", form: 2 },
  { id: "kick", name: "High kick", form: 3 },
  { id: "kata", name: "Full sequence", form: 4 },
  { id: "hover", name: "Leave the ground", form: 5 },
  { id: "dawn", name: "Daybreak", form: 6 },
];

export const STANCE_CHOICES: Skill[] = [
  { id: "form", name: "At ease", form: 0 },
  { id: "crossed", name: "Arms crossed", form: 1 },
  { id: "guard", name: "On guard", form: 2 },
  { id: "seated", name: "Seated", form: 2 },
];

/** What is worn and done now. A choice that is not reached anymore waits until it is again. */
export function wornChoice(choice: AvatarChoice, reached: Appearance): { worn: Appearance; stance: string; emote: string | null } {
  const open = (skills: Skill[], id: string | null) => skills.find((skill) => skill.id === id && skill.form <= reached.form)?.id;
  return {
    worn: choice.form !== null && choice.form < reached.form ? { form: choice.form, growth: 0 } : reached,
    stance: open(STANCE_CHOICES, choice.stance) ?? "form",
    emote: open(EMOTES, choice.emote) ?? null,
  };
}
