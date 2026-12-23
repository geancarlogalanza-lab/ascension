import { describe, expect, it } from "vitest";
import { Actor } from "@/avatar/actor.ts";
import { auraAt, paletteOf, VIOLET } from "@/avatar/aura.ts";
import type { Ink } from "@/avatar/ink.ts";
import { lookAt, LOOKS } from "@/avatar/looks.ts";
import { IDLES, MOVES, poseAt, STANCES, trackOf, type Move, type MoveName, type StanceName } from "@/avatar/moves.ts";
import { pose, type Pose } from "@/avatar/pose.ts";
import { solve, type Limb } from "@/avatar/rig.ts";
import { appearanceAt, EMOTES, STAGE_COUNT, STAGES, stageLevels, STANCE_CHOICES, wornChoice } from "@/domain/avatar.ts";
import { DEFAULT_RANKS, defaultProfile } from "@/domain/defaults.ts";
import { settle } from "@/domain/derive.ts";
import { compare } from "@/domain/outcome.ts";
import type { AvatarChoice, Day, Rank, Settings, Sources } from "@/domain/types.ts";
import { readProfile, readSettings } from "@/domain/validate.ts";
import { answerTo, toShow } from "@/rewards/show.ts";
import { at, challenge, milestone, on, player, workout } from "./build.ts";

const ranks = (...levels: number[]): Rank[] => levels.map((level, i) => ({ id: `r${i + 1}`, name: `Rank ${i + 1}`, level }));
const span = ([ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): number => Math.hypot(ax - bx, ay - by);
const choice = (change: Partial<AvatarChoice> = {}): AvatarChoice => ({ stage: null, stance: "form", color: "violet", emote: null, ...change });

describe("which stage the avatar has reached", () => {
  it("follows the ranks a new player starts with", () => {
    expect(stageLevels(DEFAULT_RANKS)).toEqual([1, 3, 13, 33, 50]);
    expect(appearanceAt(1, DEFAULT_RANKS)).toEqual({ stage: 0, growth: 0 });
    expect(appearanceAt(50, DEFAULT_RANKS)).toEqual({ stage: 4, growth: 0 });
    expect(appearanceAt(500, DEFAULT_RANKS)).toEqual({ stage: 4, growth: 0 });
  });
  it.each([
    ["the usual ranks", DEFAULT_RANKS],
    ["one rank", ranks(1)],
    ["two ranks", ranks(1, 30)],
    ["three ranks", ranks(1, 5, 40)],
    ["seven ranks close together", ranks(1, 2, 3, 4, 5, 6, 7)],
    ["twelve ranks", ranks(1, 2, 4, 6, 9, 12, 16, 20, 25, 31, 38, 46)],
  ])("reaches all five in order and grows with every level, with %s", (_, own) => {
    const levels = stageLevels(own);
    expect(levels).toHaveLength(STAGE_COUNT);
    expect([...levels].sort((a, b) => a - b)).toEqual(levels);
    expect(levels[0]).toBe(1);
    let before = -1;
    for (let level = 1; level <= 80; level++) {
      const { stage, growth } = appearanceAt(level, own);
      expect(stage).toBe(levels.filter((from) => from <= level).length - 1);
      expect(growth).toBeGreaterThanOrEqual(0);
      expect(growth).toBeLessThan(1);
      if (level <= levels.at(-1)!) expect(stage + growth).toBeGreaterThan(before);
      else expect({ stage, growth }).toEqual({ stage: 4, growth: 0 });
      before = stage + growth;
    }
  });
  it("only wears and does what the level has opened", () => {
    const reached = { stage: 1, growth: 0.4 };
    expect(wornChoice(choice(), reached)).toEqual({ worn: reached, stance: "form", color: "violet", emote: null });
    expect(wornChoice(choice({ stage: 0, stance: "guard", color: "light", emote: "flow" }), reached)).toEqual({ worn: { stage: 0, growth: 0 }, stance: "guard", color: "light", emote: "flow" });
    expect(wornChoice(choice({ stage: 4, emote: "dawn" }), reached)).toEqual({ worn: reached, stance: "form", color: "violet", emote: null });
    expect(wornChoice(choice({ stance: "seated" }), { stage: 0, growth: 0 }).stance).toBe("form");
  });
});

describe("how the avatar grows", () => {
  const climb = Array.from({ length: 50 }, (_, i) => appearanceAt(i + 1, DEFAULT_RANKS));

  it("starts slender and gets stronger with every single level, never all at once", () => {
    const looks = climb.map(({ stage, growth }) => lookAt(stage, growth));
    expect(looks[0]).toMatchObject({ build: 0 });
    expect(looks[0]!.cut).toBeLessThan(0.1);
    expect(looks.at(-1)).toMatchObject({ build: 1, cut: 1 });
    for (let i = 1; i < looks.length; i++) {
      expect(looks[i]!.build).toBeGreaterThan(looks[i - 1]!.build);
      expect(looks[i]!.build - looks[i - 1]!.build).toBeLessThan(0.2);
      expect(looks[i]!.cut).toBeGreaterThan(looks[i - 1]!.cut);
    }
  });
  it("gets broad shoulders and keeps the length of its bones", () => {
    const bodies = LOOKS.map((look) => solve(pose({ ...LOOKS[0]!.stance }), look.build));
    const shoulders = bodies.map(({ nearArm, farArm }) => span(nearArm.start, farArm.start));
    for (let i = 1; i < shoulders.length; i++) expect(shoulders[i]).toBeGreaterThan(shoulders[i - 1]!);
    expect(shoulders.at(-1)! / shoulders[0]!).toBeGreaterThan(1.4);
    const bones = bodies.map(({ nearArm, farLeg }) => [span(nearArm.start, nearArm.joint), span(nearArm.joint, nearArm.end), span(farLeg.start, farLeg.joint), span(farLeg.joint, farLeg.end)]);
    // A limb that points at the viewer looks a little shorter. Anything more would be a different person.
    for (const one of bones) one.forEach((length, i) => expect(Math.abs(length / bones[0]![i]! - 1)).toBeLessThan(0.06));
  });
  it("adds something new to the aura in every stage, and not only more of the same", () => {
    const parts = STAGES.map((_, stage) => Object.entries(auraAt(stage)).filter(([, value]) => typeof value === "number" && value > 0).map(([name]) => name));
    for (let stage = 1; stage < STAGE_COUNT; stage++) {
      for (const name of parts[stage - 1]!) expect(parts[stage]).toContain(name);
      expect(parts[stage]!.length).toBeGreaterThan(parts[stage - 1]!.length);
    }
    expect(parts[0]).not.toContain("great");
    expect(parts[2]).toEqual(expect.arrayContaining(["ring", "rays", "bolts"]));
    expect(parts.at(-1)).toContain("presence");
  });
  it("has colors for every stage, its own and those of the app", () => {
    const own = paletteOf("violet", [[255, 230, 160], [230, 170, 60], [120, 70, 20]]);
    const light = paletteOf("light", [[255, 230, 160], [230, 170, 60], [120, 70, 20]]);
    expect(own).toBe(VIOLET);
    for (const palette of [own, light]) {
      expect(palette).toHaveLength(STAGE_COUNT);
      for (const tones of palette) for (const color of Object.values(tones)) for (const part of color) expect(part >= 0 && part <= 255).toBe(true);
    }
    expect(light).not.toEqual(own);
  });
});

const names = Object.keys(MOVES) as MoveName[];
const limbs = (held: Pose, build: number): Limb[] => {
  const { nearArm, farArm, nearLeg, farLeg } = solve(held, build);
  return [nearArm, farArm, nearLeg, farLeg];
};

describe("how the avatar moves", () => {
  it("knows every move and stance the app offers, each with a picture", () => {
    for (const { id, stage } of EMOTES) {
      expect((MOVES as Record<string, Move>)[id]?.peak, id).toBeGreaterThan(0);
      expect(stage).toBeLessThan(STAGE_COUNT);
    }
    for (const { id } of STANCE_CHOICES) expect(Object.keys(STANCES)).toContain(id);
    expect(LOOKS).toHaveLength(STAGE_COUNT);
  });
  it("has five signature moves, and something new to do at every stage", () => {
    expect(EMOTES.filter((emote) => emote.signature).map((emote) => emote.name)).toEqual(["Aura ignition", "Combat stance", "Dominance", "Power surge", "Awakening"]);
    expect(EMOTES.find((emote) => emote.id === "awaken")?.stage).toBe(STAGE_COUNT - 1);
    expect(IDLES).toHaveLength(STAGE_COUNT);
    for (let stage = 0; stage < STAGE_COUNT; stage++) {
      expect(EMOTES.some((emote) => emote.stage === stage)).toBe(true);
      const earlier = IDLES.slice(0, stage).flat();
      expect(IDLES[stage]!.some((name) => !earlier.includes(name))).toBe(true);
    }
  });
  it.each(names)("keeps %s in one piece, above the ground, and ends where it began", (name) => {
    for (const { stance: change, build } of LOOKS) {
      const stance = pose(change);
      const move: Move = MOVES[name];
      const track = trackOf(move, stance);
      let whole = true;
      let lowest = 0;
      for (let time = 0; time <= move.length + 0.2; time += 1 / 30) {
        const held = limbs(poseAt(track, time), build);
        whole &&= held.flatMap(({ start, joint, end }) => [...start, ...joint, ...end]).every(Number.isFinite);
        for (const leg of held.slice(2)) lowest = Math.max(lowest, leg.joint[1], leg.end[1]);
      }
      expect(whole).toBe(true);
      expect(lowest).toBeLessThan(6);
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
    let most = 0;
    for (let i = 0; i < 60 * 180; i++) {
      if (i % 97 === 0) actor.play(names[(i / 97) % names.length]!, i % 2 === 0);
      if (i % 611 === 0) actor.stand(stances[(i / 611) % stances.length]!);
      if (i % 1009 === 0) actor.become((i / 1009) % STAGE_COUNT, 0.5);
      if (i % 1500 === 0) actor.mood = (["awake", "resting", "dormant", "frozen"] as const)[(i / 1500) % 4]!;
      actor.step(1 / 60);
      const { bones, sparks, ribbons, bolts, halos, shocks } = actor.frame(ink);
      most = Math.max(most, sparks.length + ribbons.length + bolts.length + halos.length + shocks.length);
      for (const part of ["nearArm", "farArm", "nearLeg", "farLeg"] as const) worst = Math.max(worst, span(bones[part].end, before[part].end));
      before = bones;
    }
    // The fastest kick covers about twenty units between two frames. A jump would be fifty.
    expect(worst).toBeLessThan(30);
    // However much happens at once, the sky never fills up.
    expect(most).toBeLessThan(110);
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
  it("changes its look in the middle of a level-up, and keeps it when the screen is closed early", () => {
    const actor = new Actor();
    actor.become(1, 0.9);
    actor.become(2, 0, true);
    actor.play("ascend");
    for (let i = 0; i < 60; i++) actor.step(1 / 60);
    expect(actor.wearing).toEqual({ stage: 1, growth: 0.9 });
    for (let i = 0; i < 60; i++) actor.step(1 / 60);
    expect(actor.wearing).toEqual({ stage: 2, growth: 0 });

    actor.become(3, 0, true);
    actor.play("ascend");
    actor.step(1 / 60);
    actor.settle();
    expect(actor.wearing).toEqual({ stage: 3, growth: 0 });
    expect(actor.busy).toBe(false);
  });
  it("burns lower in a bad time, stays the same body, and comes back", () => {
    const actor = new Actor();
    actor.become(2, 0.5);
    actor.settle();
    const { look, power } = actor.frame({} as Ink);
    actor.mood = "dormant";
    for (let i = 0; i < 60 * 6; i++) actor.step(1 / 60);
    const quiet = actor.frame({} as Ink);
    expect(quiet.power).toBeLessThan(power * 0.75);
    expect(quiet.look.build).toBe(look.build);
    actor.mood = "awake";
    for (let i = 0; i < 60 * 6; i++) actor.step(1 / 60);
    expect(actor.frame({} as Ink).power).toBeGreaterThan(quiet.power);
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
  const read = (avatar: unknown) => readProfile({ ...defaultProfile(now), avatar }, now).avatar;
  it("is only what the player chose, and older records get the start", () => {
    const { avatar: _, ...older } = defaultProfile(now);
    expect(readProfile({ ...older, name: "Alon" }, now)).toMatchObject({ name: "Alon", avatar: choice() });
    const { avatar: __, ...rules } = player("2026-12-01").settings;
    expect(readSettings(rules, "2026-12-01", now).avatar).toEqual({ show: "everywhere", effects: "auto" });
  });
  it("is checked when it comes from a file", () => {
    expect(read({ stage: 3, stance: "guard", color: "light", emote: "kick" })).toEqual({ stage: 3, stance: "guard", color: "light", emote: "kick" });
    expect(read({ stage: 99, stance: "handstand", color: "plaid", emote: "wave" })).toEqual(choice());
    expect(read("crown")).toEqual(choice());
    const settings = player("2026-12-01").settings;
    expect(readSettings({ ...settings, avatar: { show: "sometimes", effects: "light" } }, "2026-12-01", now).avatar).toEqual({ show: "everywhere", effects: "light" });
  });
  it("still understands the seven forms of the first avatar", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((form) => read({ form, stance: "form", emote: null }).stage)).toEqual([0, 1, 1, 2, 2, 3, 4]);
    expect(read({ form: null, stance: "guard", emote: "flow" })).toEqual(choice({ stance: "guard", emote: "flow" }));
  });
});
