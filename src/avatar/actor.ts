import { auraAt, type Aura } from "./aura.ts";
import { Cloth, STEP } from "./cloth.ts";
import { formAt, type Form } from "./forms.ts";
import type { Ink } from "./ink.ts";
import { clamp, drift, smooth, type Point } from "./math.ts";
import { CALM, CROUCH, MOVES, poseAt, STANCES, trackOf, type Cue, type Move, type MoveName, type StanceName, type Track } from "./moves.ts";
import type { Frame, Shock, Spark, Wisp } from "./painter.ts";
import { blendPose, pose, type Pose } from "./pose.ts";
import { solve, type Skeleton } from "./rig.ts";

export type Mood = "awake" | "resting" | "dormant" | "frozen";

/** How strongly the aura burns in each mood. */
const FIRE: Record<Mood, number> = { awake: 1, resting: 0.8, dormant: 0.3, frozen: 0.62 };
const MOST_SPARKS = 30;
const MOST_WISPS = 4;
const FIDGETS: MoveName[] = ["glance", "viewer", "shoulders", "fist", "shift", "fold"];

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const spread = (much: number): number => (Math.random() - 0.5) * 2 * much;

/** The living part: it breathes, shifts its weight, performs, and keeps cloth, sparks and light going. */
export class Actor {
  time = Math.random() * 60;
  mood: Mood = "awake";
  /** Small movements it makes by itself. */
  lively = true;
  /** Embers, wisps and stones. Off when the player wants less. */
  sparkling = true;

  /** How much of the level is done. The windows follow it at their own pace. */
  private share = 0;
  private shareTo = 0;
  /** Every window lights up before a new level begins. */
  private filling = false;

  private index = 0;
  private growth = 0;
  private form: Form = formAt(0);
  private aura: Aura = auraAt(0);
  private coming: [number, number] | null = null;
  private stance: StanceName = "form";

  private standing: Pose = pose(this.form.stance);
  private current: Pose = this.standing;
  private from: Pose | null = null;
  private fade = 0;
  private fadeLength = 0.4;
  /** Without a name it is only on its way from one stance to another. */
  private move: { name: MoveName | null; track: Track; cues: Cue[]; at: number } | null = null;
  private queue: MoveName[] = [];
  private nextFidget = 7;
  /** A look to one side that leaves the rest of the pose alone. */
  private look = { at: -9, side: 0 };

  private breath = 0;
  private effort = 0;
  private blink = 3;
  private fire = 1;
  private surge = 0;
  private bones: Skeleton = solve(this.current);
  private seen: Pose = this.current;
  private readonly cloth = new Cloth();
  private owed = 0;
  private sparks: Spark[] = [];
  private shocks: Shock[] = [];
  private wisps: Wisp[] = [];
  private nextWisp = 1.5;
  private spare = 0;

  constructor() {
    this.settle();
  }

  /** The form for a point of the climb. With a move that has a moment for it, the change waits until then. */
  become(index: number, growth: number, later = false): void {
    if (later) {
      this.coming = [index, growth];
      return;
    }
    if (index === this.index && growth === this.growth && !this.coming) return;
    this.coming = null;
    this.index = index;
    this.growth = growth;
    this.form = formAt(index, growth);
    this.aura = auraAt(index, growth);
    this.stand(this.stance);
  }

  /** Changes how it stands. Resting and waiting out a penalty are done sitting down. */
  stand(stance: StanceName): void {
    const calm = CALM.includes(stance) || CALM.includes(this.stance);
    const other = stance !== this.stance;
    this.stance = stance;
    this.standing = pose({ ...this.form.stance, ...STANCES[stance] } as Partial<Pose>);
    if (this.move?.name) this.move.track = trackOf(MOVES[this.move.name], pose(this.form.stance));
    else if (calm && other) this.change();
    else this.blendFrom(0.7);
  }

  /** Sits down or gets up, by way of a crouch. */
  private change(): void {
    const middle = pose({ ...this.form.stance, ...CROUCH });
    this.from = null;
    this.move = { name: null, track: { times: [0, 0.8, 1.7], poses: [this.current, middle, this.standing], glides: [0, 0.6, 0], length: 1.7 }, cues: [], at: 0 };
  }

  /** The level moved on. A new level starts with dark windows. */
  aim(share: number, atOnce = false): void {
    if (share < this.shareTo && !this.filling) this.share = 0;
    this.shareTo = share;
    if (atOnce) this.share = share;
  }

  get wearing(): { form: number; growth: number } {
    return { form: this.index, growth: this.growth };
  }
  /** Doing something that was asked for, and not one of its own small movements. */
  get busy(): boolean {
    const name = this.move?.name;
    return this.queue.length > 0 || (Boolean(name) && !FIDGETS.includes(name!));
  }
  get idle(): boolean {
    return this.move === null && this.queue.length === 0 && this.stance === "form" && this.mood === "awake";
  }
  /** Whether anything still needs sixty frames a second. */
  get quick(): boolean {
    return this.move !== null || this.from !== null || this.surge > 0.25 || this.shocks.length > 0;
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
    this.blendFrom(this.current.sit > 0.5 || name === "wake" ? 0.7 : 0.35);
    this.move = { name, track: trackOf(move, pose(this.form.stance)), cues: [...(move.cues ?? [])].sort((a, b) => a.at - b.at), at: 0 };
  }

  private blendFrom(length: number): void {
    this.from = this.current;
    this.fade = 0;
    this.fadeLength = length;
  }

  /** Puts everything at rest at once: for the first frame, and for players who want no motion. */
  settle(): void {
    this.move = null;
    this.queue = [];
    this.from = null;
    this.surge = 0;
    this.fire = FIRE[this.mood];
    this.sparks = [];
    this.shocks = [];
    this.wisps = [];
    if (this.coming) this.become(...this.coming);
    this.move = null;
    this.from = null;
    this.share = this.shareTo;
    this.show(this.standing);
  }

  /** Holds one pose without any motion, for pictures and for players who want stillness. */
  freeze(name: MoveName | null): void {
    this.settle();
    if (!name) return;
    const move: Move = MOVES[name];
    this.show(poseAt(trackOf(move, pose(this.form.stance)), move.peak ?? move.length / 2));
  }

  private show(held: Pose): void {
    this.current = this.seen = held;
    this.bones = solve(held);
    for (let i = 0; i < 4; i++) this.cloth.step(this.bones, held, this.form, this.time, true);
  }

  flare(much: number): void {
    this.surge = Math.max(this.surge, much);
  }

  private place(from: "near" | "far" | "foot" | "both" | "ground"): Point {
    const { nearArm, farArm, farLeg } = this.bones;
    if (from === "ground") return [spread(34), -2 - Math.random() * 5];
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
    else if (cue.do === "wisp") for (let i = 0; i < cue.count; i++) this.addWisp(i * -0.28);
    else {
      for (let i = 0; i < cue.count && this.sparks.length < MOST_SPARKS + 20; i++) {
        const [x, y] = this.place(cue.from);
        const slope = Math.random() * Math.PI * 2;
        const speed = 18 + Math.random() * 62;
        const up = cue.from === "ground" ? 70 : 22;
        this.sparks.push({ x: x + spread(3), y: y + spread(3), vx: Math.cos(slope) * speed * (cue.from === "ground" ? 0.4 : 1), vy: Math.sin(slope) * speed * 0.7 - up, size: 0.6 + Math.random() ** 2 * 1.5, age: 0, life: 0.6 + Math.random() * 0.9, phase: Math.random() * 6 });
      }
    }
  }

  private addWisp(age = 0): void {
    if (this.wisps.length >= MOST_WISPS) return;
    this.wisps.push({ age, life: 2.7 + Math.random() * 0.8, phase: Math.random() * 6.3, spin: Math.random() < 0.5 ? 1 : -1, wide: 31 + Math.random() * 12 });
  }

  step(passed: number): void {
    this.time += passed;
    const { time } = this;

    /* ---------------- where the body wants to be */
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
        this.nextFidget = time + 9 + Math.random() * 10;
        if (!this.move) wanted = this.standing;
      }
    } else if (this.lively && time > this.nextFidget) {
      this.nextFidget = time + 12 + Math.random() * 14;
      // Sitting still is the point of sitting.
      if (this.stance === "form" && this.mood === "awake") this.begin(pick(FIDGETS));
      else if (!CALM.includes(this.stance) && this.mood !== "dormant") this.look = { at: time, side: Math.random() < 0.5 ? -0.9 : 0.5 };
    }
    if (this.from) {
      this.fade += passed / this.fadeLength;
      if (this.fade >= 1) this.from = null;
      else wanted = blendPose(this.from, wanted, smooth(this.fade));
    }
    this.current = wanted;
    this.share += ((this.filling ? 1 : this.shareTo) - this.share) * Math.min(1, passed * (this.filling ? 5 : 2.6));

    /* ---------------- breath and balance, on top of everything */
    const working = this.move?.name && !FIDGETS.includes(this.move.name) ? 1 : 0;
    this.effort = clamp(this.effort + passed * (working ? 0.16 : -0.14));
    this.breath += passed * (1.25 + this.effort * 1.5) * (CALM.includes(this.stance) ? 0.72 : 1);
    const air = Math.sin(this.breath) * (1 + this.effort * 0.7);
    const loose = working ? 0.35 : 1;
    const seated = wanted.sit > 0.5;
    const sway = seated ? 0.2 : loose;
    const body = { ...wanted };
    body.hipY += air * 0.38 * (seated ? 0.3 : 1);
    body.shrug += air * 0.85;
    body.bend -= air * 0.006;
    body.nearY -= air * 0.75;
    body.farY -= air * 0.7;
    body.nearX -= air * 0.35;
    body.farX += air * 0.35;
    body.hipX += drift(time * 0.42, 1) * 1.15 * sway;
    body.lean += drift(time * 0.36, 2) * 0.009 * loose;
    const looking = clamp((time - this.look.at) / 3.2);
    body.turn += drift(time * 0.24, 3) * 0.12 * loose + Math.sin(looking * Math.PI) ** 0.6 * this.look.side * (looking < 1 ? 1 : 0);
    body.nod += drift(time * 0.29, 4) * 0.22 * loose;
    body.nearX += drift(time * 0.5, 5) * 0.8 * loose;
    body.farX += drift(time * 0.47, 6) * 0.8 * loose;
    body.nearOpen = clamp(body.nearOpen + drift(time * 0.55, 7) * 0.1 * loose);
    body.farOpen = clamp(body.farOpen + drift(time * 0.52, 8) * 0.1 * loose);
    // Someone who has come far does not quite touch the ground while meditating.
    if (seated && wanted.up < 0.5) body.rise += this.form.lift * 7 + Math.sin(time * 0.8) * 1.6 * this.form.lift;
    this.blink -= passed;
    if (this.blink < 0) this.blink = 2.8 + Math.random() * 4.5;
    if (this.blink < 0.16) body.eyes *= Math.abs(this.blink - 0.08) / 0.08;
    this.seen = body;
    this.bones = solve(body);

    this.owed = Math.min(this.owed + passed, STEP * 5);
    while (this.owed >= STEP * 0.98) {
      this.owed -= STEP;
      this.cloth.step(this.bones, body, this.form, time - this.owed);
    }

    /* ---------------- fire */
    this.fire += (FIRE[this.mood] - this.fire) * Math.min(1, passed * 1.6);
    this.surge *= Math.exp(-passed * 1.35);
    for (const shock of this.shocks) shock.age += passed / 0.95;
    this.shocks = this.shocks.filter((shock) => shock.age < 1);
    if (this.sparkling) this.smoulder(passed);
  }

  private smoulder(passed: number): void {
    const power = this.fire + this.surge;
    this.spare += this.aura.embers * power * passed;
    while (this.spare >= 1) {
      this.spare--;
      if (this.sparks.length >= MOST_SPARKS) continue;
      const strand = pick([this.cloth.nearSide, this.cloth.farSide]);
      const [x, y] = Math.random() < 0.45 ? strand.at(strand.count - 1) : [spread(38), -Math.random() * 120];
      this.sparks.push({ x: x + spread(4), y: y + spread(4), vx: spread(5), vy: -9 - Math.random() * 20, size: 0.45 + Math.random() ** 2 * 1.2, age: 0, life: 1.7 + Math.random() * 2, phase: Math.random() * 6.3 });
    }
    for (const spark of this.sparks) {
      spark.age += passed;
      spark.vx += Math.sin(spark.age * 3.4 + spark.phase) * 22 * passed;
      spark.vx *= 1 - 1.4 * passed;
      spark.vy += (-16 - spark.vy) * 1.6 * passed;
      spark.x += spark.vx * passed;
      spark.y += spark.vy * passed;
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((spark) => spark.age < spark.life);

    for (const wisp of this.wisps) wisp.age += passed;
    if (this.wisps.length) this.wisps = this.wisps.filter((wisp) => wisp.age < wisp.life);
    if (this.aura.wisps > 0 && this.mood !== "dormant") {
      this.nextWisp -= passed * this.aura.wisps;
      if (this.nextWisp < 0) {
        this.nextWisp = 5 + Math.random() * 5;
        this.addWisp();
      }
    }
  }

  frame(ink: Ink): Frame {
    const { move } = this;
    const acting: Move | null = move?.name ? MOVES[move.name] : null;
    return {
      time: this.time,
      bones: this.bones,
      pose: this.seen,
      form: this.form,
      cloth: this.cloth,
      ink,
      aura: this.aura,
      power: this.fire + this.surge * (this.mood === "dormant" ? 0.5 : 1),
      share: this.share,
      flash: acting?.flash && move ? acting.flash(move.at) : 0,
      pillar: acting?.pillar && move ? acting.pillar(move.at) : 0,
      sparks: this.sparks,
      shocks: this.shocks,
      wisps: this.wisps.filter((wisp) => wisp.age > 0),
    };
  }
}
