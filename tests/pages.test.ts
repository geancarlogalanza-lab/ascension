import { describe, expect, it } from "vitest";
import { isFiltered, NO_FILTER, searchLog, type LogFilter } from "@/domain/search.ts";
import { exercisesIn, mainTrack, monthsIn, pointsOf, spanOf, summarize, ticksBetween, weeksIn } from "@/domain/stats.ts";
import { dayNumber } from "@/domain/time.ts";
import { titlesOf, wornTitle } from "@/domain/titles.ts";
import type { Day, Sources } from "@/domain/types.ts";
import { describeRule, describeVigil, lapseEffects, lapseRange, penaltyEffects, vigilDays } from "@/domain/vigil.ts";
import { at, entry, on, player, withRule, workout } from "./build.ts";

const recovery = (...days: Day[]) => days.map((day) => ({ day, note: "", createdAt: at(day) }));
const exercise = (id: string, name: string) => ({ id, name, createdAt: at("2026-12-01") });

describe("titles", () => {
  const base = player("2026-12-01", { workouts: [workout("2026-12-01"), workout("2026-12-02")] });
  const wearing = (titleId: string | null, sources: Sources = base) => wornTitle(on({ ...sources, profile: { ...sources.profile, titleId } }, "2026-12-02"));

  it("show every rank with its requirement, reached or not", () => {
    const titles = titlesOf(on(base, "2026-12-02"));
    expect(titles[0]).toMatchObject({ text: "Novice", unlocked: true, requirement: "Yours from the start." });
    expect(titles[1]).toMatchObject({ text: "Initiate", unlocked: false, requirement: "Reach level 3." });
  });
  it("follow the rank until one is chosen, and never show one that is still locked", () => {
    expect(wearing(null)).toBe("Novice");
    expect(wearing("rank:initiate")).toBe("Novice");
    expect(wearing("something that was deleted")).toBe("Novice");
  });
  it("can come from an unlocked achievement", () => {
    const own = { id: "own", group: "own" as const, name: "Mine", description: "", rarity: "rare" as const, glyph: "star", measure: null, title: "The Patient", createdAt: at("2026-12-01"), updatedAt: at("2026-12-01") };
    const sources = { ...base, achievements: [own], settings: { ...base.settings, achievements: { ...base.settings.achievements, on: true } } };
    expect(titlesOf(on(sources, "2026-12-02")).find((title) => title.text === "The Patient")).toMatchObject({ unlocked: false, requirement: "Unlock Mine. You unlock it yourself." });
    const unlocked = { ...sources, unlocks: [{ id: "own", at: at("2026-12-02"), day: "2026-12-02", by: "player" as const }] };
    expect(wearing("achievement:own", unlocked)).toBe("The Patient");
  });
  it("are empty when XP and achievements are both off", () => {
    const off = { ...base, settings: { ...base.settings, xp: { ...base.settings.xp, on: false } } };
    expect(titlesOf(on(off, "2026-12-02"))).toEqual([]);
    expect(wearing(null, off)).toBe("");
  });
});

describe("the inactivity panel", () => {
  const sources = player("2026-12-07", { workouts: [workout("2026-12-07")] });
  const say = (today: Day, change: Sources = sources) => {
    const { inactivity, sources: now } = on(change, today);
    const rule = now.settings.inactivity[0]!;
    return { ...describeVigil(inactivity.now, rule, now.settings, today), windows: vigilDays(inactivity.now, today).map((one) => one.state).join(" ") };
  };
  it("says where the player stands on every day", () => {
    expect(say("2026-12-07")).toEqual({ title: "You trained today", detail: "Without a workout or a recovery day, the penalty starts on Fri, Dec 11.", windows: "lit lit lit" });
    expect(say("2026-12-08")).toMatchObject({ title: "No inactive days", windows: "today lit lit" });
    expect(say("2026-12-09")).toMatchObject({ title: "1 day without a workout", windows: "out today lit" });
    expect(say("2026-12-10")).toEqual({
      title: "2 days without a workout",
      detail: "Without a workout or a recovery day, the penalty starts at midnight. You lose up to 50 XP and your spire goes dim.",
      windows: "out out today",
    });
    expect(say("2026-12-11")).toEqual({ title: "3 days without a workout", detail: "The penalty started today. Your next workout ends it.", windows: "out out out" });
    expect(say("2026-12-14")).toMatchObject({ title: "6 days without a workout", detail: "The penalty started on Fri, Dec 11. Your next workout ends it." });
  });
  it("treats a recovery day as one", () => {
    expect(say("2026-12-09", { ...sources, recovery: recovery("2026-12-09") })).toMatchObject({ title: "Today is a recovery day", detail: expect.stringMatching(/^It does not count as inactive\./) });
  });
  it("only promises effects that can happen", () => {
    const { settings } = sources;
    const everything = { ...settings.inactivity[0]!, xp: { on: true, amount: 50, perExtraDay: 10 }, freeze: { on: true, days: 2 }, streak: { on: true }, dormant: { on: true } };
    expect(penaltyEffects(everything, settings)).toEqual(["you lose up to 50 XP, then 10 more for each day after", "new XP is held until you train on 2 days", "your streak starts over", "your spire goes dim"]);
    const plain = { ...settings, xp: { ...settings.xp, on: false }, streak: { ...settings.streak, on: false } };
    expect(penaltyEffects(everything, plain)).toEqual(["your spire goes dim"]);
    expect(describeRule({ ...everything, threshold: 2 }, settings).map((line) => line.days)).toEqual(["Day 1", "Day 2"]);
    expect(describeRule({ ...everything, threshold: 5 }, settings).map((line) => line.days)).toEqual(["Days 1 to 3", "Day 4", "Day 5"]);
  });
  it("says what a penalty really did", () => {
    const three = { ...sources, workouts: [workout("2026-12-05"), workout("2026-12-06"), workout("2026-12-07")] };
    const derived = on(withRule(three, { streak: { on: true } }), "2026-12-12");
    const lapse = derived.inactivity.lapses[0]!;
    expect(lapseRange(lapse, "2026-12-12")).toBe("Dec 8 to 11");
    expect(lapseEffects(lapse, derived)).toEqual(["50 XP was taken.", "A streak of 3 training days ended.", "Your spire is dim until you train again."]);
  });
});

describe("the log", () => {
  const sources = player("2026-11-01", {
    exercises: [exercise("bench", "Bench press"), exercise("row", "Remo en máquina")],
    workouts: [
      workout("2026-11-02", [entry("bench", [[60, 8]])], { name: "Push day" }),
      workout("2026-12-01", [entry("bench", [[62.5, 8]]), entry("row", [[40, 10]])], { name: "Upper", notes: "Slept badly" }),
      workout("2026-12-20"),
    ],
    recovery: [{ day: "2026-12-10", note: "Flu", createdAt: at("2026-12-10") }],
  });
  const find = (change: Partial<LogFilter>) => searchLog(on(sources, "2026-12-22"), { ...NO_FILTER, ...change }).map((item) => item.day);

  it("lists everything, newest first", () => {
    expect(find({})).toEqual(["2026-12-20", "2026-12-10", "2026-12-01", "2026-11-02"]);
  });
  it("finds names, exercises and notes, whatever the accents or capitals", () => {
    expect(find({ text: "PUSH" })).toEqual(["2026-11-02"]);
    expect(find({ text: "maquina" })).toEqual(["2026-12-01"]);
    expect(find({ text: "bench slept" })).toEqual(["2026-12-01"]);
    expect(find({ text: "flu" })).toEqual(["2026-12-10"]);
    expect(find({ text: "squat" })).toEqual([]);
  });
  it("filters by exercise, time and kind", () => {
    expect(find({ exerciseId: "bench" })).toEqual(["2026-12-01", "2026-11-02"]);
    expect(find({ period: "30" })).toEqual(["2026-12-20", "2026-12-10", "2026-12-01"]);
    expect(find({ kind: "records" })).toEqual(["2026-12-01"]);
    expect(find({ kind: "recovery" })).toEqual(["2026-12-10"]);
    expect(find({ kind: "workouts", period: "30", text: "upper" })).toEqual(["2026-12-01"]);
  });
  it("knows when a filter is on", () => {
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, text: "  " })).toBe(false);
    expect(isFiltered({ ...NO_FILTER, kind: "records" })).toBe(true);
  });
});

describe("statistics", () => {
  const sources = player("2026-10-10", {
    exercises: [exercise("bench", "Bench press"), exercise("pull", "Pull-up")],
    workouts: [
      workout("2026-10-12", [entry("bench", [[60, 8]]), entry("pull", [[null, 6]])]),
      workout("2026-11-03", [entry("bench", [[60, 10], [65, 3]])]),
      workout("2026-12-14", [entry("pull", [[null, 8]])]),
      workout("2026-12-14"),
      workout("2026-12-21", [entry("bench", [[62.5, null]])]),
    ],
    recovery: recovery("2026-11-04", "2026-12-14", "2026-12-15"),
  });
  const derived = on(sources, "2026-12-22");
  const index = derived.training;
  const resting = new Set(sources.recovery.map((mark) => dayNumber(mark.day)));
  const all = spanOf("all", index, "2026-12-22");

  it("cover whole months, but never time before the first workout", () => {
    expect(spanOf("3", index, "2026-12-22")).toEqual({ from: "2026-10-12", to: "2026-12-22" });
    expect(spanOf("3", index, "2027-01-05").from).toBe("2026-11-01");
    expect(all.from).toBe("2026-10-12");
    expect(spanOf("12", on(player("2026-12-22"), "2026-12-22").training, "2026-12-22")).toEqual({ from: "2026-12-22", to: "2026-12-22" });
  });
  it("count days, workouts and recovery days without mixing them up", () => {
    const months = monthsIn(all, index, resting);
    expect(months.map((month) => [month.from, month.trained, month.workouts, month.rested])).toEqual([
      ["2026-10-12", 1, 1, 0],
      ["2026-11-01", 1, 1, 1],
      ["2026-12-01", 2, 3, 1],
    ]);
    const weeks = weeksIn(all, index, resting, 1);
    expect(weeks[0]).toMatchObject({ from: "2026-10-12", to: "2026-10-18", trained: 1 });
    expect(weeks.at(-1)).toMatchObject({ from: "2026-12-21", to: "2026-12-22", trained: 1 });
    expect(weeks.reduce((sum, week) => sum + week.trained, 0)).toBe(4);
    expect(weeks.reduce((sum, week) => sum + week.workouts, 0)).toBe(5);
  });
  it("only average when there are two weeks to average", () => {
    expect(summarize({ from: "2026-12-14", to: "2026-12-22" }, index, resting)).toMatchObject({ trained: 2, workouts: 3, records: 1, perWeek: null });
    expect(summarize(all, index, resting).perWeek).toBeCloseTo((4 / 72) * 7);
  });
  it("show the best set of each session, and leave out what was not logged", () => {
    const bench = pointsOf(index.exercises.get("bench")!, all, "weighted", "kg");
    expect(bench.map((point) => [point.day, point.value, point.record])).toEqual([
      ["2026-10-12", 60, false],
      ["2026-11-03", 65, true],
      ["2026-12-21", 62.5, false],
    ]);
    expect(bench[2]!.estimate).toBeNull();
    expect(mainTrack(index.exercises.get("pull")!)).toBe("plain");
    const rows = exercisesIn(all, index, sources.exercises, "kg");
    expect(rows.map((row) => [row.name, row.sessions, row.records, row.best!.value])).toEqual([
      ["Bench press", 3, 1, 65],
      ["Pull-up", 2, 1, 8],
    ]);
  });
  it("use round numbers on the axis", () => {
    expect(ticksBetween(0, 7, 4, true)).toEqual([0, 2, 4, 6, 8]);
    expect(ticksBetween(58, 83)).toEqual([50, 60, 70, 80, 90]);
    const flat = ticksBetween(60, 60);
    expect(flat[0]!).toBeLessThan(60);
    expect(flat.at(-1)!).toBeGreaterThan(60);
  });
});
