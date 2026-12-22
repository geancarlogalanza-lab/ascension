import { describe, expect, it } from "vitest";
import { Actor } from "@/avatar/actor.ts";
import { auraAt } from "@/avatar/aura.ts";
import { FORMS, formAt } from "@/avatar/forms.ts";
import type { Ink } from "@/avatar/ink.ts";
import { MOVES, poseAt, STANCES, trackOf, type Move, type MoveName, type StanceName } from "@/avatar/moves.ts";
import { pose, type Pose } from "@/avatar/pose.ts";
import { solve, type Limb } from "@/avatar/rig.ts";
import { appearanceAt, EMOTES, FORM_COUNT, FORM_NAMES, formLevels, STANCE_CHOICES, wornChoice } from "@/domain/avatar.ts";
import { DEFAULT_RANKS, defaultProfile } from "@/domain/defaults.ts";
import { settle } from "@/domain/derive.ts";
import { compare } from "@/domain/outcome.ts";
import type { Day, Rank, Settings, Sources } from "@/domain/types.ts";
import { readProfile, readSettings } from "@/domain/validate.ts";
import { answerTo, toShow } from "@/rewards/show.ts";
import { at, challenge, milestone, on, player, workout } from "./build.ts";

const ranks = (...levels: number[]): Rank[] => levels.map((level, i) => ({ id: `r${i + 1}`, name: `Rank ${i + 1}`, level }));

describe("what the avatar looks like", () => {
  it("changes its form with every rank a new player starts with", () => {
    expect(formLevels(DEFAULT_RANKS)).toEqual(DEFAULT_RANKS.map((rank) => rank.level));
    expect(appearanceAt(1, DEFAULT_RANKS)).toEqual({ form: 0, growth: 0 });
    expect(appearanceAt(50, DEFAULT_RANKS)).toEqual({ form: 6, growth: 0 });
    expect(appearanceAt(500, DEFAULT_RANKS)).toEqual({ form: 6, growth: 0 });
  });
  it("grows a little with every level in between", () => {
    const steps = [13, 14, 17, 20].map((level) => appearanceAt(level, DEFAULT_RANKS));
    expect(steps.map((step) => step.form)).toEqual([3, 3, 3, 3]);
    expect(steps.map((step) => step.growth)).toEqual([0, 0.125, 0.5, 0.875]);
  });
  it.each([
    ["one rank", ranks(1)],
    ["two ranks", ranks(1, 30)],
    ["three ranks", ranks(1, 5, 40)],
    ["seven ranks close together", ranks(1, 2, 3, 4, 5, 6, 7)],
    ["twelve ranks", ranks(1, 2, 4, 6, 9, 12, 16, 20, 25, 31, 38, 46)],
  ])("reaches all seven forms, in order, with %s", (_, own) => {
    const levels = formLevels(own);
    expect(levels).toHaveLength(FORM_COUNT);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(levels[0]).toBe(1);
    let before = 0;
    for (let level = 1; level <= 80; level++) {
      const { form, growth } = appearanceAt(level, own);
      expect(form + growth).toBeGreaterThanOrEqual(before);
      expect(growth).toBeGreaterThanOrEqual(0);
      expect(growth).toBeLessThan(1);
      expect(form).toBe(levels.filter((from) => from <= level).length - 1);
      before = form + growth;
    }
  });
  it("only wears and does what the level has opened", () => {
    const reached = { form: 2, growth: 0.4 };
    expect(wornChoice({ form: null, stance: "form", emote: null }, reached)).toEqual({ worn: reached, stance: "form", emote: null });
    expect(wornChoice({ form: 1, stance: "guard", emote: "flow" }, reached)).toEqual({ worn: { form: 1, growth: 0 }, stance: "guard", emote: "flow" });
    expect(wornChoice({ form: 6, stance: "form", emote: "dawn" }, reached)).toEqual({ worn: reached, stance: "form", emote: null });
    expect(wornChoice({ form: null, stance: "seated", emote: null }, { form: 1, growth: 0 }).stance).toBe("form");
  });
  it("never changes the build of the body", () => {
    const spans = FORMS.map((_, index) => {
      const { nearArm, farLeg } = solve(pose(formAt(index).stance));
      return [span(nearArm.start, nearArm.joint), span(nearArm.joint, nearArm.end), span(farLeg.start, farLeg.joint), span(farLeg.joint, farLeg.end)];
    });
    // A limb that points at the viewer looks a little shorter. Anything more would be a different body.
    for (const one of spans) one.forEach((length, i) => expect(Math.abs(length / spans[0]![i]! - 1)).toBeLessThan(0.04));
  });
  it("adds something new to the aura in every form, and not only more of the same", () => {
    const parts = (index: number) => Object.entries(auraAt(index)).filter(([, value]) => typeof value === "number" && value > 0).length;
    for (let index = 1; index < FORM_COUNT; index++) expect(parts(index)).toBeGreaterThan(parts(index - 1));
  });
});

function span([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): number {
  return Math.hypot(ax - bx, ay - by);
}

const names = Object.keys(MOVES) as MoveName[];
const limbs = (held: Pose): Limb[] => {
  const { nearArm, farArm, nearLeg, farLeg } = solve(held);
  return [nearArm, farArm, nearLeg, farLeg];
};
const whole = (held: Pose) => limbs(held).flatMap(({ start, joint, end }) => [...start, ...joint, ...end]).every(Number.isFinite);

describe("how the avatar moves", () => {
  it("knows every emote and stance the app offers, each with a picture", () => {
    for (const { id, form } of EMOTES) {
      expect((MOVES as Record<string, Move>)[id]?.peak, id).toBeGreaterThan(0);
      expect(form).toBeLessThan(FORM_COUNT);
    }
    for (const { id } of STANCE_CHOICES) expect(Object.keys(STANCES)).toContain(id);
    expect(FORMS).toHaveLength(FORM_NAMES.length);
  });
  it.each(names)("keeps %s in one piece, above the ground, and ends where it began", (name) => {
    for (let index = 0; index < FORM_COUNT; index++) {
      const stance = pose(formAt(index).stance);
      const move: Move = MOVES[name];
      const track = trackOf(move, stance);
      for (let time = 0; time <= move.length + 0.2; time += 1 / 30) {
        const held = poseAt(track, time);
        expect(whole(held)).toBe(true);
        const [, , nearLeg, farLeg] = limbs(held);
        for (const leg of [nearLeg!, farLeg!]) expect(Math.max(leg.joint[1], leg.end[1])).toBeLessThan(6);
      }
      for (const key of Object.keys(stance) as (keyof Pose)[]) expect(poseAt(track, move.length + 0.1)[key], key).toBeCloseTo(stance[key], 6);
      for (const cue of move.cues ?? []) expect(cue.at).toBeLessThan(move.length);
    }
  });
  it("never jumps, whatever it is asked to do and whenever", () => {
    // Its own small movements are random, so this plays a different evening every time.
    const actor = new Actor();
    const ink = {} as Ink;
    const stances = Object.keys(STANCES) as StanceName[];
    let before = actor.frame(ink).bones;
    let worst = 0;
    for (let i = 0; i < 60 * 180; i++) {
      if (i % 97 === 0) actor.play(names[(i / 97) % names.length]!, i % 2 === 0);
      if (i % 611 === 0) actor.stand(stances[(i / 611) % stances.length]!);
      if (i % 1009 === 0) actor.become((i / 1009) % FORM_COUNT, 0.5);
      if (i % 1500 === 0) actor.mood = (["awake", "resting", "dormant", "frozen"] as const)[(i / 1500) % 4]!;
      actor.step(1 / 60);
      const { bones, sparks, wisps } = actor.frame(ink);
      expect(sparks.length).toBeLessThanOrEqual(50);
      expect(wisps.length).toBeLessThanOrEqual(4);
      for (const part of ["nearArm", "farArm", "nearLeg", "farLeg"] as const) {
        const far = span(bones[part].end, before[part].end);
        expect(Number.isFinite(far)).toBe(true);
        worst = Math.max(worst, far);
      }
      before = bones;
    }
    // A punch covers about ten units between two frames. A jump would be fifty.
    expect(worst).toBeLessThan(24);
  });
  it("returns to rest by itself", () => {
    const actor = new Actor();
    actor.lively = false;
    actor.play("kata");
    expect(actor.busy).toBe(true);
    for (let i = 0; i < 60 * 20; i++) actor.step(1 / 60);
    expect(actor.busy).toBe(false);
    expect(actor.quick).toBe(false);
  });
});

describe("what the avatar reacts to", () => {
  const start = player("2026-12-01");
  const setting = (sources: Sources, change: Partial<Settings>): Sources => ({ ...sources, settings: { ...sources.settings, ...change } });
  const adding = (sources: Sources, ...days: Day[]): Sources => ({ ...sources, workouts: [...sources.workouts, ...days.map((day) => workout(day))] });
  function answer(before: Sources, after: Sources, today: Day) {
    const now = on(settle(after, at(today)).sources, today);
    const outcome = compare(on(before, today), now);
    return answerTo(outcome, now, toShow(outcome, now));
  }

  it("is a workout, even a second one that earns nothing, and even with XP off", () => {
    const one = adding(start, "2026-12-01");
    expect(answer(start, one, "2026-12-01")).toBe("workout");
    expect(answer(one, adding(one, "2026-12-01"), "2026-12-01")).toBe("workout");
    const plain = setting(start, { xp: { ...start.settings.xp, on: false } });
    expect(answer(plain, adding(plain, "2026-12-01"), "2026-12-01")).toBe("workout");
  });
  it("is not an edit, a deletion or a changed rule", () => {
    const one = adding(start, "2026-12-01");
    expect(answer(one, { ...one, workouts: [{ ...one.workouts[0]!, notes: "Easy" }] }, "2026-12-01")).toBeNull();
    expect(answer(one, start, "2026-12-01")).toBeNull();
    expect(answer(one, setting(one, { levels: { first: 50, step: 0 } }), "2026-12-01")).toBeNull();
  });
  it("leaves a new level to the reward screen", () => {
    const one = adding(start, "2026-12-01");
    expect(answer(one, adding(one, "2026-12-02"), "2026-12-02")).toBeNull();
  });
  it("is the goal that was reached, before anything else", () => {
    const goal = { ...start, milestones: [milestone({ measure: { metric: "workouts", target: 1 } })] };
    expect(answer(goal, adding(goal, "2026-12-01"), "2026-12-01")).toBe("milestone");
    const trial = { ...start, challenges: [challenge({ measure: { metric: "workouts", target: 1 } })] };
    expect(answer(trial, adding(trial, "2026-12-01"), "2026-12-01")).toBe("challenge");
  });
  it("is an achievement, however quietly it is announced", () => {
    for (const announce of ["card", "notice", "none"] as const) {
      const proud = setting(start, { achievements: { ...start.settings.achievements, on: true, announce } });
      expect(answer(proud, adding(proud, "2026-12-01"), "2026-12-01")).toBe("achievement");
    }
  });
});

describe("what is stored about the avatar", () => {
  const now = at("2026-12-01");
  it("is only what the player chose, and older records get the start", () => {
    const { avatar: _, ...older } = defaultProfile(now);
    expect(readProfile({ ...older, name: "Alon" }, now)).toMatchObject({ name: "Alon", avatar: { form: null, stance: "form", emote: null } });
    const { avatar: __, ...rules } = player("2026-12-01").settings;
    expect(readSettings(rules, "2026-12-01", now).avatar).toEqual({ show: "everywhere", effects: "auto" });
  });
  it("is checked when it comes from a file", () => {
    const read = (avatar: unknown) => readProfile({ ...defaultProfile(now), avatar }, now).avatar;
    expect(read({ form: 3, stance: "guard", emote: "kick" })).toEqual({ form: 3, stance: "guard", emote: "kick" });
    expect(read({ form: 99, stance: "handstand", emote: "wave" })).toEqual({ form: null, stance: "form", emote: null });
    expect(read("crown")).toEqual({ form: null, stance: "form", emote: null });
    const settings = player("2026-12-01").settings;
    expect(readSettings({ ...settings, avatar: { show: "sometimes", effects: "light" } }, "2026-12-01", now).avatar).toEqual({ show: "everywhere", effects: "light" });
  });
});
