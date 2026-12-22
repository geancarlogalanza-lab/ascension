import { describe, expect, it } from "vitest";
import { BUILT_IN } from "@/domain/achievements.ts";
import { settle } from "@/domain/derive.ts";
import { challengeState } from "@/domain/measure.ts";
import { addDays } from "@/domain/time.ts";
import type { Sources } from "@/domain/types.ts";
import { describeMeasure } from "@/domain/words.ts";
import { at, challenge, entry, milestone, on, player, workout } from "./build.ts";

const collecting = (sources: Sources): Sources => ({ ...sources, settings: { ...sources.settings, achievements: { ...sources.settings.achievements, on: true } } });
const days = (from: string, count: number, step = 1) => Array.from({ length: count }, (_, i) => workout(addDays(from, i * step)));
const names = (ids: { id: string }[]) => ids.map(({ id }) => BUILT_IN.find((one) => one.id === id)?.name ?? id);

describe("achievements", () => {
  it("unlock once and only once", () => {
    const first = settle(collecting(player("2026-12-01", { workouts: [workout("2026-12-01")] })), at("2026-12-01"));
    expect(names(first.unlocks)).toEqual(["First Light"]);
    const again = settle(first.sources, at("2026-12-02"));
    expect(again.unlocks).toEqual([]);
    expect(again.sources).toBe(first.sources);
    expect(on(first.sources, "2026-12-01").progress.total).toBe(125);
  });
  it("stay unlocked when the workout behind them is deleted", () => {
    const { sources } = settle(collecting(player("2026-12-01", { workouts: [workout("2026-12-01")] })), at("2026-12-01"));
    const after = settle({ ...sources, workouts: [] }, at("2026-12-01"));
    expect(after.sources.unlocks).toHaveLength(1);
    expect(on(after.sources, "2026-12-01").progress.total).toBe(25);
  });
  it("follow the numbers in their descriptions", () => {
    const unlockedWith = (count: number) => names(settle(collecting(player("2026-01-01", { workouts: days("2026-01-01", count) })), at("2026-12-01")).unlocks);
    expect(unlockedWith(9)).not.toContain("Finding a Rhythm");
    expect(unlockedWith(10)).toContain("Finding a Rhythm");
    expect(unlockedWith(15)).toContain("Unbroken");
    expect(unlockedWith(100)).toEqual(expect.arrayContaining(["Set in Iron", "Half a Hundred", "Centurion", "Steady Flame", "Eternal Flame"]));
    expect(unlockedWith(100)).not.toContain("The Long Climb");
  });
  it("welcome the player back after a penalty", () => {
    const sources = collecting(player("2026-12-01", { workouts: [workout("2026-12-01"), workout("2026-12-08")] }));
    expect(names(settle(sources, at("2026-12-08")).unlocks)).toContain("Rekindled");
  });
  it("wait while the collection is switched off", () => {
    expect(settle(player("2026-12-01", { workouts: [workout("2026-12-01")] }), at("2026-12-01")).unlocks).toEqual([]);
  });
  it("can be the player's own, with a condition or without one", () => {
    const own = (measure: { metric: "weight"; target: number; exerciseId: string } | null) => ({
      id: "own", group: "own" as const, name: "Two plates", description: "", rarity: "rare" as const, glyph: "plate", measure, title: "", createdAt: at("2026-12-01"), updatedAt: at("2026-12-01"),
    });
    const workouts = [workout("2026-12-01", [entry("bench", [[100, 1]])])];
    const auto = settle(collecting(player("2026-12-01", { workouts, achievements: [own({ metric: "weight", target: 100, exerciseId: "bench" })] })), at("2026-12-01"));
    expect(auto.unlocks.map((unlock) => unlock.id)).toContain("own");
    const manual = settle(collecting(player("2026-12-01", { workouts, achievements: [own(null)] })), at("2026-12-01"));
    expect(manual.unlocks.map((unlock) => unlock.id)).not.toContain("own");
  });
  it("all have a readable requirement", () => {
    const { settings } = player("2026-12-01");
    for (const achievement of BUILT_IN) expect(describeMeasure(achievement.measure!, [], settings)).toMatch(/^[A-Z].{5,}/);
    expect(new Set(BUILT_IN.map((one) => one.id)).size).toBe(BUILT_IN.length);
  });
});

describe("milestones", () => {
  it("complete by themselves and pay once", () => {
    const sources = player("2026-12-01", { workouts: days("2026-12-01", 3), milestones: [milestone({})] });
    const { sources: after, milestones } = settle(sources, at("2026-12-03"));
    expect(milestones).toHaveLength(1);
    expect(on(after, "2026-12-03").progress.total).toBe(450);
    expect(settle(after, at("2026-12-04")).milestones).toEqual([]);
  });
  it("can count from a chosen day", () => {
    const sources = player("2026-12-01", { workouts: days("2026-12-01", 5), milestones: [milestone({ from: "2026-12-04" })] });
    expect(on(sources, "2026-12-05").goal(sources.milestones[0]!)).toMatchObject({ amount: 2, target: 3, reached: false });
  });
  it("follow a weight, in the unit it was set in", () => {
    const goal = milestone({ measure: { metric: "weight", target: 225, unit: "lb", exerciseId: "bench" } });
    const sources = player("2026-12-01", { workouts: [workout("2026-12-01", [entry("bench", [[100, 3]])])], milestones: [goal] });
    expect(on(sources, "2026-12-01").goal(goal).amount).toBeCloseTo(220.46, 1);
    const heavier = { ...sources, workouts: [workout("2026-12-02", [entry("bench", [[225, 1]], "lb")])] };
    expect(on(heavier, "2026-12-02").goal(goal).reached).toBe(true);
  });
  it("can be updated by hand", () => {
    const goal = milestone({ measure: { metric: "manual", target: 30, label: "km" }, progress: 12 });
    expect(settle(player("2026-12-01", { milestones: [goal] }), at("2026-12-01")).milestones).toEqual([]);
    expect(settle(player("2026-12-01", { milestones: [{ ...goal, progress: 30 }] }), at("2026-12-01")).milestones).toHaveLength(1);
  });
  it("can lead to an achievement in the same step", () => {
    const sources = collecting(player("2026-12-01", { workouts: days("2026-12-01", 3), milestones: [milestone({})] }));
    expect(names(settle(sources, at("2026-12-03")).unlocks)).toEqual(["First Light", "Waypoint"]);
  });
});

describe("challenges", () => {
  it("only count what happens between their dates", () => {
    const goal = challenge({ startsOn: "2026-12-03", deadline: "2026-12-05" });
    const sources = player("2026-12-01", { workouts: days("2026-12-01", 10), challenges: [goal] });
    expect(on(sources, "2026-12-10").goal(goal).amount).toBe(3);
    const streak = challenge({ startsOn: "2026-12-03", measure: { metric: "streak", target: 3 } });
    expect(on(sources, "2026-12-04").goal(streak).amount).toBe(2);
    expect(on(sources, "2026-12-10").goal(streak).amount).toBe(8);
  });
  it("wait for the player when asked to", () => {
    const goal = challenge({ completion: "player" });
    const sources = player("2026-12-01", { workouts: days("2026-12-01", 5), challenges: [goal] });
    expect(settle(sources, at("2026-12-05")).challenges).toEqual([]);
  });
  it("can end without any penalty, and still complete from a late entry", () => {
    const goal = challenge({ deadline: "2026-12-05" });
    const sources = player("2026-12-01", { workouts: days("2026-12-01", 2), challenges: [goal] });
    expect(challengeState(goal, "2026-12-06")).toBe("missed");
    expect(on(sources, "2026-12-06").progress.bySource.penalty).toBe(0);
    const late = { ...sources, workouts: [...sources.workouts, workout("2026-12-05", [], { createdAt: at("2026-12-06") })] };
    expect(settle(late, at("2026-12-06")).challenges).toHaveLength(1);
  });
  it("do not start before their date", () => {
    const goal = challenge({ startsOn: "2026-12-10", measure: { metric: "manual", target: 1 }, progress: 1 });
    expect(settle(player("2026-12-01", { challenges: [goal] }), at("2026-12-05")).challenges).toEqual([]);
  });
});
