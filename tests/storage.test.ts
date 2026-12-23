import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as act from "@/data/actions.ts";
import { combine, toBackup, toCsv } from "@/data/backup.ts";
import { setClock } from "@/data/clock.ts";
import { Database } from "@/data/db.ts";
import { closeStore, commit, inactivity, news, openStore, phase, preview, progress, refreshToday, replaceAll, settings, sources, today, training } from "@/data/store.ts";
import { emptySources } from "@/domain/defaults.ts";
import type { Sources } from "@/domain/types.ts";
import { readBackup } from "@/domain/validate.ts";
import { at } from "./build.ts";

let name = "";
let serial = 0;
const draft = (day: string, change: Partial<act.WorkoutDraft> = {}): act.WorkoutDraft => ({ id: act.newId(), day, name: "", notes: "", entries: [], ...change });
const lift = (exercise: string, weight: number | null, reps: number | null): act.DraftEntry => ({ id: act.newId(), exercise, unit: "kg", sets: [{ weight, reps }], note: "" });
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);
const reopen = async () => {
  closeStore();
  await openStore(name);
};

beforeEach(async () => {
  name = `test-${++serial}`;
  setClock(Date.parse(at("2026-12-07")));
  await openStore(name);
  expect(phase.value).toBe("new");
  await replaceAll(emptySources("2026-12-07", at("2026-12-07", 0)));
});
afterEach(() => {
  closeStore();
  setClock(null);
});

describe("saving", () => {
  it("survives closing and reopening the app", async () => {
    await act.saveWorkout(draft("2026-12-07", { name: "Push", entries: [lift("Bench press", 60, 8)] }));
    await act.markRecovery("2026-12-08");
    await act.saveProfile({ name: "Gean" });
    const before = structuredClone(sources.value);
    const total = progress.value.total;
    await reopen();
    expect(phase.value).toBe("ready");
    expect(sources.value).toEqual(before);
    expect(progress.value.total).toBe(total);
  });
  it("awards XP once, even when the same workout is saved twice at the same time", async () => {
    const one = draft("2026-12-07");
    const [first, second] = await Promise.all([act.saveWorkout(one), act.saveWorkout(one)]);
    expect(first.net).toBe(125);
    expect(second.net).toBe(0);
    expect(training.value.workouts).toHaveLength(1);
    await reopen();
    expect(progress.value.total).toBe(125);
  });
  it("gives two different workouts at the same time their own place", async () => {
    await Promise.all([act.saveWorkout(draft("2026-12-06")), act.saveWorkout(draft("2026-12-07")), act.markRecovery("2026-12-05")]);
    await reopen();
    expect(sources.value.workouts).toHaveLength(2);
    expect(sources.value.recovery).toHaveLength(1);
  });
  it("changes nothing when the write fails", async () => {
    const write = Database.prototype.write;
    Database.prototype.write = () => Promise.reject(new DOMException("full", "QuotaExceededError"));
    const before = sources.value;
    await expect(act.saveWorkout(draft("2026-12-07"))).rejects.toThrow("full");
    Database.prototype.write = write;
    expect(sources.value).toBe(before);
    await act.saveWorkout(draft("2026-12-07"));
    expect(sources.value.workouts).toHaveLength(1);
  });
  it("keeps the reward of every change, however quickly they follow each other", async () => {
    news.value = [];
    const one = draft("2026-12-06");
    await Promise.all([act.saveWorkout(one), act.saveWorkout(one), act.saveWorkout(draft("2026-12-07"))]);
    expect(news.value.map(({ outcome }) => outcome.net)).toEqual([125, 0, 100]);
    expect(news.value.map(({ after }) => after.progress.total)).toEqual([125, 125, 225]);
    const before = news.value.length;
    await act.unlockAchievement(sources.value.unlocks[0]!.id);
    expect(news.value).toHaveLength(before);
  });
  it("only writes what changed", async () => {
    await act.saveWorkout(draft("2026-12-06"));
    const seen: number[] = [];
    const write = Database.prototype.write;
    Database.prototype.write = function (this: Database, changes) {
      seen.push(changes.length);
      return write.call(this, changes);
    };
    await act.saveWorkout(draft("2026-12-07"));
    await commit((current) => current);
    Database.prototype.write = write;
    expect(seen).toEqual([1]);
  });
});

describe("workouts", () => {
  it("reuses an exercise whatever the capitals or spaces", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Bench press", 60, 8)] }));
    await act.saveWorkout(draft("2026-12-07", { entries: [lift("  bench  PRESS ", 62.5, 8)] }));
    expect(sources.value.exercises.map((exercise) => exercise.name)).toEqual(["Bench press"]);
    expect(training.value.records).toHaveLength(1);
  });
  it("forgets an exercise that was only a typo", async () => {
    const one = draft("2026-12-07", { entries: [lift("Bnech", 60, 8)] });
    await act.saveWorkout(one);
    await act.saveWorkout({ ...one, entries: [lift("Bench", 60, 8)] });
    expect(sources.value.exercises.map((exercise) => exercise.name)).toEqual(["Bench"]);
  });
  it("drops empty sets and nameless exercises", async () => {
    await act.saveWorkout(draft("2026-12-07", { entries: [{ ...lift("Row", 50, 8), sets: [{ weight: 50, reps: 8 }, { weight: null, reps: null }] }, lift("  ", 10, 1)] }));
    expect(sources.value.workouts[0]!.entries).toHaveLength(1);
    expect(sources.value.workouts[0]!.entries[0]!.sets).toHaveLength(1);
  });
  it("can be deleted, with a true preview, and brought back exactly", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Row", 50, 8)] }));
    await act.saveWorkout(draft("2026-12-07", { entries: [lift("Row", 55, 8)] }));
    const before = structuredClone(sources.value);
    const total = progress.value.total;
    const second = sources.value.workouts[1]!;
    const promised = preview(act.deletingWorkout(second.id));
    const done = await act.deleteWorkout(second.id);
    expect(done.net).toBe(promised.net);
    expect(done).toMatchObject({ net: -140, records: { lost: 1 } });
    await act.restoreWorkout(second, before.exercises);
    expect(progress.value.total).toBe(total);
    expect(sources.value).toEqual(before);
  });
  it("merges two names for one exercise and finds the records again", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Bench", 60, 8)] }));
    await act.saveWorkout(draft("2026-12-07", { entries: [lift("Bench press", 65, 8)] }));
    expect(training.value.records).toHaveLength(0);
    const before = sources.value;
    await act.renameExercise(sources.value.exercises[0]!.id, "bench press");
    expect(sources.value.exercises).toHaveLength(1);
    expect(training.value.records).toHaveLength(1);

    expect(await act.goBack(before, sources.value)).toBe(true);
    await reopen();
    // The database hands records back in the order of their ids, which means nothing.
    const sorted = ({ workouts, exercises, ...rest }: Sources) => ({ ...rest, workouts: [...workouts].sort(byId), exercises: [...exercises].sort(byId) });
    expect(sorted(sources.value)).toEqual(sorted(before));
  });
  it("only takes a step back while nothing else was saved", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Bench", 60, 8), lift("Row", 40, 8)] }));
    const before = sources.value;
    await act.renameExercise(before.exercises[0]!.id, "Row");
    const after = sources.value;
    await act.saveWorkout(draft("2026-12-07"));
    expect(await act.goBack(before, after)).toBe(false);
    expect(sources.value.workouts).toHaveLength(2);
    expect(sources.value.exercises).toHaveLength(1);
  });
});

describe("goals and achievements", () => {
  const goal = { name: "By hand", description: "", measure: { metric: "manual" as const, target: 1 }, progress: 0, deadline: null, xp: 150, createdAt: at("2026-12-07"), updatedAt: at("2026-12-07"), completedAt: null };
  it("pay once, however often they are completed or unlocked", async () => {
    await act.saveMilestone({ ...goal, id: "m", from: null });
    await Promise.all([act.completeGoal("milestones", "m"), act.completeGoal("milestones", "m")]);
    const { completedAt } = sources.value.milestones[0]!;
    const paid = progress.value.bySource;
    expect(paid.milestone).toBe(150);
    setClock(Date.parse(at("2026-12-08")));
    await act.completeGoal("milestones", "m");
    expect(sources.value.milestones[0]!.completedAt).toBe(completedAt);
    await Promise.all([act.unlockAchievement("workouts-1"), act.unlockAchievement("workouts-1")]);
    expect(sources.value.unlocks.filter((unlock) => unlock.id === "workouts-1")).toHaveLength(1);
    expect(progress.value.bySource.milestone).toBe(150);
  });
  it("can be reopened, and give their XP back", async () => {
    await act.saveMilestone({ ...goal, id: "m", from: null });
    await act.completeGoal("milestones", "m");
    const done = progress.value.total;
    await act.reopenGoal("milestones", "m");
    expect(sources.value.milestones[0]!.completedAt).toBeNull();
    expect(done - progress.value.total).toBe(150);
  });
  it("come back exactly as they were after a delete is undone", async () => {
    await act.saveMilestone({ ...goal, id: "m", from: null });
    await act.completeGoal("milestones", "m");
    const before = structuredClone(sources.value);
    const kept = sources.value.milestones[0]!;
    await act.deleteGoal("milestones", "m");
    expect(sources.value.milestones).toEqual([]);
    await act.restoreGoal("milestones", kept);
    expect(sources.value).toEqual(before);
  });
  it("come back with their unlock when deleting an achievement is undone", async () => {
    const own = { id: "own", group: "own" as const, name: "Mine", description: "", rarity: "epic" as const, glyph: "gem", measure: null, title: "", createdAt: at("2026-12-07"), updatedAt: at("2026-12-07") };
    await act.saveAchievement(own);
    await act.unlockAchievement("own");
    const before = structuredClone(sources.value);
    const total = progress.value.total;
    const [achievement, unlock] = [sources.value.achievements[0]!, sources.value.unlocks[0]];
    await act.deleteAchievement("own");
    expect(progress.value.total).toBe(total - 200);
    await act.restoreAchievement(achievement, unlock);
    expect(sources.value).toEqual(before);
    expect(progress.value.total).toBe(total);
  });
  it("refuse to delete what came with the app", async () => {
    await act.saveWorkout(draft("2026-12-07"));
    await expect(act.deleteAchievement(sources.value.unlocks[0]!.id)).rejects.toThrow("cannot be deleted");
    expect(sources.value.unlocks).toHaveLength(1);
  });
});

describe("rules", () => {
  const more = () => ({ ...settings.value.xp.rules.at(-1)!, workout: 200 });
  it("can change from now on, without touching what was earned", async () => {
    await act.saveWorkout(draft("2026-12-06"));
    const total = progress.value.total;
    setClock(Date.parse(at("2026-12-07", 13)));
    await act.saveXp(more(), "future");
    expect(progress.value.total).toBe(total);
    setClock(Date.parse(at("2026-12-07", 14)));
    expect((await act.saveWorkout(draft("2026-12-07"))).net).toBe(200);
  });
  it("can change for the whole history", async () => {
    await act.saveWorkout(draft("2026-12-06"));
    const total = progress.value.total;
    await act.saveXp(more(), "all");
    expect(progress.value.total).toBe(total + 100);
  });
  it("never undo each other, however quickly they are changed", async () => {
    await Promise.all([act.saveGroup("look", { light: "silver" }), act.saveGroup("look", { stone: "void" }), act.saveAvatar({ stance: "crossed" }), act.saveAvatar({ emote: "kick" }), act.saveProfile({ name: "Alon" })]);
    await reopen();
    expect(settings.value.look).toMatchObject({ light: "silver", stone: "void" });
    expect(sources.value.profile).toMatchObject({ name: "Alon", avatar: { stage: null, stance: "crossed", emote: "kick" } });
  });
  it("go back to the start without losing a single record", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Row", 50, 8)] }));
    await act.saveSettings({ levels: { first: 1000, step: 500 }, streak: { ...settings.value.streak, on: false } });
    await act.saveInactivity({ on: false });
    const { workouts, exercises, unlocks, profile } = structuredClone(sources.value);
    await act.resetRules();
    expect(settings.value.levels).toEqual({ first: 200, step: 100 });
    expect(settings.value.streak.on).toBe(true);
    expect(settings.value.inactivity.at(-1)).toMatchObject({ on: true, threshold: 3 });
    expect(sources.value).toMatchObject({ workouts, exercises, unlocks, profile });
  });
  it("can switch off every mechanic and keep the history", async () => {
    await act.saveWorkout(draft("2026-12-06", { entries: [lift("Row", 50, 8)] }));
    const { xp, streak, achievements, milestones, challenges } = settings.value;
    await act.saveSettings({ xp: { ...xp, on: false }, streak: { ...streak, on: false }, achievements: { ...achievements, on: false }, milestones: { ...milestones, on: false }, challenges: { ...challenges, on: false } });
    await act.saveInactivity({ on: false });
    await act.saveWorkout(draft("2026-12-07", { entries: [lift("Row", 55, 8)] }));
    await reopen();
    expect(training.value.workouts).toHaveLength(2);
    expect(training.value.records).toHaveLength(1);
    await act.saveSettings({ xp });
    expect(progress.value.total).toBeGreaterThanOrEqual(240);
  });
});

describe("time passing", () => {
  it("notices midnight and applies the penalty without any action", async () => {
    await act.saveWorkout(draft("2026-12-07"));
    expect(progress.value.total).toBe(125);
    setClock(Date.parse(at("2026-12-10", 23, 59)));
    refreshToday();
    expect(inactivity.value.now.state).toBe("warning");
    expect(progress.value.total).toBe(125);
    setClock(Date.parse(at("2026-12-11", 0, 0)));
    refreshToday();
    expect(today.value).toBe("2026-12-11");
    expect(inactivity.value.now.state).toBe("lapsed");
    expect(progress.value.total).toBe(75);
  });
  it("gives the penalty back when the days turn out to be recovery days", async () => {
    await act.saveWorkout(draft("2026-12-07"));
    setClock(Date.parse(at("2026-12-12")));
    const outcome = await act.markRecovery("2026-12-08", "2026-12-10", "Flu");
    expect(outcome.penalties.removed).toBe(1);
    expect(progress.value.total).toBe(125 + 25);
  });
  it("keeps the rule a past day was judged by when the rule changes", async () => {
    await act.saveWorkout(draft("2026-12-07"));
    setClock(Date.parse(at("2026-12-12")));
    refreshToday();
    await act.saveInactivity({ threshold: 7 });
    expect(settings.value.inactivity).toHaveLength(2);
    expect(inactivity.value.lapses).toHaveLength(1);
    await act.saveInactivity({ threshold: 5 });
    expect(settings.value.inactivity).toHaveLength(2);
  });
});

describe("backups", () => {
  const fill = async () => {
    await act.saveWorkout(draft("2026-12-06", { name: 'Push, "heavy"', notes: "=1+1", entries: [lift("Bench press", 60, 8), lift("Dip", null, 12)] }));
    await act.saveWorkout(draft("2026-12-07"));
    await act.markRecovery("2026-12-05", "2026-12-05", "Travel");
    await act.saveMilestone({ id: "m", name: "Fifty", description: "", measure: { metric: "workouts", target: 50 }, progress: 0, from: null, deadline: null, xp: 150, createdAt: at("2026-12-07"), updatedAt: at("2026-12-07"), completedAt: null });
  };
  const read = (file: string) => {
    const result = readBackup(file, "2026-12-07", at("2026-12-07"));
    if (!result.ok) throw new Error(result.reason);
    return result;
  };
  it("restore to exactly the same state", async () => {
    await fill();
    const before = structuredClone(sources.value);
    const total = progress.value.total;
    const file = toBackup(sources.value, at("2026-12-07"));
    await replaceAll(null);
    expect(phase.value).toBe("new");
    expect(sources.value.workouts).toEqual([]);
    const result = read(file);
    expect(result.skipped).toBe(0);
    await replaceAll(result.sources);
    expect(sources.value).toEqual(before);
    expect(progress.value.total).toBe(total);
  });
  it("can be combined twice without doubling anything", async () => {
    await fill();
    const incoming = read(toBackup(sources.value, "")).sources;
    const once = combine(sources.value, incoming);
    expect(once.workouts).toHaveLength(2);
    expect(combine(once, incoming)).toEqual(once);
  });
  it("match the same exercise from two devices by name", async () => {
    await fill();
    const phone = emptySources("2026-12-07", at("2026-12-07"));
    phone.exercises = [{ id: "phone-bench", name: "bench press", createdAt: at("2026-12-07") }];
    phone.workouts = [{ id: "phone-1", day: "2026-12-07", name: "", notes: "", createdAt: at("2026-12-07"), updatedAt: at("2026-12-07"), entries: [{ id: "e", exerciseId: "phone-bench", unit: "kg", note: "", sets: [{ weight: 70, reps: 5 }] }] }];
    const both = combine(sources.value, phone);
    expect(both.exercises).toHaveLength(2);
    expect(both.workouts.at(-1)!.entries[0]!.exerciseId).toBe(sources.value.exercises[0]!.id);
  });
  it("refuse files that are not backups and skip damaged records", async () => {
    await fill();
    expect(readBackup("not json", "2026-12-07", "")).toEqual({ ok: false, reason: "not-json" });
    expect(readBackup('{"a":1}', "2026-12-07", "")).toEqual({ ok: false, reason: "not-ours" });
    expect(readBackup('{"app":"ascension","version":99,"data":{}}', "2026-12-07", "")).toEqual({ ok: false, reason: "too-new" });
    const raw = JSON.parse(toBackup(sources.value, ""));
    raw.data.workouts.push({ id: "bad", day: "2026-02-31" }, null, 7);
    raw.data.workouts[0].entries[0].sets.push({ weight: "heavy", reps: -4 });
    raw.data.settings.inactivity[0].threshold = -5;
    raw.data.settings.ranks = [{ id: "x", name: "Backwards", level: 9 }];
    const result = read(JSON.stringify(raw));
    expect(result.skipped).toBe(3);
    expect(result.sources.workouts).toHaveLength(2);
    expect(result.sources.settings.inactivity[0]!.threshold).toBe(3);
    expect(result.sources.settings.ranks).toHaveLength(7);
  });
  it("export a spreadsheet that opens safely", async () => {
    await fill();
    const lines = toCsv(sources.value).trim().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe(`2026-12-06,"Push, ""heavy""",Bench press,1,60,kg,8,,'=1+1`);
    expect(lines[2]).toBe(`2026-12-06,"Push, ""heavy""",Dip,1,,,12,,'=1+1`);
  });
});
