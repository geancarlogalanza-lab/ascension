import type { Aura } from "./aura.ts";
import type { Cloth } from "./cloth.ts";
import { Field } from "./field.ts";
import { drawFigure } from "./figure.ts";
import type { Form } from "./forms.ts";
import type { Ink } from "./ink.ts";
import { between, blend, clamp, css, mix, TAU, type Point, type Rgb } from "./math.ts";
import type { Pose } from "./pose.ts";
import { SHOULDER, type Skeleton } from "./rig.ts";

/** A spark that left the aura, in units of the figure. */
export type Spark = { x: number; y: number; vx: number; vy: number; size: number; age: number; life: number; phase: number };
/** A ring that runs outward along the ground. */
export type Shock = { age: number; strength: number };
/** A streak that climbs around the body once. */
export type Wisp = { age: number; life: number; phase: number; spin: 1 | -1; wide: number };

export type Frame = {
  time: number;
  bones: Skeleton;
  pose: Pose;
  form: Form;
  cloth: Cloth;
  ink: Ink;
  aura: Aura;
  /** How strongly the aura burns right now. 1 is its usual self. */
  power: number;
  /** Progress inside the level, from 0 to 1. */
  share: number;
  /** 1 turns the whole figure into light. */
  flash: number;
  /** Height of the pillar of light, from 0 to 1. */
  pillar: number;
  sparks: Spark[];
  shocks: Shock[];
  wisps: Wisp[];
};

/** Where the figure stands on its canvas. Heights are in units of the figure. */
export type View = { width: number; height: number; ratio: number; /** Units from the top of the canvas to the ground. */ tall: number; /** Units below the ground. */ below: number; /** Where the feet are, across. */ across: number; flip: boolean };

type Box = { x: number; y: number; width: number; height: number };

const WINDOWS = 10;
/** Cells per unit of the figure, so flames look the same at any size. */
const CELLS = 0.6;

const layer = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement("canvas");
  return [canvas, canvas.getContext("2d")!];
};

export class Painter {
  private readonly main: CanvasRenderingContext2D;
  private readonly figure = layer();
  private readonly edge = layer();
  private readonly echo = layer();
  private readonly glow = layer();
  private field = new Field(1, 1);
  private view: View = { width: 0, height: 0, ratio: 1, tall: 230, below: 20, across: 0.5, flip: false };
  private scale = 1;
  private origin: Point = [0, 0];
  private ink: Ink | null = null;
  private seed = 0;
  private echoBox: Box | null = null;
  /** Off on modest devices: no echo, no second pass of the aura, plain edges. */
  rich = true;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.main = canvas.getContext("2d")!;
    this.glow[0].width = this.glow[0].height = 64;
  }

  resize(view: View): void {
    this.view = view;
    const width = Math.max(1, Math.round(view.width * view.ratio));
    const height = Math.max(1, Math.round(view.height * view.ratio));
    for (const canvas of [this.canvas, this.figure[0], this.edge[0], this.echo[0]]) {
      if (canvas.width === width && canvas.height === height) continue;
      canvas.width = width;
      canvas.height = height;
    }
    this.scale = height / (view.tall + view.below);
    this.origin = [width * view.across, view.tall * this.scale];
    const [cellsX, cellsY] = [Math.ceil((width / this.scale) * CELLS), Math.ceil((view.tall + view.below) * CELLS)];
    if (cellsX !== this.field.width || cellsY !== this.field.height) {
      this.field = new Field(cellsX, cellsY);
      this.ink = null;
    }
  }

  /** Large enough for seams and folds to be seen. */
  get fine(): boolean {
    return this.scale > 0.95;
  }

  private dress(ink: Ink): void {
    if (this.ink === ink) return;
    this.ink = ink;
    const [lit1, lit2, lit3] = ink.light;
    this.field.dye([lit3, lit2, lit1], 0.92);
    const [canvas, context] = this.glow;
    const soft = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    soft.addColorStop(0, css(lit1, 1));
    soft.addColorStop(0.18, css(lit2, 0.72));
    soft.addColorStop(0.5, css(lit2, 0.17));
    soft.addColorStop(1, css(lit3, 0));
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = soft;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  /** Moves the aura on by one thirtieth of a second. */
  stoke({ time, bones, cloth, aura, power }: Frame): void {
    const { field, view } = this;
    const flow = power > 1 ? { ...aura.flow, rise: aura.flow.rise * mix(1, 1.9, clamp(power - 1)), loss: aura.flow.loss * mix(1, 0.62, clamp(power - 1)) } : aura.flow;
    field.step(time * 1.6, flow);
    const direction = view.flip ? -1 : 1;
    const left = view.across * field.width;
    const ground = view.tall * CELLS;
    const heat = aura.heat * power;
    let n = 0;
    const spot = ([x, y]: Point, radius: number, share: number) => {
      n++;
      if (share <= 0) return;
      // Each spot breathes at its own pace, which is what makes tongues instead of an outline.
      const beat = 0.62 + 0.38 * Math.sin(time * 2.1 + n * 2.4) * Math.sin(time * 0.83 + n * 1.13);
      field.hold(left + x * direction * CELLS, ground + y * CELLS, radius * CELLS, heat * share * beat);
    };
    const run = (a: Point, b: Point, radius: number, share: number, steps: number) => {
      for (let i = 0; i <= steps; i++) spot(between(a, b, i / steps), radius, share);
    };
    const { nearArm, farArm, nearLeg, farLeg, body, head } = bones;
    for (const arm of [nearArm, farArm]) {
      run(arm.start, arm.joint, 9, aura.shoulders, 3);
      run(arm.joint, arm.end, 8, mix(aura.trunk, aura.hands, 0.6), 3);
      spot(arm.end, 11, aura.hands);
    }
    run(body(0, 4), body(0, SHOULDER), 15, aura.trunk, 4);
    spot(head, 15, aura.shoulders);
    spot([head[0], head[1] - 13], 9, aura.shoulders);
    for (const leg of [nearLeg, farLeg]) {
      run(leg.start, leg.joint, 11, aura.legs * 0.85, 3);
      run(leg.joint, leg.end, 8, aura.legs * 0.7, 3);
    }
    if (aura.cloth > 0) {
      for (const strand of [cloth.nearSide, cloth.farSide, cloth.back]) for (let i = 2; i < strand.count; i++) spot(strand.at(i), 7, aura.cloth * 0.9);
      for (const tail of cloth.tails) if (tail.x[1]) for (let i = 4; i < tail.count; i += 2) spot(tail.at(i), 5.5, aura.cloth * 0.8);
    }
  }

  clear(): void {
    this.field.clear();
    this.echoBox = null;
  }

  /** The part of the canvas the figure covers. Nothing about it has to be worked out anywhere else. */
  private reach({ bones, cloth, form }: Frame): Box {
    let [left, right, top] = [Infinity, -Infinity, Infinity];
    let bottom = -Infinity;
    const take = ([x, y]: Point, room: number) => {
      if (x - room < left) left = x - room;
      if (x + room > right) right = x + room;
      if (y - room < top) top = y - room;
      if (y + room > bottom) bottom = y + room;
    };
    take([bones.head[0], bones.head[1] - 15], 24);
    for (const { start, joint, end } of [bones.nearArm, bones.farArm, bones.nearLeg, bones.farLeg]) {
      take(start, 21);
      take(joint, 13);
      take(end, 21);
    }
    for (const strand of [cloth.nearSide, cloth.farSide, cloth.back, ...cloth.sash, ...cloth.tails.slice(0, form.tails)]) for (let i = 1; i < strand.count; i++) take(strand.at(i), 6);
    const { scale, view, canvas } = this;
    const [ox, oy] = this.origin;
    if (view.flip) [left, right] = [-right, -left];
    const x = clamp(Math.floor(ox + left * scale) - 2, 0, canvas.width);
    const y = clamp(Math.floor(oy + top * scale) - 2, 0, canvas.height);
    return { x, y, width: clamp(Math.ceil(ox + right * scale) + 2, 0, canvas.width) - x, height: clamp(Math.ceil(oy + bottom * scale) + 2, 0, canvas.height) - y };
  }

  draw(frame: Frame): void {
    const { main: ctx, view, scale } = this;
    const { ink, bones, aura, power, share, flash } = frame;
    this.dress(ink);
    const { width, height } = this.canvas;
    const [ox, oy] = this.origin;
    const across = view.flip ? -scale : scale;
    const units = (target: CanvasRenderingContext2D) => target.setTransform(across, 0, 0, scale, ox, oy);
    const pixels = (target: CanvasRenderingContext2D) => target.setTransform(1, 0, 0, 1, 0, 0);
    const [lit1, lit2, lit3] = ink.light;
    const live = clamp(power);
    const flames = this.field.paint();
    const lick = this.field.bounds;
    /** Only the part of the grid that burns is enlarged. */
    const burn = (target: CanvasRenderingContext2D) => {
      if (!lick) return;
      const [wide, high] = [width / this.field.width, height / this.field.height];
      target.drawImage(flames, lick.x, lick.y, lick.width, lick.height, lick.x * wide, lick.y * high, lick.width * wide, lick.height * high);
    };
    const box = this.reach(frame);
    const within = (target: CanvasRenderingContext2D) => {
      pixels(target);
      target.beginPath();
      target.rect(box.x, box.y, box.width, box.height);
      target.clip();
    };

    pixels(ctx);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    units(ctx);

    /* ---------------- on the ground and far behind */
    this.pool(ctx, frame);
    if (frame.pillar > 0) this.pillar(ctx, frame.pillar, lit1, lit2);
    ctx.globalCompositeOperation = "lighter";
    if (aura.rays > 0) this.rays(ctx, frame, lit2);
    if (aura.rose > 0) this.rose(ctx, frame, share);
    if (aura.ring > 0) this.ring(ctx, frame, share, live);
    for (const shock of frame.shocks) {
      const out = 1 - (1 - shock.age) ** 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + out * 92, (18 + out * 92) * 0.24, 0, 0, TAU);
      ctx.strokeStyle = css(lit1, (1 - shock.age) ** 1.5 * shock.strength);
      ctx.lineWidth = mix(5, 0.6, out);
      ctx.stroke();
    }
    const top = bones.head[1] - 22;
    for (const wisp of frame.wisps) this.wisp(ctx, wisp, top, lit1, lit2, live, false);

    /* ---------------- the aura, and a second self inside it */
    pixels(ctx);
    burn(ctx);
    if (aura.echo > 0 && this.rich && this.echoBox) {
      const { x, y, width: w, height: h } = this.echoBox;
      const grow = 1.07 + 0.012 * Math.sin(frame.time * 0.9);
      ctx.globalAlpha = 0.17 * live;
      ctx.drawImage(this.echo[0], x, y, w, h, ox + (x - ox) * grow, oy + (y - oy) * grow, w * grow, h * grow);
      ctx.globalAlpha = 1;
    }

    /* ---------------- the figure */
    const [figure, fx] = this.figure;
    fx.save();
    within(fx);
    fx.globalCompositeOperation = "source-over";
    fx.globalAlpha = 1;
    fx.clearRect(box.x, box.y, box.width, box.height);
    units(fx);
    drawFigure(fx, { bones, pose: frame.pose, form: frame.form, cloth: frame.cloth, ink, fine: this.fine });
    pixels(fx);
    fx.globalCompositeOperation = "source-atop";
    // It stands in the dark, and what light there is comes from above and from itself.
    const dusk = fx.createLinearGradient(0, oy - 104 * scale, 0, oy);
    dusk.addColorStop(0, css(ink.ground, 0));
    dusk.addColorStop(1, css(ink.ground, 0.66));
    fx.fillStyle = dusk;
    fx.fillRect(box.x, box.y, box.width, box.height);
    if (aura.ring > 0) {
      const bounce = fx.createLinearGradient(0, oy - 26 * scale, 0, oy);
      bounce.addColorStop(0, css(lit3, 0));
      bounce.addColorStop(1, css(lit3, 0.13 * live));
      fx.fillStyle = bounce;
      fx.fillRect(box.x, box.y, box.width, box.height);
    }
    const [edge, ex] = this.edge;
    ex.save();
    within(ex);
    /** Light along one side of the outline: the silhouette, minus itself moved over. */
    const rim = (dx: number, dy: number, paint: () => void, alpha: number) => {
      ex.globalCompositeOperation = "source-over";
      ex.clearRect(box.x, box.y, box.width, box.height);
      ex.drawImage(figure, 0, 0);
      ex.globalCompositeOperation = "source-in";
      paint();
      ex.globalCompositeOperation = "destination-out";
      ex.drawImage(figure, dx * scale, dy * scale);
      fx.globalAlpha = alpha;
      fx.drawImage(edge, 0, 0);
      fx.globalAlpha = 1;
    };
    const moonward = view.flip ? -1 : 1;
    rim(1.15 * moonward, 0.95, () => {
      const cold = ex.createLinearGradient(0, oy - 195 * scale, 0, oy - 20 * scale);
      cold.addColorStop(0, css(ink.moon, 0.95));
      cold.addColorStop(1, css(ink.moon, 0.12));
      ex.fillStyle = cold;
      ex.fillRect(box.x, box.y, box.width, box.height);
    }, 0.8);
    if (this.rich) {
      // The other side is lit by the flames themselves, so it flickers where they do.
      fx.globalCompositeOperation = "lighter";
      rim(-1.5 * moonward, -0.5, () => (lick ? burn(ex) : ex.clearRect(box.x, box.y, box.width, box.height)), 0.95);
      fx.globalCompositeOperation = "source-atop";
    }
    if (flash > 0) {
      // Like metal in a forge: deep gold first, and only the hottest moment is pale.
      const heat = clamp(flash);
      fx.fillStyle = css(heat < 0.5 ? blend(lit3, lit2, heat * 2) : blend(lit2, lit1, heat * 2 - 1), Math.sqrt(heat));
      fx.fillRect(box.x, box.y, box.width, box.height);
    }
    ex.restore();
    fx.restore();
    ctx.globalCompositeOperation = "source-over";
    if (box.width > 0 && box.height > 0) ctx.drawImage(figure, box.x, box.y, box.width, box.height, box.x, box.y, box.width, box.height);
    if (aura.echo > 0 && this.rich && this.seed++ % 4 === 0) {
      const [, cx] = this.echo;
      cx.save();
      within(cx);
      cx.clearRect(box.x, box.y, box.width, box.height);
      cx.drawImage(figure, 0, 0);
      cx.globalCompositeOperation = "source-in";
      cx.fillStyle = css(lit2);
      cx.fillRect(box.x, box.y, box.width, box.height);
      cx.restore();
      this.echoBox = box.width > 0 && box.height > 0 ? box : null;
    }

    /* ---------------- in front */
    ctx.globalCompositeOperation = "lighter";
    if (this.rich) {
      ctx.globalAlpha = aura.haze * live;
      burn(ctx);
      ctx.globalAlpha = 1;
    }
    units(ctx);
    for (const wisp of frame.wisps) this.wisp(ctx, wisp, top, lit1, lit2, live, true);
    this.eyes(ctx, frame, live);
    if (frame.form.crown > 0) this.crown(ctx, frame, live);
    if (aura.stones > 0) this.stones(ctx, frame, live);
    const [glow] = this.glow;
    for (const spark of frame.sparks) {
      const age = spark.age / spark.life;
      const size = spark.size * (1 - age * 0.45) * 4.4;
      ctx.globalAlpha = age < 0.15 ? age / 0.15 : 1 - (age - 0.15) / 0.85;
      ctx.drawImage(glow, spark.x - size / 2, spark.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  /** A shadow where it stands, and the light it sheds around it. */
  private pool(ctx: CanvasRenderingContext2D, { aura, power, ink, pose }: Frame): void {
    const [glow] = this.glow;
    const much = clamp((aura.heat - 0.1) * 0.75) * clamp(power, 0, 1.6);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = clamp(much);
    ctx.drawImage(glow, -86, -19, 172, 38);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    const up = clamp(1 + pose.hipY / 90, 0.35, 1);
    ctx.beginPath();
    ctx.ellipse((pose.nearFootX + pose.farFootX) / 2 + 2, 0.5, 31 * up, 4.6 * up, 0, 0, TAU);
    ctx.fillStyle = css(blendDark(ink.ground), 0.6 * up);
    ctx.fill();
  }

  /** Ten windows around the feet. */
  private ring(ctx: CanvasRenderingContext2D, { aura, time }: Frame, share: number, live: number): void {
    const { ink } = this;
    const [lit1, lit2, lit3] = ink!.light;
    const lit = share * WINDOWS;
    const turn = Math.PI * 0.5 + 0.1;
    for (let i = 0; i < WINDOWS; i++) {
      const from = turn + (i / WINDOWS) * TAU + 0.085;
      const until = turn + ((i + 1) / WINDOWS) * TAU - 0.085;
      const on = clamp(lit - i);
      for (const [radius, width] of [[47, 2.6], [52.5, 0.8]] as const) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius, radius * 0.235, 0, from, until);
        ctx.lineWidth = width;
        ctx.strokeStyle = on > 0 ? css(on >= 1 ? lit2 : lit3, mix(0.3, 0.85, on) * live) : css(lit3, 0.24 * live);
        ctx.stroke();
      }
    }
    if (aura.outer > 0) {
      ctx.setLineDash([1.2, 5.4]);
      ctx.lineDashOffset = -time * 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 62, 62 * 0.235, 0, 0, TAU);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = css(lit1, 0.4 * live);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** A rose window: ten panes around a center, behind the hood. */
  private rose(ctx: CanvasRenderingContext2D, { aura, bones, time, power }: Frame, share: number): void {
    const [lit1, lit2, lit3] = this.ink!.light;
    // It hangs behind the figure and only half follows it.
    const [bodyX, y] = bones.body(0, SHOULDER + 6);
    const x = bodyX * 0.45;
    const lit = share * WINDOWS;
    const live = clamp(power, 0, 1.4);
    ctx.save();
    ctx.translate(x, y - 6);
    for (let i = 0; i < WINDOWS; i++) {
      ctx.save();
      ctx.rotate(((i + 0.5) / WINDOWS) * TAU);
      const on = clamp(lit - i);
      if (on > 0) {
        const glass = ctx.createLinearGradient(0, -31, 0, -62);
        glass.addColorStop(0, css(lit3, 0.05 * on * live));
        glass.addColorStop(0.6, css(lit2, 0.3 * on * live));
        glass.addColorStop(1, css(lit1, 0.6 * on * live));
        ctx.fillStyle = glass;
        ctx.fill(PANE);
      }
      ctx.strokeStyle = css(on > 0 ? lit2 : lit3, (on > 0 ? 0.62 : 0.4) * live);
      ctx.lineWidth = 0.55;
      ctx.stroke(PANE);
      ctx.strokeStyle = css(lit3, 0.5 * live);
      ctx.stroke(FRAME);
      ctx.restore();
    }
    for (const [radius, width, alpha] of [[65, 1.2, 0.6], [28, 0.8, 0.4]] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.strokeStyle = css(lit2, alpha * live);
      ctx.lineWidth = width;
      ctx.stroke();
    }
    if (aura.outer > 0) {
      // A second ring of slits, turning so slowly that it is only noticed after a while.
      ctx.rotate(time * 0.03);
      for (const [every, long, alpha] of [[TAU / 40, 5, 0.34], [TAU / 10, 11, 0.8]] as const) {
        ctx.beginPath();
        for (let slope = 0; slope < TAU - 0.01; slope += every) {
          ctx.moveTo(Math.sin(slope) * 69, -Math.cos(slope) * 69);
          ctx.lineTo(Math.sin(slope) * (69 + long), -Math.cos(slope) * (69 + long));
        }
        ctx.strokeStyle = css(lit1, alpha * live);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private rays(ctx: CanvasRenderingContext2D, { bones, time, power }: Frame, light: Rgb): void {
    const [x, y] = bones.body(0, SHOULDER);
    const live = clamp(power, 0, 1.4);
    // Every ray ends before the picture does.
    const room = this.view.tall - this.view.below + y;
    for (let i = 0; i < 6; i++) {
      const slope = -Math.PI / 2 + (i - 2.5) * 0.36 + Math.sin(time * 0.13 + i * 2.1) * 0.06;
      const strength = (0.45 + 0.55 * Math.sin(time * 0.37 + i * 1.9)) * 0.055 * live;
      if (strength <= 0) continue;
      const reach = Math.min(170, room / -Math.sin(slope));
      const beam = ctx.createLinearGradient(x, y, x + Math.cos(slope) * reach, y + Math.sin(slope) * reach);
      beam.addColorStop(0, css(light, strength * 1.5));
      beam.addColorStop(1, css(light, 0));
      ctx.fillStyle = beam;
      // Three widths on top of each other, so a ray has no edge.
      for (const wide of [0.085, 0.055, 0.025]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(slope - wide) * reach, y + Math.sin(slope - wide) * reach);
        ctx.lineTo(x + Math.cos(slope + wide) * reach, y + Math.sin(slope + wide) * reach);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private pillar(ctx: CanvasRenderingContext2D, much: number, high: Rgb, low: Rgb): void {
    ctx.globalCompositeOperation = "lighter";
    const wide = mix(4, 46, much);
    const beam = ctx.createLinearGradient(-wide, 0, wide, 0);
    beam.addColorStop(0, css(low, 0));
    beam.addColorStop(0.32, css(low, 0.3 * much));
    beam.addColorStop(0.5, css(high, 0.85 * much));
    beam.addColorStop(0.68, css(low, 0.3 * much));
    beam.addColorStop(1, css(low, 0));
    ctx.fillStyle = beam;
    ctx.fillRect(-wide, -this.view.tall, wide * 2, this.view.tall);
    ctx.globalCompositeOperation = "source-over";
  }

  private wisp(ctx: CanvasRenderingContext2D, { age, life, phase, spin, wide }: Wisp, top: number, high: Rgb, low: Rgb, live: number, front: boolean): void {
    const STEPS = 30;
    const LONG = 0.52;
    const head = (age / life) * (1 + LONG);
    let near: Point[] = [];
    let far: Point[] = [];
    const finish = () => {
      if (near.length > 2) {
        ctx.beginPath();
        ctx.moveTo(...near[0]!);
        for (const point of near) ctx.lineTo(...point);
        for (const point of far.reverse()) ctx.lineTo(...point);
        ctx.closePath();
        ctx.fillStyle = css(front ? high : low, (front ? 0.5 : 0.34) * live);
        ctx.fill();
      }
      near = [];
      far = [];
    };
    for (let i = 0; i <= STEPS; i++) {
      const t = head - (i / STEPS) * LONG;
      if (t < 0 || t > 1) {
        finish();
        continue;
      }
      const turn = phase + spin * t * TAU * 1.7;
      if (Math.sin(turn) > 0 !== front) {
        finish();
        continue;
      }
      const radius = wide * (0.72 + 0.45 * Math.sin(t * Math.PI));
      const x = Math.cos(turn) * radius;
      const y = mix(-6, top, t) + Math.sin(turn) * radius * 0.34;
      // Thin where it passes the sides, so it seems to turn away.
      const half = Math.sin((i / STEPS) * Math.PI) ** 0.8 * (0.35 + 0.75 * Math.abs(Math.sin(turn)));
      near.push([x, y - half]);
      far.push([x, y + half]);
    }
    finish();
  }

  /** The spikes of a gate, made of light, hovering over the hood. */
  private crown(ctx: CanvasRenderingContext2D, { bones, form, time, pose }: Frame, live: number): void {
    const [lit1, lit2] = this.ink!.light;
    ctx.save();
    ctx.translate(bones.head[0] - pose.turn * 2, bones.head[1] - 4 + Math.sin(time * 0.8) * 0.7);
    ctx.rotate(bones.headSlope);
    for (let i = -2; i <= 2; i++) {
      const tall = [17, 12.5, 9][Math.abs(i)]! * form.crown;
      const from = 33 - Math.abs(i) * 2.2;
      ctx.save();
      ctx.rotate(i * 0.42);
      ctx.beginPath();
      ctx.moveTo(0, -from);
      ctx.lineTo(-2.1, -from - tall * 0.3);
      ctx.lineTo(0, -from - tall);
      ctx.lineTo(2.1, -from - tall * 0.3);
      ctx.closePath();
      ctx.fillStyle = css(lit1, 0.85 * live);
      ctx.fill();
      ctx.strokeStyle = css(lit2, 0.5 * live);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private stones(ctx: CanvasRenderingContext2D, { time, power }: Frame, live: number): void {
    const { ink } = this;
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (38 + ((i * 17) % 23));
      const rise = 9 + ((i * 29) % 34) * clamp(power, 0.2, 1.5);
      const y = -rise - Math.sin(time * 0.6 + i * 1.8) * 3.5;
      const size = 1.5 + ((i * 7) % 5) * 0.42;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(time * 0.16 * side + i);
      ctx.beginPath();
      ctx.moveTo(-size, size * 0.35);
      ctx.lineTo(-size * 0.4, -size * 0.8);
      ctx.lineTo(size * 0.7, -size * 0.65);
      ctx.lineTo(size, size * 0.3);
      ctx.lineTo(size * 0.1, size * 0.85);
      ctx.closePath();
      ctx.fillStyle = ink!.metal;
      ctx.fill();
      ctx.strokeStyle = css(ink!.light[1], 0.55 * live);
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalCompositeOperation = "lighter";
  }

  private eyes(ctx: CanvasRenderingContext2D, { bones, pose, form, power }: Frame, live: number): void {
    const [glow] = this.glow;
    const [hx, hy] = bones.head;
    const [c, s] = [Math.cos(bones.headSlope), Math.sin(bones.headSlope)];
    const open = clamp(pose.eyes);
    if (open < 0.05) return;
    const x = pose.turn * 5.2;
    const y = 0.4 + pose.nod * 2.2;
    ctx.globalAlpha = clamp((0.16 + 0.4 * form.eyes * live) * open * mix(1, 1.6, clamp(power - 1)));
    const size = 15 + 8 * form.eyes;
    for (const side of [-1, 1]) {
      const ex = x + side * 3.5;
      ctx.drawImage(glow, hx + ex * c - y * s - size / 2, hy + ex * s + y * c - size * 0.32, size, size * 0.64);
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * One tenth of the rose window: two narrow lancets under a small round light, as in the tracery of a
 * cathedral. Their sides follow the spokes, and their tops are the pointed arch of the spire.
 */
const [PANE, FRAME] = (() => {
  const at = (radius: number, slope: number): Point => [Math.sin(slope) * radius, -Math.cos(slope) * radius];
  const lancet = (path: Path2D, a: number, b: number, inner: number, spring: number, top: number) => {
    const middle = (a + b) / 2;
    path.moveTo(...at(inner, a));
    path.lineTo(...at(spring, a));
    path.quadraticCurveTo(...at(mix(spring, top, 0.66), a + (b - a) * 0.04), ...at(top, middle));
    path.quadraticCurveTo(...at(mix(spring, top, 0.66), b - (b - a) * 0.04), ...at(spring, b));
    path.lineTo(...at(inner, b));
    path.closePath();
  };
  const tenth = Math.PI / WINDOWS;
  const pane = new Path2D();
  lancet(pane, -tenth * 0.84, -tenth * 0.08, 31, 46, 56.5);
  lancet(pane, tenth * 0.08, tenth * 0.84, 31, 46, 56.5);
  const [x, y] = at(59.2, 0);
  pane.moveTo(x + 2.5, y);
  pane.arc(x, y, 2.5, 0, TAU);
  const frame = new Path2D();
  frame.moveTo(...at(29, -tenth));
  frame.lineTo(...at(65, -tenth));
  return [pane, frame];
})();

const blendDark = ([r, g, b]: Rgb): Rgb => [r * 0.35, g * 0.35, b * 0.35];
