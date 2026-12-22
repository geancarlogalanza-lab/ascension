import { describe, expect, it } from "vitest";
import { buildFeed, describeItem } from "@/domain/feed.ts";
import type { InactivityRule, Sources } from "@/domain/types.ts";
import { at, on, player, withRule, workout } from "./build.ts";

/* 2026-12-07 is a Monday. */
const MON = "2026-12-07";
const TUE = "2026-12-08";
const WED = "2026-12-09";
const THU = "2026-12-10";
const FRI = "2026-12-11";
const SAT = "2026-12-12";

const trained = (...days: string[]) => player("2026-12-01", { workouts: days.map((day) => workout(day)) });
const rest = (sources: Sources, ...days: string[]): Sources => ({
  ...sources,
  recovery: [...sources.recovery, ...days.map((day) => ({ day, note: "", createdAt: at(day) }))],
});
const now = (sources: Sources, today: string) => on(sources, today).inactivity.now;
const lapses = (sources: Sources, today: string) => on(sources, today).inactivity.lapses;

describe("counting inactive days", () => {
  it("follows the default steps: nothing, nothing, a warning, then the penalty", () => {
    const sources = trained(MON);
    expect(now(sources, MON)).toMatchObject({ state: "trained", counted: [], dueOn: FRI });
    expect(now(sources, TUE)).toMatchObject({ state: "clear", counted: [], dueOn: FRI });
    expect(now(sources, WED)).toMatchObject({ state: "clear", counted: [TUE], dueOn: FRI });
    expect(now(sources, THU)).toMatchObject({ state: "warning", counted: [TUE, WED], dueOn: FRI });
    expect(now(sources, FRI)).toMatchObject({ state: "lapsed", counted: [TUE, WED, THU], dueOn: null });
  });
  it("says exactly which days caused a penalty", () => {
    expect(lapses(trained(MON), FRI)).toMatchObject([{ lastActive: MON, days: [TUE, WED, THU], startsOn: FRI, endedOn: null }]);
  });
  it("never counts today, however late it is", () => {
    expect(lapses(trained(MON), THU)).toEqual([]);
  });
  it("waits for the first workout before it judges anything", () => {
    expect(now(player("2026-12-01"), "2027-03-01").state).toBe("waiting");
  });
  it("triggers once in a long gap and lists the further days", () => {
    const [lapse, ...others] = lapses(trained(MON), "2026-12-20");
    expect(others).toEqual([]);
    expect(lapse!.extra).toHaveLength(9);
  });
  it("triggers again after a new workout and a new gap", () => {
    expect(lapses(trained(MON, "2026-12-14"), "2026-12-19").map((lapse) => lapse.startsOn)).toEqual([FRI, "2026-12-18"]);
  });
  it("ends with the next workout", () => {
    const sources = trained(MON, SAT);
    expect(lapses(sources, SAT)[0]!.endedOn).toBe(SAT);
    expect(now(sources, SAT)).toMatchObject({ state: "trained", lapse: null });
  });
  it("does not judge days before the player started", () => {
    const sources = player("2026-12-10", { workouts: [workout("2026-10-01"), workout("2026-11-20"), workout("2026-12-10")] });
    expect(lapses(sources, "2026-12-11")).toEqual([]);
  });
});

describe("recovery days", () => {
  it("do not count and do not trigger anything", () => {
    const sources = rest(trained(MON), TUE, WED, THU, FRI);
    expect(lapses(sources, SAT)).toEqual([]);
    expect(now(sources, FRI)).toMatchObject({ state: "recovery", counted: [] });
  });
  it("pause the count by default", () => {
    expect(lapses(rest(trained(MON), WED), SAT)).toMatchObject([{ days: [TUE, THU, FRI], startsOn: SAT }]);
  });
  it("restart the count when the player prefers that", () => {
    const sources = withRule(rest(trained(MON), WED), { recovery: "restart" });
    expect(lapses(sources, SAT)).toEqual([]);
    expect(now(sources, SAT).counted).toEqual([THU, FRI]);
  });
  it("take a penalty back when a past day is marked", () => {
    const sources = trained(MON);
    expect(on(sources, FRI).inactivity.lapses).toHaveLength(1);
    expect(on(rest(sources, WED), FRI).inactivity.lapses).toHaveLength(0);
  });
  it("can be marked ahead, for example for a trip", () => {
    expect(now(rest(trained(MON), WED, THU, FRI), TUE).dueOn).toBe("2026-12-14");
  });
});

describe("editing the past", () => {
  it("takes a penalty back when a forgotten workout is added", () => {
    const sources = trained(MON);
    const fixed = { ...sources, workouts: [...sources.workouts, workout(WED, [], { createdAt: at(FRI) })] };
    expect(lapses(fixed, FRI)).toEqual([]);
    expect(on(fixed, FRI).progress.total).toBe(200);
  });
  it("moves the penalty when the workout only splits the gap", () => {
    const sources = trained(MON);
    const fixed = { ...sources, workouts: [...sources.workouts, workout(WED, [], { createdAt: at("2026-12-14") })] };
    expect(lapses(fixed, "2026-12-14")).toMatchObject([{ lastActive: WED, days: [THU, FRI, SAT], startsOn: "2026-12-13" }]);
  });
});

describe("changing the rule", () => {
  const change = (sources: Sources, from: string, rule: Partial<InactivityRule>): Sources => ({
    ...sources,
    settings: { ...sources.settings, inactivity: [...sources.settings.inactivity, { ...sources.settings.inactivity.at(-1)!, ...rule, from, at: at(from) }] },
  });
  it("never judges earlier days by the new rule", () => {
    const sources = change(trained(MON), THU, { threshold: 2 });
    expect(lapses(sources, FRI)).toEqual([]);
    expect(lapses(sources, SAT)).toMatchObject([{ days: [THU, FRI], startsOn: SAT }]);
  });
  it("keeps earlier penalties as they were", () => {
    const sources = change(trained(MON), SAT, { threshold: 10 });
    expect(lapses(sources, SAT)).toMatchObject([{ startsOn: FRI, rule: { threshold: 3 } }]);
  });
  it("stops judging while it is off, and starts fresh when it is back on", () => {
    let sources = change(trained(MON), TUE, { on: false });
    expect(now(sources, "2026-12-20").state).toBe("off");
    sources = change(sources, "2026-12-20", { on: true });
    expect(lapses(sources, "2026-12-22")).toEqual([]);
    expect(lapses(sources, "2026-12-23")).toMatchObject([{ days: ["2026-12-20", "2026-12-21", "2026-12-22"] }]);
  });
});

describe("what a penalty does", () => {
  it("takes the configured XP", () => {
    const sources = trained("2026-12-03", "2026-12-05", MON);
    expect(on(sources, THU).progress.total).toBe(300);
    expect(on(sources, FRI).progress).toMatchObject({ total: 250, bySource: { penalty: -50 } });
  });
  it("never takes the level", () => {
    const sources = withRule(trained("2026-12-05", MON), { xp: { on: true, amount: 500, perExtraDay: 0 } });
    expect(on(sources, THU).progress).toMatchObject({ level: 2, total: 200 });
    expect(on(sources, FRI).progress).toMatchObject({ level: 2, total: 200, into: 0 });
  });
  it("can add a little for every further day, down to the start of the level", () => {
    const sources = withRule(trained("2026-12-03", "2026-12-05", MON), { xp: { on: true, amount: 20, perExtraDay: 10 } });
    expect(on(sources, FRI).progress.total).toBe(280);
    expect(on(sources, "2026-12-13").progress.total).toBe(260);
    expect(on(sources, "2027-02-01").progress).toMatchObject({ total: 200, level: 2 });
  });
  it("takes nothing when XP deduction is off", () => {
    const sources = withRule(trained(MON), { xp: { on: false, amount: 50, perExtraDay: 5 } });
    expect(on(sources, "2026-12-20").progress.total).toBe(100);
  });
  it("resets the streak only when that is switched on", () => {
    const base = trained("2026-12-03", "2026-12-05", MON);
    expect(on(base, FRI).streaks.current?.length).toBe(3);
    const strict = withRule(base, { streak: { on: true } });
    expect(on(strict, THU).streaks.current?.length).toBe(3);
    expect(on(strict, FRI).streaks).toMatchObject({ current: null, longest: { length: 3, endedBy: "penalty" } });
  });
  it("leaves workouts and achievements alone", () => {
    const sources = { ...trained(MON), unlocks: [{ id: "a:first-light", at: at(MON), day: MON, by: "app" as const }] };
    const later = on(sources, "2027-01-20");
    expect(later.sources.unlocks).toHaveLength(1);
    expect(later.training.workouts).toHaveLength(1);
  });
  it("explains itself in the history", () => {
    const derived = on(trained("2026-12-05", MON), "2026-12-12");
    const item = buildFeed(derived).find((one) => one.kind === "penalty")!;
    expect(item).toMatchObject({ at: at(FRI, 0), xp: 0 });
    expect(describeItem(item, derived).detail).toBe("4 days without a workout, Dec 8 to 11");
  });
});

describe("a progression freeze", () => {
  const frozen = (days: number, ...training: string[]) => withRule(trained(...training), { xp: { on: false, amount: 0, perExtraDay: 0 }, freeze: { on: true, days } });
  it("holds XP and releases all of it after the set number of training days", () => {
    expect(on(frozen(2, MON), FRI).progress).toMatchObject({ total: 100, held: 0, frozen: 2 });
    expect(on(frozen(2, MON, SAT), SAT).progress).toMatchObject({ total: 100, held: 100, frozen: 1 });
    expect(on(frozen(2, MON, SAT, "2026-12-13"), "2026-12-13").progress).toMatchObject({ total: 300, held: 0, frozen: 0, level: 2 });
  });
  it("counts days, so two workouts on one day do not lift it early", () => {
    const sources = frozen(2, MON, SAT);
    sources.workouts.push(workout(SAT, [], { createdAt: at(SAT, 18) }));
    expect(on(sources, SAT).progress.frozen).toBe(1);
  });
  it("lifts at once when the player switches it off", () => {
    const sources = frozen(3, MON, SAT);
    const last = sources.settings.inactivity[0]!;
    sources.settings.inactivity.push({ ...last, freeze: { on: false, days: 3 }, from: SAT, at: at(SAT, 20) });
    expect(on(sources, SAT).progress).toMatchObject({ total: 200, held: 0, frozen: 0 });
  });
});
