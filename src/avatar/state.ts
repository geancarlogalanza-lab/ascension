import { computed } from "@preact/signals";
import { climb, mood } from "@/app/climb.ts";
import { derived, profile, settings, today, training } from "@/data/store.ts";
import { appearanceAt, stageLevels, wornChoice, type Appearance } from "@/domain/avatar.ts";
import { dayNumber } from "@/domain/time.ts";

/* What the avatar looks like right now, worked out from what the app already knows. */

/** The stage the level has reached, and the level where every stage begins. */
export const reached = computed<Appearance>(() => appearanceAt(climb.value.level, settings.value.ranks));
export const beginnings = computed(() => stageLevels(settings.value.ranks));

export const worn = computed(() => wornChoice(profile.value.avatar, reached.value));

/** Today is marked as a recovery day, and nothing was logged on it. */
const resting = computed(() => {
  const day = dayNumber(today.value);
  return derived.value.recovery.has(day) && !training.value.byDay.has(day);
});

export type Presence = Appearance & { share: number; stance: string; mood: "awake" | "resting" | "dormant" | "frozen" };

export const presence = computed<Presence>(() => {
  const { worn: appearance, stance } = worn.value;
  const now = mood.value ?? (resting.value ? "resting" : "awake");
  return { ...appearance, share: climb.value.share, mood: now, stance: now === "dormant" ? "waiting" : resting.value ? "seated" : stance };
});

/** Where the avatar is wanted. */
export const shownIn = (place: "main" | "page"): boolean => {
  const { show } = settings.value.avatar;
  return show === "everywhere" || (show === "main" && place === "main");
};
