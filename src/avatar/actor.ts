import { auraAt, chill, exalt, VIOLET, type Aura } from "./aura.ts";
import type { Tones } from "./body.ts";
import { Cloth, STEP } from "./cloth.ts";
import { breakLine, type Bolt, type Halo, type Ribbon, type Shock, type Spark, type Trail } from "./energy.ts";
import type { Ink } from "./ink.ts";
import { lookAt, type Look } from "./looks.ts";
import { clamp, drift, mix, smooth, TAU, type Point } from "./math.ts";
import { CALM, CROUCH, IDLES, isIdle, MOVES, poseAt, STANCES, trackOf, type Cue, type Move, type MoveName, type Source, type StanceName, type Track } from "./moves.ts";
import type { Frame } from "./painter.ts";
import { blendPose, pose, type Pose } from "./pose.ts";
import { SHOULDER, solve, type Skeleton } from "./rig.ts";

export type Mood = "awake" | "resting" | "dormant" | "frozen";

/** How strongly the aura burns in each mood, and how fast its clock runs. */
const FIRE: Record<Mood, number> = { awake: 1, resting: 0.82, dormant: 0.36, frozen: 0.7 };
const PACE: Record<Mood, number> = { awake: 1, resting: 0.8, dormant: 0.6, frozen: 0.3 };
const MOST_SPARKS = 44;
const MOST_RIBBONS = 5;
/** The longest a hand is followed, in points. */
const LONGEST = 40;

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const spread = (much: number): number => (Math.random() - 0.5) * 2 * much;
const range = (from: number, until: number): number => from + Math.random() * (until - from);

/** The living part: it breathes, shifts its weight, performs, and keeps cloth, light and lightning going. */
export class Actor {
  time = Math.random() * 60;
  mood: Mood = "awake";
  /** Small movements it makes by itself. */
  lively = true;
  /** Embers, ribbons, lightning and shaking. Off when the player wants less. */
  sparkling = true;

  /** How much of the level is done. The windows follow it at their own pace. */
  private share = 0;
  private shareTo = 0;
  /** Every window lights up before a new level begins. */
  private filling = false;

  private stage = 0;
  private growth = 0;
  private look: Look = lookAt(0);
  private palette: Tones[] = VIOLET;
  private aura: Aura = auraAt(0);
  /** The aura as it burns now: colder in a bad time, and brighter for a moment of glory. */
  private burning: Aura = this.aura;
  private tinted = "";
  private cold = 0;
  private coldIs: "dormant" | "frozen" = "dormant";
  private coming: [number, number] | null = null;
  private stance: StanceName = "form";

  private standing: Pose = pose(this.look.stance);
  private current: Pose = this.standing;
  private from: Pose | null = null;
  private fade = 0;
  private fadeLength = 0.4;
  /** Without a name it is only on its way from one stance to another. */
  private move: { name: MoveName | null; track: Track; cues: Cue[]; at: number } | null = null;
  /** The moment of a move that a picture shows. */
  private held: { name: MoveName; at: number } | null = null;
  private queue: MoveName[] = [];
  private nextIdle = 5;
  private lastIdle: MoveName | null = null;
  /** A look to one side that leaves the rest of the pose alone. */
  private glance = { at: -9, side: 0 };

  private breath = 0;
  private effort = 0;
  private blink = 3;
  private fire = 1;
  private surge = 0;
  private clock = Math.random() * 40;
  private bones: Skeleton = solve(this.current);
  private seen: Pose = this.current;
  private readonly cloth = new Cloth();
  private owed = 0;
  private quake = 0;
  private sparks: Spark[] = [];
  private shocks: Shock[] = [];
  private ribbons: Ribbon[] = [];
  private halos: Halo[] = [];
  private bolts: Bolt[] = [];
  private readonly trails: Trail[] = [[], [], [], []];
  private nextRibbon = 1.2;
  private nextSurge = 14;
  private spare = 0;

  constructor() {
    this.settle();
  }

  /** The look for a point of the climb. With a move that has a moment for it, the change waits until then. */
  become(stage: number, growth: number, later = false): void {
    if (later) {
      this.coming = [stage, growth];
      return;
    }
    if (stage === this.stage && growth === this.growth && !this.coming) return;
    this.coming = null;
    this.stage = stage;
    this.growth = growth;
    this.look = lookAt(stage, growth);
    this.dye(this.palette);
    this.stand(this.stance);
  }

  /** Other colors for the same aura. */
  dye(palette: Tones[]): void {
    this.palette = palette;
    this.aura = auraAt(this.stage, this.growth, palette);
    this.tinted = "";
  }

  /** Changes how it stands. Resting and waiting out a penalty are done sitting down. */
  stand(stance: StanceName): void {
    const calm = CALM.includes(stance) || CALM.includes(this.stance);
    const other = stance !== this.stance;
    this.stance = stance;
    this.standing = pose({ ...this.look.stance, ...STANCES[stance] } as Partial<Pose>);
    if (this.move?.name) this.move.track = trackOf(MOVES[this.move.name], pose(this.look.stance));
    else if (calm && other) this.change();
    else this.blendFrom(0.7);
  }

  /** Sits down or gets up, by way of a crouch. */
  private change(): void {
    const middle = pose({ ...this.look.stance, ...CROUCH });
    this.from = null;
    this.move = { name: null, track: { times: [0, 0.8, 1.7], poses: [this.current, middle, this.standing], glides: [0, 0.6, 0], length: 1.7 }, cues: [], at: 0 };
  }

  /** The level moved on. A new level starts with dark windows. */
  aim(share: number, atOnce = false): void {
    if (share < this.shareTo && !this.filling) this.share = 0;
    this.shareTo = share;
    if (atOnce) this.share = share;
  }

  get wearing(): { stage: number; growth: number } {
    return { stage: this.stage, growth: this.growth };
  }
  /** Doing something that was asked for, and not one of its own small movements. */
  get busy(): boolean {
    const name = this.move?.name;
    return this.queue.length > 0 || (Boolean(name) && !isIdle(name!));
  }
  get idle(): boolean {
    return this.move === null && this.queue.length === 0 && this.stance === "form" && this.mood === "awake";
  }
  /** Whether anything still needs sixty frames a second. */
  get quick(): boolean {
    return this.move !== null || this.from !== null || this.surge > 0.25 || this.shocks.length > 0 || this.halos.length > 0;
  }

  play(name: MoveName, after = false): void {
    if (after && this.busy) {
      if (this.queue.length < 3 && this.queue.at(-1) !== name) this.queue.push(name);
      return;
    }
    this.queue = [];
    this.begin(name);
  }

  private begin(name: MoveName): void {
    const move: Move = MOVES[name];
    this.filling = name === "ascend";
    this.blendFrom(this.current.sit > 0.5 || name === "wake" ? 0.7 : 0.3);
    this.move = { name, track: trackOf(move, pose(this.look.stance)), cues: [...(move.cues ?? [])].sort((a, b) => a.at - b.at), at: 0 };
  }

  private blendFrom(length: number): void {
    this.from = this.current;
    this.fade = 0;
    this.fadeLength = length;
  }

  /** Puts everything at rest at once: for the first frame, and for players who want no motion. */
  settle(): void {
    this.move = this.held = null;
    this.queue = [];
    this.from = null;
    this.surge = this.quake = 0;
    this.fire = FIRE[this.mood];
    this.sparks = [];
    this.shocks = [];
    this.ribbons = [];
    this.halos = [];
    this.bolts = [];
    for (const trail of this.trails) trail.length = 0;
    if (this.coming) this.become(...this.coming);
    this.move = null;
    this.from = null;
    this.cold = this.mood === "dormant" || this.mood === "frozen" ? 1 : 0;
    if (this.cold) this.coldIs = this.mood as "dormant" | "frozen";
    this.share = this.shareTo;
    this.show(this.standing);
  }

  /** Holds one pose without any motion, for pictures and for players who want stillness. */
  freeze(name: MoveName | null): void {
    this.settle();
    if (!name) return;
    const move: Move = MOVES[name];
    this.held = { name, at: move.peak ?? move.length / 2 };
    this.show(poseAt(trackOf(move, pose(this.look.stance)), this.held.at));
  }

  /** Only the fire goes on. For pictures, where the body holds still. */
  burn(passed: number): void {
    this.clock += passed;
  }

  private show(held: Pose): void {
    this.current = this.seen = held;
    this.bones = solve(held, this.look.build);
    for (let i = 0; i < 5; i++) this.cloth.step(this.bones, held, this.look, this.time, true);
  }

  flare(much: number): void {
    this.surge = Math.max(this.surge, much);
  }

  /* ------------------------------------------------------------------ what it throws into the air */

  private place(from: Source): Point {
    const { nearArm, farArm, farLeg } = this.bones;
    if (from === "ground") return [spread(36), -2 - Math.random() * 5];
    if (from === "foot") return farLeg.end;
    if (from === "both") return Math.random() < 0.5 ? nearArm.end : farArm.end;
    return from === "near" ? nearArm.end : farArm.end;
  }

  private cue(cue: Cue): void {
    if (cue.do === "flare") this.flare(cue.much);
    else if (cue.do === "shock") this.shocks.push({ age: 0, strength: cue.much });
    else if (cue.do === "become") {
      if (this.coming) this.become(...this.coming);
      if (this.filling) this.share = 0;
      this.filling = false;
    } else if (!this.sparkling) return;
    else if (cue.do === "shake") this.quake = Math.max(this.quake, cue.much);
    else if (cue.do === "ribbon") for (let i = 0; i < cue.count; i++) this.addRibbon(i * -0.24);
    else if (cue.do === "halo") for (let i = 0; i < cue.count; i++) this.halos.push({ age: i * -0.26, life: 1.5, wide: 50 + i * 4 });
    else if (cue.do === "bolt") {
      if (this.aura.bolts > 0 || cue.always) for (let i = 0; i < cue.count; i++) this.strike(cue.from);
    } else if (cue.do === "gather") for (let i = 0; i < cue.count; i++) this.gather(cue.from);
    else this.burst(cue.from, cue.count);
  }

  private burst(from: Source, count: number): void {
    for (let i = 0; i < count && this.sparks.length < MOST_SPARKS + 24; i++) {
      const [x, y] = this.place(from);
      const slope = Math.random() * TAU;
      const speed = range(20, 96);
      const low = from === "ground";
      this.sparks.push({
        x: x + spread(3), y: y + spread(3), vx: Math.cos(slope) * speed * (low ? 0.6 : 1), vy: Math.sin(slope) * speed * 0.7 - (low ? 84 : 24),
        size: 0.7 + Math.random() ** 2 * 1.9, age: 0, life: range(0.5, 1.4), phase: Math.random() * 6, home: false, hot: Math.random() < 0.35,
      });
    }
  }

  /** Light from all around that is on its way into the body, or into a hand. */
  private gather(into: "near" | undefined): void {
    if (this.sparks.length >= MOST_SPARKS + 24) return;
    const slope = Math.random() * TAU;
    const far = into ? range(26, 52) : range(66, 112);
    const [x, y] = into ? this.bones.nearArm.end : this.bones.body(0, SHOULDER - 10);
    const at: Point = [x + Math.cos(slope) * far, Math.min(-3, y + Math.sin(slope) * far * 0.9 + (into ? 0 : 20))];
    this.sparks.push({ x: at[0], y: at[1], vx: -Math.sin(slope) * 70, vy: Math.cos(slope) * 50, size: 0.8 + Math.random() * 1.2, age: -Math.random() * 0.4, life: 1.5, phase: into ? 1 : 0, home: true, hot: Math.random() < 0.3 });
  }

  private addRibbon(age = 0): void {
    if (this.ribbons.length >= MOST_RIBBONS) return;
    this.ribbons.push({ age, life: range(2.1, 3), phase: Math.random() * TAU, spin: Math.random() < 0.5 ? 1 : -1, wide: range(34, 48) });
  }

  /** Lightning over the body, down to the ground, or out of a hand. */
  private strike(from?: "near" | "far" | "both"): void {
    if (this.bolts.length > 7) return;
    const { nearArm, farArm, nearLeg, farLeg, head, body } = this.bones;
    const near = (point: Point, much: number): Point => [point[0] + spread(much), point[1] + spread(much)];
    let [a, b]: [Point, Point] = [near(body(0, 30), 16), [0, 0]];
    const kind = Math.random();
    if (from) {
      const hand = from === "near" || (from === "both" && Math.random() < 0.5) ? nearArm.end : farArm.end;
      const slope = range(-0.2, 1.2) * Math.PI;
      a = hand;
      b = [hand[0] + Math.cos(slope) * range(20, 38), Math.min(0, hand[1] + Math.sin(slope) * range(20, 38))];
    } else if (kind < 0.36) {
      // Along the outline, from one end of a limb to the other.
      const limb = pick([nearArm, farArm, nearLeg, farLeg]);
      const side = limb === nearArm || limb === nearLeg ? -1 : 1;
      a = [limb.start[0] + side * range(8, 20), limb.start[1] + spread(8)];
      b = [limb.end[0] + side * range(6, 20), limb.end[1] + spread(8)];
    } else if (kind < 0.7) {
      const hand = pick([nearArm.end, farArm.end]);
      a = near(hand, 5);
      b = [hand[0] + spread(34) + Math.sign(hand[0]) * 14, range(-5, 3)];
    } else {
      a = near(pick([head, nearArm.start, farArm.start]), 9);
      b = [a[0] + Math.sign(a[0] || 1) * range(24, 56), a[1] - range(4, 48)];
    }
    const points = breakLine(a, b, 0.5);
    const fork = points[Math.floor(points.length * range(0.35, 0.6))]!;
    const branch = Math.random() < 0.6 ? breakLine(fork, [mix(fork[0], b[0], 0.6) + spread(26), mix(fork[1], b[1], 0.5) + spread(26)], 0.5) : null;
    this.bolts.push({ points, branch, age: 0, life: range(0.16, 0.3), front: Math.random() < 0.55 });
  }

  /** The energy breaks out by itself, the more often the further it has come. */
  private erupt(): void {
    this.flare(range(0.45, 0.75));
    if (!this.sparkling) return;
    this.addRibbon();
    this.burst("ground", 6);
    if (this.aura.ring > 0) this.shocks.push({ age: 0, strength: 0.5 });
    if (this.aura.bolts > 0.3) for (let i = 0; i < 3; i++) this.strike();
  }

  /* ------------------------------------------------------------------ one moment further */

  step(passed: number): void {
    this.time += passed;
    this.clock += passed * PACE[this.mood] * (1 + Math.min(1, this.surge) * 0.5);
    const wanted = this.act(passed);
    this.breathe(wanted, passed);

    this.owed = Math.min(this.owed + passed, STEP * 5);
    while (this.owed >= STEP * 0.98) {
      this.owed -= STEP;
      this.cloth.step(this.bones, this.seen, this.look, this.time - this.owed);
    }

    this.fire += (FIRE[this.mood] - this.fire) * Math.min(1, passed * 1.6);
    this.surge *= Math.exp(-passed * 1.3);
    this.quake *= Math.exp(-passed * 5.5);
    const bad = this.mood === "dormant" || this.mood === "frozen";
    if (bad) this.coldIs = this.mood as "dormant" | "frozen";
    this.cold = clamp(this.cold + passed * (bad ? 0.5 : -0.7));
    for (const shock of this.shocks) shock.age += passed / 0.95;
    if (this.shocks.length) this.shocks = this.shocks.filter((shock) => shock.age < 1);
    this.trace();
    if (this.sparkling) this.smoulder(passed);
  }

  /** Where the body wants to be now. */
  private act(passed: number): Pose {
    const { time } = this;
    let wanted = this.standing;
    if (this.move) {
      const { track, cues } = this.move;
      const at = (this.move.at += passed);
      while (cues.length && cues[0]!.at <= at) this.cue(cues.shift()!);
      wanted = poseAt(track, at);
      if (at >= track.length) {
        this.current = wanted;
        const named = this.move.name !== null;
        this.move = null;
        const next = this.queue.shift();
        if (next) this.begin(next);
        else if (named && CALM.includes(this.stance)) this.change();
        else if (named) this.blendFrom(0.7);
        this.nextIdle = time + this.pause();
        if (!this.move) wanted = this.standing;
      }
    } else if (this.lively && time > this.nextIdle) {
      this.nextIdle = time + this.pause() + 3;
      // Sitting still is the point of sitting.
      if (this.stance === "form" && this.mood === "awake") {
        this.lastIdle = pick(IDLES[this.stage]!.filter((name) => name !== this.lastIdle));
        this.begin(this.lastIdle);
      } else if (!CALM.includes(this.stance) && this.mood !== "dormant") this.glance = { at: time, side: Math.random() < 0.5 ? -0.9 : 0.5 };
    }
    if (this.from) {
      this.fade += passed / this.fadeLength;
      if (this.fade >= 1) this.from = null;
      else wanted = blendPose(this.from, wanted, smooth(this.fade));
    }
    this.current = wanted;
    this.share += ((this.filling ? 1 : this.shareTo) - this.share) * Math.min(1, passed * (this.filling ? 5 : 2.6));
    return wanted;
  }

  /** The time until it moves by itself again. A beginner is reserved. */
  private pause(): number {
    return range(5.5, 11) * mix(1.35, 0.8, this.stage / 4);
  }

  /** Breath and balance, on top of everything. */
  private breathe(wanted: Pose, passed: number): void {
    const { time } = this;
    const working = this.move?.name && !isIdle(this.move.name) ? 1 : 0;
    this.effort = clamp(this.effort + passed * (working ? 0.17 : -0.13));
    this.breath += passed * (1.3 + this.effort * 1.6) * (CALM.includes(this.stance) ? 0.72 : 1);
    // In is quicker than out.
    const air = Math.sin(this.breath + 0.35 * Math.sin(this.breath)) * (1 + this.effort * 0.7);
    const loose = working ? 0.3 : 1;
    const seated = wanted.sit > 0.5;
    const sway = seated ? 0.2 : loose;
    const body = { ...wanted };
    body.air = clamp(body.air + (0.5 + 0.5 * air) * (0.55 + this.effort * 0.3), 0, 1.3);
    body.hipY += air * 0.42 * (seated ? 0.3 : 1);
    body.shrug += air * 1.15;
    body.bend -= air * 0.008;
    body.nearY -= air * 0.95;
    body.farY -= air * 0.9;
    body.nearX -= air * 0.6;
    body.farX += air * 0.6;
    body.hipX += drift(time * 0.42, 1) * 1.7 * sway;
    body.lean += drift(time * 0.36, 2) * 0.012 * loose;
    const looking = clamp((time - this.glance.at) / 3.2);
    body.turn += drift(time * 0.24, 3) * 0.14 * loose + Math.sin(looking * Math.PI) ** 0.6 * this.glance.side * (looking < 1 ? 1 : 0);
    body.nod += drift(time * 0.29, 4) * 0.24 * loose;
    body.nearX += drift(time * 0.5, 5) * 1.1 * loose;
    body.farX += drift(time * 0.47, 6) * 1.1 * loose;
    body.nearOpen = clamp(body.nearOpen + drift(time * 0.55, 7) * 0.12 * loose);
    body.farOpen = clamp(body.farOpen + drift(time * 0.52, 8) * 0.12 * loose);
    // Who has come far does not quite touch the ground while meditating.
    if (seated && wanted.up < 0.5) body.rise += this.look.lift * 9 + Math.sin(time * 0.8) * 1.9 * this.look.lift;
    this.blink -= passed;
    if (this.blink < 0) this.blink = range(2.8, 7.3);
    if (this.blink < 0.16) body.eyes *= Math.abs(this.blink - 0.08) / 0.08;
    this.seen = body;
    this.bones = solve(body, this.look.build);
  }

  /** Follows hands and feet, so that the fast ones leave light behind. */
  private trace(): void {
    const { nearArm, farArm, farLeg, nearLeg } = this.bones;
    const { time } = this;
    [nearArm, farArm, farLeg, nearLeg].forEach(({ joint, end }, i) => {
      const trail = this.trails[i]!;
      // From the knuckles, or from the tip of the foot.
      const long = Math.hypot(end[0] - joint[0], end[1] - joint[1]) || 1;
      const x = end[0] + ((end[0] - joint[0]) / long) * 5;
      const y = end[1] + ((end[1] - joint[1]) / long) * 5;
      const before = trail[0];
      const speed = before && time > before.at ? Math.hypot(x - before.x, y - before.y) / (time - before.at) : 0;
      const fast = this.sparkling && this.move ? clamp((speed - 110) / 300) : 0;
      if (!fast && !trail.some((point) => point.fast > 0)) trail.length = 0;
      trail.unshift({ x, y, at: time, fast: before ? mix(before.fast, fast, 0.6) : 0 });
      while (trail.length > 2 && (time - trail.at(-1)!.at > this.aura.trails || trail.length > LONGEST)) trail.pop();
    });
  }

  private smoulder(passed: number): void {
    const { aura, mood } = this;
    const power = this.fire + this.surge;
    this.spare += aura.embers * power * passed;
    while (this.spare >= 1) {
      this.spare--;
      if (this.sparks.length >= MOST_SPARKS) continue;
      const strand = pick([this.cloth.nearSide, this.cloth.farSide]);
      const [x, y] = Math.random() < 0.35 ? strand.at(strand.count - 1) : [spread(aura.great > 0.3 ? 54 : 34), -Math.random() * 130];
      this.sparks.push({
        x: x + spread(4), y: y + spread(4), vx: spread(6), vy: -range(12, 42), size: 0.5 + Math.random() ** 2 * 1.5, age: 0, life: range(1.4, 3.2), phase: Math.random() * TAU,
        home: false, hot: Math.random() < (aura.great > 0.3 ? 0.4 : 0.12),
      });
    }
    const heart = this.bones.body(0, SHOULDER - 8);
    const hand = this.bones.nearArm.end;
    for (const spark of this.sparks) {
      spark.age += passed;
      if (spark.home) {
        if (spark.age < 0) continue;
        const [hx, hy] = spark.phase ? hand : heart;
        const [dx, dy] = [hx - spark.x, hy - spark.y];
        const far = Math.hypot(dx, dy) || 1;
        // First around it, then straight in.
        const share = spark.age / spark.life;
        const speed = 40 + 420 * share * share;
        const pull = Math.min(1, passed * 7);
        spark.vx += ((dx / far) * speed + (-dy / far) * 70 * (1 - share) - spark.vx) * pull;
        spark.vy += ((dy / far) * speed + (dx / far) * 70 * (1 - share) - spark.vy) * pull;
        if (far < 9) {
          spark.age = spark.life;
          this.surge = Math.min(1.2, this.surge + 0.035);
        }
      } else {
        spark.vx += Math.sin(spark.age * 3.4 + spark.phase) * 26 * passed;
        spark.vx *= 1 - 1.4 * passed;
        spark.vy += (-24 - 12 * aura.crisp - spark.vy) * 1.6 * passed;
      }
      spark.x += spark.vx * passed;
      spark.y += spark.vy * passed;
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((spark) => spark.age < spark.life);

    for (const ribbon of this.ribbons) ribbon.age += passed;
    if (this.ribbons.length) this.ribbons = this.ribbons.filter((ribbon) => ribbon.age < ribbon.life);
    for (const halo of this.halos) halo.age += passed;
    if (this.halos.length) this.halos = this.halos.filter((halo) => halo.age < halo.life);
    for (const bolt of this.bolts) bolt.age += passed;
    if (this.bolts.length) this.bolts = this.bolts.filter((bolt) => bolt.age < bolt.life);
    if (mood === "dormant") return;
    this.nextRibbon -= passed * aura.ribbons * mix(0.7, 1.6, clamp(power - 0.6));
    if (this.nextRibbon < 0) {
      this.nextRibbon = range(4, 8);
      this.addRibbon();
    }
    if (mood === "frozen") return;
    if (Math.random() < aura.bolts * power * passed) this.strike();
    if (aura.surges <= 0 || this.busy) return;
    this.nextSurge -= passed;
    if (this.nextSurge > 0) return;
    this.nextSurge = (60 / aura.surges) * range(0.65, 1.35);
    this.erupt();
  }

  /* ------------------------------------------------------------------ what the painter needs */

  /** The colors of this moment. They only change in small steps, because the painter prepares its light for each. */
  private tint(glory: number): Aura {
    const [cold, warm] = [Math.round(this.cold * 12), Math.round(glory * 10)];
    const key = `${this.coldIs} ${cold} ${warm}`;
    if (key !== this.tinted) {
      this.tinted = key;
      const tones = exalt(chill(this.aura.tones, this.coldIs, cold / 12), warm / 10);
      this.burning = cold || warm ? { ...this.aura, tones } : this.aura;
    }
    return this.burning;
  }

  frame(ink: Ink): Frame {
    const { move, held, time, quake } = this;
    const name = move ? move.name : held?.name;
    const acting: Move | null = name ? MOVES[name] : null;
    const at = move?.at ?? held?.at ?? 0;
    const glory = clamp(acting?.glory?.(at) ?? 0);
    const extra = acting?.power?.(at) ?? 0;
    return {
      time,
      clock: this.clock,
      bones: this.bones,
      pose: this.seen,
      look: glory > 0 ? { ...this.look, marks: Math.max(this.look.marks, glory), crown: Math.max(this.look.crown, glory) } : this.look,
      cloth: this.cloth,
      ink,
      aura: this.tint(glory),
      power: Math.max(0.08, this.fire + extra + this.surge * (this.mood === "dormant" ? 0.5 : 1)),
      share: this.share,
      flash: move ? (acting?.flash?.(at) ?? 0) : 0,
      pillar: acting?.pillar?.(at) ?? 0,
      rose: acting?.rose?.(at) ?? 0,
      glory,
      shake: quake > 0.02 ? [Math.sin(time * 71) * quake * 2.2, Math.sin(time * 57 + 1) * quake * 1.7] : [0, 0],
      sparks: this.sparks,
      shocks: this.shocks,
      ribbons: this.ribbons,
      halos: this.halos,
      bolts: this.bolts,
      trails: this.trails,
    };
  }
}
