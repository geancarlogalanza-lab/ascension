import type { Aura } from "./aura.ts";
import type { Tones } from "./body.ts";
import type { Cloth } from "./cloth.ts";
import { drawBolts, drawCrown, drawHalos, drawOrbit, drawPillar, drawPool, drawRibbons, drawRing, drawRose, drawShocks, drawSparks, drawStones, drawTrails, type Air, type Bolt, type Halo, type Ribbon, type Shock, type Spark, type Trail } from "./energy.ts";
import { Field } from "./field.ts";
import { drawFigure } from "./figure.ts";
import { flames } from "./flames.ts";
import { drawShade, eyesOf } from "./head.ts";
import type { Ink } from "./ink.ts";
import type { Look } from "./looks.ts";
import { between, blend, clamp, css, mix, type Point } from "./math.ts";
import type { Pose } from "./pose.ts";
import { SHOULDER, type Skeleton } from "./rig.ts";

export type Frame = {
  time: number;
  /** The aura has a clock of its own, which a freeze slows down. */
  clock: number;
  bones: Skeleton;
  pose: Pose;
  look: Look;
  cloth: Cloth;
  ink: Ink;
  aura: Aura;
  /** How strongly the aura burns right now. 1 is its usual self. */
  power: number;
  /** Progress inside the level, from 0 to 1. */
  share: number;
  /** 1 turns the whole figure into light. */
  flash: number;
  /** The pillar of light and the rose window of great moments, from 0 to 1. */
  pillar: number;
  rose: number;
  /** A few seconds as someone else: crown, Presence and light under the skin, whatever the stage. */
  glory: number;
  /** How far the picture is thrown off by a blow, in units. */
  shake: Point;
  sparks: Spark[];
  shocks: Shock[];
  ribbons: Ribbon[];
  halos: Halo[];
  bolts: Bolt[];
  trails: Trail[];
};

/** Where the figure stands on its canvas. Heights are in units of the figure. */
export type View = { width: number; height: number; ratio: number; /** Units from the top of the canvas to the ground. */ tall: number; /** Units below the ground. */ below: number; /** Where the feet are, across. */ across: number; flip: boolean };

type Box = { x: number; y: number; width: number; height: number };

/** Cells per unit of the figure, so flames look the same at any size. */
const CELLS = 0.56;
/** The Presence: how much larger it is, and where it stands. It looks over one shoulder. */
const LARGER = 1.48;
const LOOMS: Point = [-45, 43];
/** Its outline is a small and soft picture, in points for every unit. */
const SOFT = 0.36;

const layer = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = document.createElement("canvas");
  return [canvas, canvas.getContext("2d")!];
};

function size(canvas: HTMLCanvasElement, width: number, height: number): void {
  if (canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
}

export class Painter {
  private readonly main: CanvasRenderingContext2D;
  private readonly figure = layer();
  private readonly edge = layer();
  private readonly shade = layer();
  private readonly fire = layer();
  private readonly bloom = layer();
  private readonly glow = layer();
  private readonly ember = layer();
  private field = new Field(1, 1);
  private view: View = { width: 0, height: 0, ratio: 1, tall: 230, below: 20, across: 0.5, flip: false };
  private scale = 1;
  private origin: Point = [0, 0];
  private tones: Tones | null = null;
  /** Where the eyes of the Presence are. They follow the warrior's a moment later. */
  private gaze: Point[] | null = null;
  /** The heat has moved since the fire was last drawn. */
  private stirred = true;
  /** Off on modest devices: a smaller fire, no bloom, no haze, plain edges. */
  rich = true;
  /** Leaves out seams and folds, for devices that count every line. */
  plain = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.main = canvas.getContext("2d")!;
    for (const [one] of [this.glow, this.ember]) one.width = one.height = 64;
  }

  resize(view: View): void {
    this.view = view;
    const width = Math.max(1, Math.round(view.width * view.ratio));
    const height = Math.max(1, Math.round(view.height * view.ratio));
    for (const canvas of [this.canvas, this.figure[0], this.edge[0]]) size(canvas, width, height);
    this.scale = height / (view.tall + view.below);
    this.origin = [width * view.across, view.tall * this.scale];
    // Fire has no fine lines, so one point for every point of the page is enough.
    const share = Math.min(1, (this.rich ? 1.15 : 0.7) / view.ratio);
    size(this.fire[0], Math.max(1, Math.round(width * share)), Math.max(1, Math.round(height * share)));
    size(this.bloom[0], Math.max(1, Math.round(view.width / 9)), Math.max(1, Math.round(view.height / 9)));
    size(this.shade[0], Math.max(1, Math.round((width / this.scale) * SOFT)), Math.max(1, Math.round((view.tall + view.below) * SOFT)));
    this.gaze = null;
    this.stirred = true;
    const [cellsX, cellsY] = [Math.ceil((width / this.scale) * CELLS), Math.ceil((view.tall + view.below) * CELLS)];
    if (cellsX !== this.field.width || cellsY !== this.field.height) {
      this.field = new Field(cellsX, cellsY);
      this.tones = null;
    }
  }

  /** Large enough for seams and folds to be seen. */
  get fine(): boolean {
    return !this.plain && this.scale > 0.95;
  }

  private dress(tones: Tones): void {
    if (this.tones === tones) return;
    this.tones = tones;
    this.field.dye([tones.deep, tones.body, tones.bright], 0.92);
    for (const [[canvas, context], inner, outer] of [[this.glow, tones.core, tones.body], [this.ember, blend(tones.spark, [255, 255, 255], 0.6), tones.spark]] as const) {
      const soft = context.createRadialGradient(32, 32, 0, 32, 32, 32);
      soft.addColorStop(0, css(inner, 1));
      soft.addColorStop(0.16, css(blend(inner, outer, 0.6), 0.8));
      soft.addColorStop(0.46, css(outer, 0.2));
      soft.addColorStop(1, css(outer, 0));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = soft;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  /** Moves the aura on by one thirtieth of a second. */
  stoke({ clock, bones, cloth, aura, power, look }: Frame): void {
    const { field, view } = this;
    this.stirred = true;
    const over = clamp(power - 1);
    const flow = over > 0 ? { ...aura.flow, rise: aura.flow.rise * mix(1, 1.8, over), loss: aura.flow.loss * mix(1, 0.55, over) } : aura.flow;
    field.step(clock * 1.6, flow);
    const direction = view.flip ? -1 : 1;
    const left = view.across * field.width;
    const ground = view.tall * CELLS;
    // A surge makes the fire larger and faster. It hardly makes it hotter, or all of it would turn white.
    const heat = aura.heat * Math.min(power, 1 + over * 0.1);
    let n = 0;
    const spot = ([x, y]: Point, radius: number, share: number) => {
      n++;
      if (share <= 0) return;
      // Each spot breathes at its own pace, which is what makes tongues instead of an outline.
      const beat = 0.62 + 0.38 * Math.sin(clock * 2.1 + n * 2.4) * Math.sin(clock * 0.83 + n * 1.13);
      field.hold(left + x * direction * CELLS, ground + y * CELLS, radius * CELLS, heat * share * beat);
    };
    const run = (a: Point, b: Point, radius: number, share: number, steps: number) => {
      for (let i = 0; i <= steps; i++) spot(between(a, b, i / steps), radius, share);
    };
    const { nearArm, farArm, nearLeg, farLeg, body, head } = bones;
    // A larger body is a larger fire.
    const big = mix(0.8, 1.16, look.build);
    for (const arm of [nearArm, farArm]) {
      run(arm.start, arm.joint, 12 * big, aura.shoulders, 3);
      run(arm.joint, arm.end, 10 * big, mix(aura.trunk, aura.hands, 0.6), 3);
      spot(arm.end, 13 * big, aura.hands);
    }
    run(body(0, 4), body(0, SHOULDER), 19 * big, aura.trunk, 4);
    spot(head, 18, aura.shoulders);
    spot([head[0], head[1] - 14], 12, aura.shoulders);
    for (const leg of [nearLeg, farLeg]) {
      run(leg.start, leg.joint, 13 * big, aura.legs * 0.85, 3);
      run(leg.joint, leg.end, 11 * big, aura.legs * 0.8, 3);
    }
    if (aura.cloth <= 0) return;
    for (const strand of [cloth.nearSide, cloth.farSide, cloth.back]) for (let i = 2; i < strand.count; i++) spot(strand.at(i), 8, aura.cloth * 0.85);
    for (let t = 0; t < look.tails; t++) for (let i = 4; i < cloth.tails[t]!.count; i += 2) spot(cloth.tails[t]!.at(i), 6, aura.cloth * 0.85);
    if (look.cape > 0) for (let i = 3; i < cloth.cape[1].count; i++) spot(cloth.cape[1].at(i), 8, aura.cloth * 0.8);
  }

  clear(): void {
    this.field.clear();
    this.stirred = true;
    this.gaze = null;
  }

  /** The part of the canvas the figure covers. Nothing about it has to be worked out anywhere else. */
  private reach({ bones, cloth, look }: Frame): Box {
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
      take(start, 26);
      take(joint, 15);
      take(end, 22);
    }
    const strands = [cloth.nearSide, cloth.farSide, cloth.back, ...cloth.sash, ...cloth.tails.slice(0, look.tails), ...(look.cape > 0 ? cloth.cape : [])];
    for (const strand of strands) for (let i = 1; i < strand.count; i++) take(strand.at(i), 9);
    const { scale, view, canvas } = this;
    const [ox, oy] = this.origin;
    if (view.flip) [left, right] = [-right, -left];
    const x = clamp(Math.floor(ox + left * scale) - 2, 0, canvas.width);
    const y = clamp(Math.floor(oy + top * scale) - 2, 0, canvas.height);
    return { x, y, width: clamp(Math.ceil(ox + right * scale) + 2, 0, canvas.width) - x, height: clamp(Math.ceil(oy + bottom * scale) + 2, 0, canvas.height) - y };
  }

  /** Where the feet of the Presence are. It stays on the ground when the warrior leaves it. */
  private looms({ pose }: Frame): Point {
    return [LOOMS[0], LOOMS[1] + pose.rise * LARGER];
  }

  /** Brings the picture of the fire up to date, if the heat has moved. */
  private kindle(frame: Frame): boolean {
    const { clock, bones, aura, power, glory } = frame;
    const { fire, view, field } = this;
    const nothing = aura.fire <= 0 && aura.great <= 0;
    if (!this.stirred) return !nothing;
    this.stirred = false;
    const [canvas, ctx] = fire;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (nothing) return false;
    const across = this.canvas.width / this.scale;
    const much = clamp(Math.max(aura.presence, glory) * power);
    const spire = flames();
    if (spire) {
      const [x, y] = bones.body(0, SHOULDER - 8);
      spire.draw(canvas.width, canvas.height, field, { time: clock, aura, power, span: [across, view.tall + view.below], feet: [across * view.across, view.tall], chest: [x, y], flip: view.flip, loom: this.gaze ? { shade: this.shade[0], much, size: LARGER, at: this.looms(frame) } : null });
      ctx.drawImage(spire.canvas, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.globalAlpha = clamp(aura.fire * 1.05);
      ctx.drawImage(field.paint(), 0, 0, canvas.width, canvas.height);
      if (this.gaze) this.carve(ctx, across, this.looms(frame), much);
      ctx.globalAlpha = 1;
    }
    if (this.rich) {
      const [small, sx] = this.bloom;
      sx.clearRect(0, 0, small.width, small.height);
      sx.imageSmoothingQuality = "medium";
      sx.drawImage(canvas, 0, 0, small.width, small.height);
      // The glow goes into the same picture, so the large canvas only has to be covered once.
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = clamp(0.42 + aura.crisp * 0.06);
      ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    }
    return true;
  }

  /** The Presence without the graphics chip: its outline is cut out of the fire. */
  private carve(ctx: CanvasRenderingContext2D, across: number, [atX, atY]: Point, much: number): void {
    const { view } = this;
    const { width } = ctx.canvas;
    const unit = width / across;
    const feet = across * view.across;
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = much * 0.9;
    ctx.drawImage(this.shade[0], (feet * (1 - LARGER) + (view.flip ? -atX : atX)) * unit, (view.tall * (1 - LARGER) + atY) * unit, width * LARGER, (view.tall + view.below) * LARGER * unit);
    ctx.globalCompositeOperation = "source-over";
  }

  /** For a picture that will not move: the Presence takes its outline from this pose and not from the last one. */
  portray(frame: Frame): void {
    this.gaze = null;
    if (Math.max(frame.aura.presence, frame.glory) > 0) this.remember(frame);
    this.stirred = true;
    this.draw(frame);
  }

  draw(frame: Frame): void {
    const { main: ctx, view, scale } = this;
    const { ink, bones, pose, look, aura, power, share, flash, time } = frame;
    const { tones } = aura;
    this.dress(tones);
    const { width, height } = this.canvas;
    const [ox, oy] = this.origin;
    const across = view.flip ? -scale : scale;
    const [shakeX, shakeY] = [frame.shake[0] * across, frame.shake[1] * scale];
    const units = () => ctx.setTransform(across, 0, 0, scale, ox + shakeX, oy + shakeY);
    const points = () => ctx.setTransform(1, 0, 0, 1, shakeX, shakeY);
    const live = clamp(power);
    const burning = this.kindle(frame);
    const [flame] = this.fire;
    const box = this.reach(frame);
    const within = (target: CanvasRenderingContext2D) => {
      target.setTransform(1, 0, 0, 1, 0, 0);
      target.beginPath();
      target.rect(box.x, box.y, box.width, box.height);
      target.clip();
    };
    const air: Air = { ctx, tones, aura, power, live, time: frame.clock, glow: this.glow[0], ember: this.ember[0] };

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "medium";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    /* ---------------- far behind */
    units();
    drawPool(air, (pose.nearFootX + pose.farFootX) / 2, clamp(1 + pose.hipY / 90, 0.35, 1) * clamp(1 - pose.rise / 60, 0.4, 1), ink.ground);
    ctx.globalCompositeOperation = "lighter";
    if (frame.pillar > 0) drawPillar(air, frame.pillar, view.tall);
    const heart = bones.body(0, SHOULDER - 2);
    if (frame.rose > 0) drawRose(air, [heart[0] * 0.5, -139 - pose.rise * 0.4], frame.rose, (Math.min(view.across, 1 - view.across) * width) / scale - 3);
    ctx.globalCompositeOperation = "source-over";

    /* ---------------- the fire, and its light in the air */
    points();
    if (burning) ctx.drawImage(flame, 0, 0, width, height);
    units();
    ctx.globalCompositeOperation = "lighter";
    const loom = Math.max(aura.presence, frame.glory) * live;
    if (loom > 0) this.stare(frame, loom);
    if (aura.ring > 0) drawRing(air, share);
    drawShocks(air, frame.shocks);
    const top = bones.head[1] - 24;
    drawRibbons(air, frame.ribbons, top, false);
    drawHalos(air, frame.halos, top, false);
    if (aura.orbit > 0 && this.rich) drawOrbit(air, heart, false);
    drawBolts(air, frame.bolts, false);

    this.warrior(frame, box, within, burning, live);
    points();
    ctx.globalCompositeOperation = "source-over";
    if (box.width > 0 && box.height > 0) ctx.drawImage(this.figure[0], box.x, box.y, box.width, box.height, box.x, box.y, box.width, box.height);
    if (loom > 0) this.remember(frame);
    else this.gaze = null;

    /* ---------------- in front */
    ctx.globalCompositeOperation = "lighter";
    if (burning && this.rich) {
      ctx.globalAlpha = aura.haze * clamp(power, 0, 1.2);
      ctx.drawImage(flame, 0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    units();
    drawTrails(air, frame.trails, time, aura.trails);
    drawRibbons(air, frame.ribbons, top, true);
    drawHalos(air, frame.halos, top, true);
    if (aura.orbit > 0 && this.rich) drawOrbit(air, heart, true);
    drawBolts(air, frame.bolts, true);
    this.eyes(frame, live);
    if (look.crown > 0) drawCrown(air, [bones.head[0] - pose.turn * 2, bones.head[1]], bones.headSlope, look.crown);
    if (aura.stones > 0) drawStones(air, ink.metal);
    drawSparks(air, frame.sparks);
    ctx.globalCompositeOperation = "source-over";
    if (flash > 0.4) {
      // The whole picture is white for one blink.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const bang = ctx.createRadialGradient(ox, oy - 100 * scale, 0, ox, oy - 100 * scale, 130 * scale);
      bang.addColorStop(0, css(tones.core, (flash - 0.4) * 0.9));
      bang.addColorStop(0.5, css(tones.bright, (flash - 0.4) * 0.4));
      bang.addColorStop(1, css(tones.body, 0));
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = bang;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /** The figure on its own canvas, in the light of the moon and of its own fire. */
  private warrior({ bones, pose, look, cloth, ink, aura, flash }: Frame, box: Box, within: (target: CanvasRenderingContext2D) => void, burning: boolean, live: number): void {
    const { scale, view } = this;
    const { tones } = aura;
    const [ox, oy] = this.origin;
    const { width, height } = this.canvas;
    const [flame] = this.fire;
    const [figure, fx] = this.figure;
    fx.save();
    within(fx);
    fx.globalCompositeOperation = "source-over";
    fx.globalAlpha = 1;
    fx.clearRect(box.x, box.y, box.width, box.height);
    fx.setTransform(view.flip ? -scale : scale, 0, 0, scale, ox, oy);
    drawFigure(fx, { bones, pose, look, cloth, ink, tones, live, fine: this.fine });
    fx.setTransform(1, 0, 0, 1, 0, 0);
    fx.globalCompositeOperation = "source-atop";
    // It stands in the dark, and what light there is comes from above and from itself.
    const dusk = fx.createLinearGradient(0, oy - 100 * scale, 0, oy);
    dusk.addColorStop(0, css(ink.ground, 0));
    dusk.addColorStop(1, css(ink.ground, 0.6));
    fx.fillStyle = dusk;
    fx.fillRect(box.x, box.y, box.width, box.height);
    if (aura.fire > 0) {
      const bounce = fx.createLinearGradient(0, oy - 60 * scale, 0, oy);
      bounce.addColorStop(0, css(tones.body, 0));
      bounce.addColorStop(1, css(tones.body, 0.24 * live * aura.fire));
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
    rim(1.1 * moonward, 0.95, () => {
      const cold = ex.createLinearGradient(0, oy - 195 * scale, 0, oy - 20 * scale);
      cold.addColorStop(0, css(blend(ink.moon, tones.bright, 0.35 * live), 0.95));
      cold.addColorStop(1, css(ink.moon, 0.12));
      ex.fillStyle = cold;
      ex.fillRect(box.x, box.y, box.width, box.height);
    }, 0.8);
    if (aura.fire > 0) {
      // The other side is lit by its own fire.
      fx.globalCompositeOperation = "lighter";
      rim(-1.7 * moonward, -0.6, () => {
        ex.fillStyle = css(tones.body, 0.55 * aura.fire * live);
        ex.fillRect(box.x, box.y, box.width, box.height);
        if (!burning || !this.rich) return;
        ex.globalCompositeOperation = "source-atop";
        ex.drawImage(flame, 0, 0, width, height);
      }, 0.9);
      fx.globalCompositeOperation = "source-atop";
    }
    if (flash > 0) {
      // Violet first, and only the hottest moment is white.
      const heat = clamp(flash);
      fx.fillStyle = css(heat < 0.5 ? blend(tones.body, tones.bright, heat * 2) : blend(tones.bright, tones.core, heat * 2 - 1), Math.sqrt(heat));
      fx.fillRect(box.x, box.y, box.width, box.height);
    }
    ex.restore();
    fx.restore();
  }

  /** Keeps the outline of the figure for the Presence. New movements only sink in slowly, so it is always a moment late. */
  private remember({ bones, pose }: Frame): void {
    const [canvas, sx] = this.shade;
    const { view } = this;
    const first = !this.gaze;
    sx.setTransform(1, 0, 0, 1, 0, 0);
    sx.globalCompositeOperation = "destination-out";
    sx.fillStyle = first ? "#000" : "rgb(0 0 0 / 0.16)";
    sx.fillRect(0, 0, canvas.width, canvas.height);
    sx.globalCompositeOperation = "source-over";
    sx.globalAlpha = first ? 1 : 0.17;
    sx.setTransform(view.flip ? -SOFT : SOFT, 0, 0, SOFT, canvas.width * view.across, view.tall * SOFT);
    drawShade(sx, bones, pose);
    sx.globalAlpha = 1;
    const now = eyesOf(bones, pose);
    this.gaze = this.gaze ? this.gaze.map((eye, i) => between(eye, now[i]!, 0.09)) : now;
  }

  /** The eyes of the Presence. They open when the warrior's do. */
  private stare(frame: Frame, much: number): void {
    if (!this.gaze) return;
    const { main: ctx } = this;
    const { pose, clock, power } = frame;
    const [atX, atY] = this.looms(frame);
    const open = clamp(pose.eyes) * (0.86 + 0.14 * Math.sin(clock * 1.3));
    const wide = 25 + clamp(power - 1) * 9;
    ctx.globalAlpha = clamp(much * 1.1);
    this.gaze.forEach(([x, y], i) => {
      ctx.save();
      ctx.translate(x * LARGER + atX, y * LARGER + atY);
      ctx.rotate(i ? -0.26 : 0.26);
      ctx.drawImage(this.glow[0], -wide / 2, -wide * 0.19 * open, wide, wide * 0.38 * open);
      ctx.drawImage(this.glow[0], -wide / 3, -wide * 0.1 * open, wide / 1.5, wide * 0.2 * open);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  private eyes({ bones, pose, look, power }: Frame, live: number): void {
    const { main: ctx } = this;
    const open = clamp(pose.eyes);
    if (open < 0.05) return;
    ctx.globalAlpha = clamp((0.16 + 0.42 * look.eyes * live) * open * mix(1, 1.8, clamp(power - 1)));
    const wide = 15 + 9 * look.eyes;
    for (const [x, y] of eyesOf(bones, pose)) ctx.drawImage(this.glow[0], x - wide / 2, y - wide * 0.3, wide, wide * 0.6);
    ctx.globalAlpha = 1;
  }
}
