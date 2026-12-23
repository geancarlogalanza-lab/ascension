import { HOME_ZONE } from "./time.ts";
import type { Day, InactivityRule, Instant, Profile, Rank, Settings, Sources, XpValues } from "./types";

export const DEFAULT_XP: XpValues = {
  workout: 100,
  record: 40,
  rarity: { common: 25, uncommon: 50, rare: 100, epic: 200, legendary: 400 },
  perDay: 1,
};

/** Level 2 costs 200 XP and every level after that costs 100 more. Two workouts, then three, then four. */
export const DEFAULT_CURVE = { first: 200, step: 100 };

export const DEFAULT_RANKS: Rank[] = [
  { id: "r1", name: "Novice", level: 1 },
  { id: "r2", name: "Initiate", level: 3 },
  { id: "r3", name: "Disciple", level: 7 },
  { id: "r4", name: "Veteran", level: 13 },
  { id: "r5", name: "Elite", level: 21 },
  { id: "r6", name: "Ascendant", level: 33 },
  { id: "r7", name: "Legend", level: 50 },
];

export const defaultInactivity = (from: Day, at: Instant): InactivityRule => ({
  from,
  at,
  on: true,
  threshold: 3,
  xp: { on: true, amount: 50, perExtraDay: 0 },
  freeze: { on: false, days: 2 },
  streak: { on: false },
  dormant: { on: true },
  recovery: "pause",
});

export const defaultSettings = (today: Day, now: Instant): Settings => ({
  timeZone: HOME_ZONE,
  unit: "kg",
  weekStart: 1,
  xp: { on: true, rules: [{ ...structuredClone(DEFAULT_XP), from: "" }], milestone: 150, challenge: 200 },
  levels: { ...DEFAULT_CURVE },
  ranks: structuredClone(DEFAULT_RANKS),
  inactivity: [defaultInactivity(today, now)],
  streak: { on: true, mode: "days", gap: 4, perWeek: 2, recoveryCounts: false },
  achievements: { on: true, announce: "card", hideLocked: false },
  milestones: { on: true },
  challenges: { on: true },
  look: { light: "gold", stone: "basalt", motion: "auto" },
  avatar: { show: "everywhere", effects: "auto" },
  sound: { on: false, volume: 0.6 },
});

export const defaultProfile = (now: Instant): Profile => ({ name: "", motto: "", crest: "spire", titleId: null, avatar: { stage: null, stance: "form", color: "violet", emote: null }, createdAt: now });

export const emptySources = (today: Day, now: Instant): Sources => ({
  workouts: [],
  exercises: [],
  recovery: [],
  achievements: [],
  unlocks: [],
  milestones: [],
  challenges: [],
  profile: defaultProfile(now),
  settings: defaultSettings(today, now),
});
