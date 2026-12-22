import { describe, expect, it } from "vitest";
import { settle } from "@/domain/derive.ts";
import { compare } from "@/domain/outcome.ts";
import { addDays } from "@/domain/time.ts";
import type { Day, Settings, Sources } from "@/domain/types.ts";
import { rehearsal, sentences, toShow } from "@/rewards/show.ts";
import { at, challenge, entry, milestone, on, player, withRule, workout } from "./build.ts";

/** What the player would see when the records go from one state to the other. */
function shown(before: Sources, after: Sources, today: Day) {
  const settled = settle(after, at(today)).sources;
  return toShow(compare(on(before, today), on(settled, today)), on(settled, today));
}
const adding = (sources: Sources, ...days: Day[]): Sources => ({ ...sources, workouts: [...sources.workouts, ...days.map((day) => workout(day))] });
const setting = (sources: Sources, change: Partial<Settings>): Sources => ({ ...sources, settings: { ...sources.settings, ...change } });
const announcing = (sources: Sources, announce: Settings["achievements"]["announce"]) => setting(sources, { achievements: { ...sources.settings.achievements, on: true, announce } });
const run = (from: Day, count: number) => Array.from({ length: count }, (_, i) => addDays(from, i));

describe("what a change shows", () => {
  const start = player("2026-12-01");

  it("is the XP and how far the bar moved", () => {
    const show = shown(start, adding(start, "2026-12-01"), "2026-12-01")!;
    expect(show).toMatchObject({ climb: null, level: 1, spoils: [], notes: [], gain: { amount: 100, held: false, parts: [{ text: "Workout", amount: 100 }], share: { from: 0, to: 0.5 } } });
  });
  it("is nothing when nothing was earned", () => {
    const one = adding(start, "2026-12-01");
    expect(shown(one, adding(one, "2026-12-01"), "2026-12-01")).toBeNull();
    expect(shown(one, { ...one, workouts: [{ ...one.workouts[0]!, notes: "Felt good" }] }, "2026-12-01")).toBeNull();
    expect(shown(one, start, "2026-12-01")).toBeNull();
  });
  it("is a climb when it reaches a level, with both levels and the new rank", () => {
    const one = adding(start, "2026-12-01");
    const two = adding(one, "2026-12-02");
    expect(shown(one, two, "2026-12-02")).toMatchObject({ climb: { from: 1, to: 2, rank: null }, gain: { amount: 100, share: { from: 0, to: 0 } } });
    const four = adding(two, "2026-12-03", "2026-12-04");
    expect(shown(four, adding(four, "2026-12-05"), "2026-12-05")).toMatchObject({ climb: { from: 2, to: 3, rank: { name: "Initiate" } } });
  });
  it("names the record", () => {
    const one = { ...start, exercises: [{ id: "bench", name: "Bench press", createdAt: at("2026-12-01") }], workouts: [workout("2026-12-01", [entry("bench", [[60, 8]])])] };
    const show = shown(one, { ...one, workouts: [...one.workouts, workout("2026-12-02", [entry("bench", [[62.5, 8]])])] }, "2026-12-02")!;
    expect(show.gain!.parts).toEqual([
      { text: "Workout", amount: 100 },
      { text: "Record on Bench press, 62.5 kg x 8", amount: 40 },
    ]);
  });
  it("adds a word at every fifth training day of a streak, and only when it is reached", () => {
    const four = adding(start, ...run("2026-12-01", 4));
    const five = adding(four, "2026-12-05");
    expect(shown(four, five, "2026-12-05")!.notes).toEqual(["A streak of 5 training days"]);
    expect(shown(five, adding(five, "2026-12-06"), "2026-12-06")!.notes).toEqual([]);
  });
  it("never celebrates a level that only came from changing the rules", () => {
    const five = adding(start, ...run("2026-12-01", 5));
    const easier = setting(five, { levels: { first: 50, step: 0 } });
    expect(on(easier, "2026-12-05").progress.level).toBeGreaterThan(on(five, "2026-12-05").progress.level);
    expect(shown(five, easier, "2026-12-05")).toBeNull();
  });
  it("still shows a finished goal when XP is switched off", () => {
    const quiet = setting({ ...start, milestones: [milestone({ id: "one", name: "First", measure: { metric: "workouts", target: 1 } })] }, { xp: { ...start.settings.xp, on: false } });
    const show = shown(quiet, adding(quiet, "2026-12-01"), "2026-12-01")!;
    expect(show).toMatchObject({ climb: null, gain: null, spoils: [{ kind: "milestone", name: "First", xp: 0 }] });
  });
});

describe("penalties and what comes after", () => {
  const start = player("2026-12-01");

  it("explain where the XP came from when a forgotten workout takes one back", () => {
    const gone = adding(start, "2026-12-01");
    const show = shown(gone, adding(gone, "2026-12-03"), "2026-12-06")!;
    expect(show.gain!.parts).toEqual([
      { text: "Workout", amount: 100 },
      { text: "Penalty taken back", amount: 50 },
    ]);
    expect(show.gain!.amount).toBe(150);
  });
  it("welcome the player back", () => {
    const gone = adding(start, "2026-12-01");
    expect(shown(gone, adding(gone, "2026-12-07"), "2026-12-07")!.notes).toEqual(["You are back, and the penalty is over"]);
  });
  it("say when XP is held, and when all of it arrives", () => {
    const frozen = adding(withRule(start, { freeze: { on: true, days: 2 }, xp: { on: false, amount: 0, perExtraDay: 0 } }), "2026-12-01");
    const back = adding(frozen, "2026-12-07");
    const first = shown(frozen, back, "2026-12-07")!;
    expect(first).toMatchObject({ climb: null, gain: { amount: 100, held: true } });
    expect(first.notes).toEqual(["You are back, and the penalty is over", "This XP is held until you train on 1 more day"]);
    const second = shown(back, adding(back, "2026-12-08"), "2026-12-08")!;
    expect(second.gain).toMatchObject({ amount: 100, held: false });
    expect(second.climb).toEqual({ from: 1, to: 2, rank: null });
    expect(second.notes).toEqual(["The freeze is over, and the 100 XP it held is yours too"]);
  });
});

describe("achievements and goals", () => {
  const start = player("2026-12-01");

  it("come as a card, as one line or not at all, whichever the player chose", () => {
    const show = (announce: Settings["achievements"]["announce"]) => {
      const sources = announcing(start, announce);
      return shown(sources, adding(sources, "2026-12-01"), "2026-12-01")!;
    };
    expect(show("card")).toMatchObject({ spoils: [{ kind: "achievement", name: "First Light", xp: 25 }], notices: [] });
    expect(show("notice")).toMatchObject({ spoils: [], notices: [{ name: "First Light" }] });
    expect(show("none")).toMatchObject({ spoils: [], notices: [], gain: { amount: 125 } });
    // Without the relic on the screen, the XP line says which one it was.
    const parts = (announce: Settings["achievements"]["announce"]) => show(announce).gain!.parts.map((part) => part.text);
    expect(parts("card")).toEqual(["Workout", "Achievement"]);
    expect(parts("notice")).toEqual(["Workout", "Achievement, First Light"]);
    expect(parts("none")).toEqual(["Workout", "Achievement, First Light"]);
  });
  it("count when the player unlocks or completes them by hand", () => {
    const own = { id: "own", group: "own" as const, name: "Mine", description: "", rarity: "rare" as const, glyph: "star", measure: null, title: "The Patient", createdAt: at("2026-12-01"), updatedAt: at("2026-12-01") };
    const before = announcing({ ...start, achievements: [own], challenges: [challenge({ id: "trial", completion: "player" })] }, "card");
    const unlocked = { ...before, unlocks: [{ id: "own", at: at("2026-12-01"), day: "2026-12-01", by: "player" as const }] };
    expect(shown(before, unlocked, "2026-12-01")!.spoils).toMatchObject([{ kind: "achievement", name: "Mine", title: "The Patient", xp: 100 }]);
    const done = { ...before, challenges: [{ ...before.challenges[0]!, completedAt: at("2026-12-01") }] };
    const spoils = shown(before, done, "2026-12-01")!.spoils;
    expect(spoils[0]).toMatchObject({ kind: "challenge", name: "Trial", xp: 200 });
    // Finishing it again after it was finished shows nothing new.
    const settled = settle(done, at("2026-12-01")).sources;
    expect(shown(settled, settled, "2026-12-01")).toBeNull();
  });
});

it("can rehearse the next level without touching anything", () => {
  const sources = adding(player("2026-12-01"), "2026-12-01", "2026-12-02");
  const derived = on(sources, "2026-12-02");
  expect(rehearsal(derived)).toMatchObject({ rehearsal: true, climb: { from: 2, to: 3, rank: { name: "Initiate" } } });
  expect(derived.progress.total).toBe(200);
});

it("makes a sentence of each note", () => {
  expect(sentences([])).toBe("");
  expect(sentences(["You are back, and the penalty is over", "A streak of 5 training days"])).toBe("You are back, and the penalty is over. A streak of 5 training days.");
});
