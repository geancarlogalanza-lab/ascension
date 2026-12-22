import { describe, expect, it } from "vitest";
import { DEFAULT_CURVE, DEFAULT_XP } from "@/domain/defaults.ts";
import type { Sources } from "@/domain/types.ts";
import { levelAt, rankAt, xpAtLevel, xpForNext } from "@/domain/xp.ts";
import { at, entry, milestone, on, player, workout } from "./build.ts";

describe("the level curve", () => {
  it("asks a little more each time", () => {
    expect([1, 2, 3, 4, 5].map((level) => xpForNext(level, DEFAULT_CURVE))).toEqual([200, 300, 400, 500, 600]);
    expect(xpAtLevel(10, DEFAULT_CURVE)).toBe(5400);
  });
  it("agrees with itself at every boundary, for any settings", () => {
    for (const curve of [DEFAULT_CURVE, { first: 100, step: 0 }, { first: 37, step: 13 }, { first: 1000, step: 1 }, { first: 10, step: 5000 }]) {
      for (let level = 1; level <= 150; level++) {
        const start = xpAtLevel(level, curve);
        expect(levelAt(start, curve)).toBe(level);
        expect(levelAt(start + xpForNext(level, curve) - 1, curve)).toBe(level);
      }
    }
  });
  it("finds the rank for a level", () => {
    const { ranks } = player("2026-12-01").settings;
    expect([1, 2, 3, 12, 13, 400].map((level) => rankAt(level, ranks).name)).toEqual(["Novice", "Novice", "Initiate", "Disciple", "Veteran", "Legend"]);
  });
});

describe("awards", () => {
  it("gives each workout its XP exactly once, however often it is worked out", () => {
    const sources = player("2026-12-01", { workouts: [workout("2026-12-01"), workout("2026-12-02")] });
    const first = on(sources, "2026-12-02").progress;
    const again = on({ ...sources, workouts: [...sources.workouts] }, "2026-12-02").progress;
    expect(first.total).toBe(200);
    expect(again).toEqual(first);
    const keys = first.entries.map((one) => one.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("gives XP for one workout a day, but records every workout", () => {
    const morning = workout("2026-12-01", [], { createdAt: at("2026-12-01", 7) });
    const evening = workout("2026-12-01", [], { createdAt: at("2026-12-01", 18) });
    const both = on(player("2026-12-01", { workouts: [evening, morning] }), "2026-12-01");
    expect(both.progress.total).toBe(100);
    expect(both.training.workouts).toHaveLength(2);
    expect(both.progress.entries[0]!.ref).toBe(morning.id);
    // Deleting the one that earned it hands the XP to the other.
    expect(on(player("2026-12-01", { workouts: [evening] }), "2026-12-01").progress.total).toBe(100);
  });
  it("does not pay more for heavier weights or for more records", () => {
    const sources = player("2026-12-01", {
      workouts: [
        workout("2026-12-01", [entry("bench", [[60, 8]]), entry("squat", [[80, 8]])]),
        workout("2026-12-02", [entry("bench", [[200, 8]]), entry("squat", [[300, 8]])]),
      ],
    });
    expect(on(sources, "2026-12-02").progress.bySource).toMatchObject({ workout: 200, record: 40 });
  });
  it("takes the XP back when a workout is deleted, and returns it when that is undone", () => {
    const [a, b] = [workout("2026-12-01"), workout("2026-12-02")];
    const total = (...workouts: (typeof a)[]) => on(player("2026-12-01", { workouts }), "2026-12-02").progress.total;
    expect([total(a, b), total(a), total(a, b)]).toEqual([200, 100, 200]);
  });
  it("keeps the same XP when a workout is edited or moved", () => {
    const one = workout("2026-12-01");
    const moved = { ...one, day: "2026-11-28", name: "Push", updatedAt: at("2026-12-05") };
    expect(on(player("2026-12-01", { workouts: [moved] }), "2026-12-02").progress.total).toBe(100);
  });
  it("corrects records after a typo is fixed", () => {
    const typo = workout("2026-12-01", [entry("bench", [[600, 8]])]);
    const later = workout("2026-12-03", [entry("bench", [[65, 8]])]);
    const first = workout("2026-11-28", [entry("bench", [[60, 8]])]);
    const before = on(player("2026-11-28", { workouts: [first, typo, later] }), "2026-12-03");
    expect(before.training.records.map((record) => record.day)).toEqual(["2026-12-01"]);
    const fixed = { ...typo, entries: [entry("bench", [[62.5, 8]])] };
    const after = on(player("2026-11-28", { workouts: [first, fixed, later] }), "2026-12-03");
    expect(after.training.records.map((record) => record.day)).toEqual(["2026-12-01", "2026-12-03"]);
    expect(after.progress.total - before.progress.total).toBe(40);
  });
});

describe("levelling up", () => {
  it("records each level once, with what caused it", () => {
    const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];
    const { level, levelUps, into, need } = on(player("2026-12-01", { workouts: days.map((day) => workout(day)) }), "2026-12-05").progress;
    expect({ level, into, need }).toEqual({ level: 3, into: 0, need: 400 });
    expect(levelUps.map((up) => [up.level, up.day])).toEqual([[2, "2026-12-02"], [3, "2026-12-05"]]);
  });
  it("can pass several levels at once", () => {
    const sources = player("2026-12-01", { milestones: [milestone({ xp: 1000, completedAt: at("2026-12-02") })] });
    expect(on(sources, "2026-12-02").progress.levelUps.map((up) => up.level)).toEqual([2, 3, 4]);
  });
});

describe("changing XP values", () => {
  const twoWorkouts = player("2026-12-01", { workouts: [workout("2026-12-01"), workout("2026-12-04")] });
  const withRules = (rules: Sources["settings"]["xp"]["rules"]): Sources => ({ ...twoWorkouts, settings: { ...twoWorkouts.settings, xp: { ...twoWorkouts.settings.xp, rules } } });
  it("can apply from now on and leave the past alone", () => {
    const sources = withRules([{ ...DEFAULT_XP, from: "" }, { ...DEFAULT_XP, workout: 10, from: at("2026-12-02") }]);
    expect(on(sources, "2026-12-04").progress.total).toBe(110);
  });
  it("can apply to everything, and be reversed exactly", () => {
    expect(on(withRules([{ ...DEFAULT_XP, workout: 10, from: "" }]), "2026-12-04").progress.total).toBe(20);
    expect(on(withRules([{ ...DEFAULT_XP, from: "" }]), "2026-12-04").progress.total).toBe(200);
  });
});
