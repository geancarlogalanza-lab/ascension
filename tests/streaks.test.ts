import { describe, expect, it } from "vitest";
import type { Sources, StreakRule } from "@/domain/types.ts";
import { at, on, player, workout } from "./build.ts";

const withStreak = (sources: Sources, rule: Partial<StreakRule>): Sources => ({
  ...sources,
  settings: { ...sources.settings, streak: { ...sources.settings.streak, ...rule } },
});
const trained = (...days: string[]) => player("2026-11-01", { workouts: days.map((day) => workout(day)) });
const rest = (sources: Sources, ...days: string[]): Sources => ({ ...sources, recovery: days.map((day) => ({ day, note: "", createdAt: at(day) })) });

describe("a chain of training days", () => {
  it("grows with every training day, with days off in between", () => {
    const sources = trained("2026-12-01", "2026-12-03", "2026-12-07", "2026-12-08");
    expect(on(sources, "2026-12-08").streaks.current).toMatchObject({ length: 4, from: "2026-12-01", to: "2026-12-08" });
  });
  it("counts a day once, however many workouts it has", () => {
    const sources = trained("2026-12-01", "2026-12-01", "2026-12-02");
    expect(on(sources, "2026-12-02").streaks.current?.length).toBe(2);
  });
  it("survives exactly the allowed days off", () => {
    const sources = withStreak(trained("2026-12-01"), { gap: 2 });
    // Two full days off, the 2nd and the 3rd. The 4th is the last chance.
    expect(on(sources, "2026-12-04").streaks).toMatchObject({ current: { length: 1 }, safeUntil: "2026-12-04" });
    expect(on(sources, "2026-12-05").streaks).toMatchObject({ current: null, longest: { length: 1, endedBy: "gap" }, safeUntil: null });
    const kept = withStreak(trained("2026-12-01", "2026-12-04"), { gap: 2 });
    expect(on(kept, "2026-12-04").streaks.current?.length).toBe(2);
  });
  it("is not touched by recovery days", () => {
    const base = withStreak(trained("2026-12-01", "2026-12-08"), { gap: 2 });
    expect(on(base, "2026-12-08").streaks.current?.length).toBe(1);
    const rested = rest(base, "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06");
    expect(on(rested, "2026-12-08").streaks.current?.length).toBe(2);
    const counted = withStreak(rested, { recoveryCounts: true });
    expect(on(counted, "2026-12-08").streaks.current?.length).toBe(6);
  });
  it("keeps its history", () => {
    const sources = withStreak(trained("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-20", "2026-12-01", "2026-12-02"), { gap: 3 });
    const { all, longest, current } = on(sources, "2026-12-02").streaks;
    expect(all.map((streak) => streak.length)).toEqual([3, 1, 2]);
    expect(longest).toMatchObject({ from: "2026-11-01", to: "2026-11-03" });
    expect(current?.length).toBe(2);
  });
  it("notices when the longest one is beaten", () => {
    const sources = withStreak(trained("2026-11-01", "2026-11-02", "2026-11-03", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"), { gap: 1 });
    expect(on(sources, "2026-12-03").streaks.bestsBeaten).toBe(0);
    expect(on(sources, "2026-12-04").streaks.bestsBeaten).toBe(1);
  });
});

describe("weeks in a row", () => {
  // Weeks from Monday: 30 Nov, 7 Dec, 14 Dec, 21 Dec.
  const weekly = (sources: Sources, perWeek = 2) => withStreak(sources, { mode: "weeks", perWeek });
  it("counts weeks that reach the target, on any days", () => {
    const sources = weekly(trained("2026-11-30", "2026-12-06", "2026-12-07", "2026-12-09", "2026-12-15", "2026-12-20"));
    expect(on(sources, "2026-12-20").streaks.current?.length).toBe(3);
  });
  it("does not break while this week can still reach it", () => {
    const sources = weekly(trained("2026-11-30", "2026-12-06", "2026-12-07", "2026-12-09"));
    expect(on(sources, "2026-12-20").streaks).toMatchObject({ current: { length: 2 }, safeUntil: "2026-12-20" });
    expect(on(sources, "2026-12-21").streaks.current).toBeNull();
  });
  it("skips a week with a recovery day instead of breaking", () => {
    const base = weekly(trained("2026-11-30", "2026-12-01", "2026-12-14", "2026-12-15"));
    expect(on(base, "2026-12-15").streaks.current?.length).toBe(1);
    expect(on(rest(base, "2026-12-09"), "2026-12-15").streaks.current?.length).toBe(2);
  });
});

it("reports nothing while it is switched off", () => {
  expect(on(withStreak(trained("2026-12-01"), { on: false }), "2026-12-01").streaks.current).toBeNull();
});
