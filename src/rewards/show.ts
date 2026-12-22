import type { Happening } from "@/avatar/cues.ts";
import type { Derived } from "@/domain/derive.ts";
import type { Outcome } from "@/domain/outcome.ts";
import type { Rank, Rarity, Settings } from "@/domain/types.ts";
import { count, describeGoal, describeMeasure, exerciseName, formatBest, integer, streakUnit } from "@/domain/words.ts";
import { valuesAt, xpAtLevel, xpForNext, type XpKind } from "@/domain/xp.ts";

/*
  Decides what a change deserves on screen. It is a plain function of the outcome, so what is shown
  always matches what was saved, and a change that earned nothing shows nothing.
*/

export type Spoil = {
  kind: "achievement" | "milestone" | "challenge";
  id: string;
  name: string;
  words: string;
  xp: number;
  rarity: Rarity;
  glyph: string;
  /** The title it grants, or empty. */
  title: string;
};

export type Gain = {
  /** Everything the change added, including XP that a freeze is holding. */
  amount: number;
  held: boolean;
  parts: { text: string; amount: number }[];
  /** The bar before and after. After a level-up it starts empty. */
  share: { from: number; to: number };
};

export type Show = {
  /** Set when the change reached a new level. */
  climb: { from: number; to: number; rank: Rank | null } | null;
  gain: Gain | null;
  level: number;
  ranks: Rank[];
  spoils: Spoil[];
  /** Unlocked achievements, for players who prefer one line over the whole screen. */
  notices: Spoil[];
  notes: string[];
  rehearsal: boolean;
};

const PARTS: Record<Exclude<XpKind, "penalty" | "thaw">, string> = {
  workout: "Workout",
  record: "Personal record",
  milestone: "Milestone",
  challenge: "Challenge",
  achievement: "Achievement",
};

/** Streaks get a word at 5, 10, 15 and so on, then every 25. */
const isMark = (length: number) => length >= 5 && (length <= 50 ? length % 5 === 0 : length % 25 === 0);

function streakNote({ streak }: Outcome, settings: Settings): string | null {
  if (!settings.streak.on || streak.to <= streak.from) return null;
  for (let length = streak.to; length > streak.from; length--) if (isMark(length)) return `A streak of ${length} ${streakUnit(settings, length)}`;
  return null;
}

function gainOf(outcome: Outcome, after: Derived, share: Gain["share"]): Gain | null {
  const { gains, net, released, records, penalties } = outcome;
  if (!released && (net <= 0 || !gains.length)) return null;
  const { exercises, settings } = after.sources;
  const parts = new Map<string, number>();
  const add = (text: string, amount: number) => parts.set(text, (parts.get(text) ?? 0) + amount);
  for (const { kind, amount } of gains) if (kind !== "penalty" && kind !== "thaw") add(PARTS[kind], amount);
  // A forgotten workout can take back a penalty, or change which later workout holds a record.
  const rest = net - gains.reduce((sum, gain) => sum + gain.amount, 0);
  if (rest > 0 && penalties.removed) add("Penalty taken back", rest);
  else if (rest) add("Other days changed", rest);
  const named = [...parts].map(([text, amount]) => {
    // Nothing else on the screen says which one it was, unless the relic itself is shown.
    if (text === PARTS.achievement && settings.achievements.announce !== "card" && outcome.achievements.length)
      return { text: outcome.achievements.length === 1 ? `Achievement, ${outcome.achievements[0]!.name}` : count(outcome.achievements.length, "achievement", "achievements"), amount };
    if (text !== PARTS.record || !records.gained.length) return { text, amount };
    const first = records.gained[0]!;
    const what = `${exerciseName(exercises, first.exerciseId)}, ${formatBest(first.best)}`;
    return { text: records.gained.length === 1 ? `Record on ${what}` : `${count(records.gained.length, "record", "records")}, one on ${what}`, amount };
  });
  return { amount: net || released, held: after.progress.frozen > 0, parts: named, share };
}

export function toShow(outcome: Outcome, after: Derived): Show | null {
  const { settings, exercises } = after.sources;
  const { level, into, need, frozen, held } = after.progress;
  const values = valuesAt(settings.xp.rules, "9999");

  const relics = settings.achievements.on
    ? outcome.achievements.map((one): Spoil => ({
        kind: "achievement",
        id: one.id,
        name: one.name,
        words: one.description || (one.measure ? `${describeMeasure(one.measure, exercises, settings)}.` : ""),
        xp: settings.xp.on ? values.rarity[one.rarity] : 0,
        rarity: one.rarity,
        glyph: one.glyph,
        title: one.title,
      }))
    : [];
  const goals = (["milestones", "challenges"] as const).flatMap((name) =>
    outcome[name].map((one): Spoil => ({
      kind: name === "milestones" ? "milestone" : "challenge",
      id: one.id,
      name: one.name,
      words: describeGoal(one, exercises, settings).replace(/([^.!?])$/, "$1."),
      xp: settings.xp.on ? one.xp : 0,
      rarity: "epic",
      glyph: "",
      title: "",
    })),
  );

  const { announce } = settings.achievements;
  const spoils = [...goals, ...(announce === "card" ? relics : [])];
  const notices = announce === "notice" ? relics : [];

  const { from, to } = outcome.level;
  const climbed = settings.xp.on && to > from && !outcome.rules && outcome.net + outcome.released > 0;
  const before = (outcome.total.from - xpAtLevel(from, settings.levels)) / xpForNext(from, settings.levels);
  const gain = settings.xp.on && !outcome.rules ? gainOf(outcome, after, { from: to > from ? 0 : Math.min(1, before), to: into / need }) : null;

  const notes: string[] = [];
  const streak = streakNote(outcome, settings);
  if (outcome.released) notes.push(outcome.held && outcome.net > 0 ? `The freeze is over, and the ${integer(outcome.held)} XP it held is yours too` : "The freeze is over");
  else if (outcome.returned) notes.push("You are back, and the penalty is over");
  if (gain?.held) notes.push(`This XP is held until you train on ${count(frozen, "more day", "more days")}${held > gain.amount ? `, ${integer(held)} so far` : ""}`);
  if (streak) notes.push(streak);

  if (!climbed && !gain && !spoils.length && !notices.length) return null;
  return { climb: climbed ? { from, to, rank: outcome.rank } : null, gain, level, ranks: settings.ranks, spoils, notices, notes, rehearsal: false };
}

/** What the avatar answers, once it can be seen. A new level alone is celebrated on its own screen. */
export function answerTo({ milestones, challenges, achievements, logged }: Outcome, after: Derived, show: Show | null): Happening | null {
  if (milestones.length) return "milestone";
  if (challenges.length) return "challenge";
  if (achievements.length && after.sources.settings.achievements.on) return "achievement";
  if (show?.climb) return null;
  return logged ? "workout" : show?.gain ? "xp" : null;
}

/** The next level-up, before it has been earned. */
export function rehearsal(derived: Derived): Show {
  const { level } = derived.progress;
  const { ranks, xp } = derived.sources.settings;
  const to = level + 1;
  const amount = valuesAt(xp.rules, "9999").workout;
  return {
    climb: { from: level, to, rank: ranks.find((rank) => rank.level === to) ?? null },
    gain: { amount, held: false, parts: [{ text: PARTS.workout, amount }], share: { from: 0, to: 0.2 } },
    level: to,
    ranks,
    spoils: [],
    notices: [],
    notes: [],
    rehearsal: true,
  };
}

/** Each note is a sentence of its own. */
export const sentences = (notes: string[]): string => notes.map((note) => `${note}.`).join(" ");
