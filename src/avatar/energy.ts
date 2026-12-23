import type { Aura } from "./aura.ts";
import type { Tones } from "./body.ts";
import { clamp, css, mix, smooth, TAU, type Point, type Rgb } from "./math.ts";
import { tube } from "./outline.ts";

/*
  Everything the warrior throws into the air around it: rings on the ground, ribbons, lightning,
  light behind a fast hand, embers. All of it is drawn in units of the figure, with the feet at zero.
*/

/** An ember. Some rise, and some are on their way home, into the chest. */
export type Spark = { x: number; y: number; vx: number; vy: number; size: number; age: number; life: number; phase: number; home: boolean; hot: boolean };
/** A wave that runs outward along the ground. */
export type Shock = { age: number; strength: number };
/** A ribbon that climbs around the body once. */
export type Ribbon = { age: number; life: number; phase: number; spin: 1 | -1; wide: number };
/** A ring of light that rises around the body from the ground up. */
export type Halo = { age: number; life: number; wide: number };
/** Lightning. It is only there for a few frames. */
export type Bolt = { points: Point[]; branch: Point[] | null; age: number; life: number; front: boolean };
/** Where a hand or a foot has just been, newest first. */
export type Trail = { x: number; y: number; at: number; fast: number }[];

export type Air = {
  ctx: CanvasRenderingContext2D;
  tones: Tones;
  aura: Aura;
  /** 0 is out, 1 the usual fire, more during a surge. */
  power: number;
  live: number;
  time: number;
  /** Soft points of light, in the color of the fire and in the color of its embers. */
  glow: HTMLCanvasElement;
  ember: HTMLCanvasElement;
};

export const WINDOWS = 10;
/** How flat a circle on the ground looks. */
const FLAT = 0.235;

/* ------------------------------------------------------------------ on the ground */

/** Light on the ground, and the shadow of whoever stands in it. */
export function drawPool({ ctx, aura, power, glow }: Air, middle: number, up: number, ground: Rgb): void {
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = clamp((0.16 + aura.fire * 0.34 + aura.great * 0.22) * clamp(power, 0, 1.7));
  const wide = 92 + aura.great * 26;
  ctx.drawImage(glow, -wide, -wide * 0.22, wide * 2, wide * 0.44);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.beginPath();
  ctx.ellipse(middle + 2, 0.5, 33 * up, 4.8 * up, 0, 0, TAU);
  ctx.fillStyle = css([ground[0] * 0.35, ground[1] * 0.35, ground[2] * 0.35], 0.66 * up);
  ctx.fill();
}

/** Ten windows around the feet. They are the level. */
export function drawRing({ ctx, tones, live, time, aura }: Air, share: number): void {
  const lit = share * WINDOWS;
  const turn = Math.PI * 0.5 + 0.1;
  for (let i = 0; i < WINDOWS; i++) {
    const from = turn + (i / WINDOWS) * TAU + 0.085;
    const until = turn + ((i + 1) / WINDOWS) * TAU - 0.085;
    const on = clamp(lit - i);
    for (const [radius, width] of [[52, 2.8], [58, 0.8]] as const) {
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * FLAT, 0, from, until);
      ctx.lineWidth = width;
      ctx.strokeStyle = on > 0 ? css(on >= 1 ? tones.bright : tones.body, mix(0.35, 0.9, on) * live) : css(tones.body, 0.26 * live);
      ctx.stroke();
    }
  }
  if (aura.stones <= 0) return;
  ctx.setLineDash([1.4, 6]);
  ctx.lineDashOffset = -time * 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 68, 68 * FLAT, 0, 0, TAU);
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = css(tones.bright, 0.42 * live);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** The front of a wave is a thin bright line, and light lies behind it. */
export function drawShocks({ ctx, tones }: Air, shocks: Shock[]): void {
  for (const { age, strength } of shocks) {
    const out = 1 - (1 - age) ** 3;
    const radius = 16 + out * 112;
    const left = (1 - age) ** 1.4 * strength;
    for (const [inner, width, alpha, color] of [[0.9, 13, 0.2, tones.body], [0.96, 5, 0.42, tones.body], [1, 1.6, 0.95, tones.core]] as const) {
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * inner, radius * inner * FLAT, 0, 0, TAU);
      ctx.strokeStyle = css(color, clamp(left * alpha));
      ctx.lineWidth = mix(width, width * 0.3, out);
      ctx.stroke();
    }
  }
}

/** Broken stone that the aura has lifted off the ledge. */
export function drawStones({ ctx, tones, live, time, power }: Air, stone: string): void {
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (44 + ((i * 17) % 31));
    const rise = 9 + ((i * 29) % 52) * clamp(power, 0.2, 1.7);
    const y = -rise - Math.sin(time * 0.6 + i * 1.8) * 4;
    const size = 1.7 + ((i * 7) % 5) * 0.55;
    const slope = time * 0.18 * side + i;
    const [c, s] = [Math.cos(slope) * size, Math.sin(slope) * size];
    ctx.beginPath();
    for (const [u, v] of [[-1, 0.35], [-0.4, -0.8], [0.7, -0.65], [1, 0.3], [0.1, 0.85]] as const) ctx.lineTo(x + u * c - v * s, y + u * s + v * c);
    ctx.closePath();
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.strokeStyle = css(tones.bright, 0.6 * live);
    ctx.lineWidth = 0.55;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "lighter";
}

/* ------------------------------------------------------------------ around the body */

/** Ribbons turn around the body, so half of each is behind it. Each is three thin strands that drift apart. */
export function drawRibbons({ ctx, tones, live, time }: Air, ribbons: Ribbon[], top: number, front: boolean): void {
  const STEPS = 26;
  const LONG = 0.5;
  for (const { age, life, phase, spin, wide } of ribbons) {
    if (age <= 0) continue;
    const head = (age / life) * (1 + LONG);
    for (let strand = 0; strand < 3; strand++) {
      let run: Point[] = [];
      let half: number[] = [];
      const finish = () => {
        if (run.length > 2) {
          ctx.fillStyle = css(tones.body, (front ? 0.36 : 0.3) * live);
          ctx.fill(tube(run, half));
          ctx.fillStyle = css(tones.bright, (front ? 0.5 : 0.3) * live);
          ctx.fill(tube(run, half.map((w) => w * 0.34)));
        }
        run = [];
        half = [];
      };
      for (let i = 0; i <= STEPS; i++) {
        const t = head - (i / STEPS) * LONG - strand * 0.035;
        const turn = phase + spin * t * TAU * 1.55 + strand * 0.16;
        if (t < 0 || t > 1 || Math.sin(turn) > 0 !== front) {
          finish();
          continue;
        }
        const wave = Math.sin(t * 17 + strand * 2.1 + time * 2.4);
        const radius = wide * (0.72 + 0.45 * Math.sin(t * Math.PI)) + wave * 2.6 + strand * 2.4;
        run.push([Math.cos(turn) * radius, mix(-6, top, t) + Math.sin(turn) * radius * 0.34 + wave * 1.8 + strand * 3]);
        // Thin where it passes the sides, so it seems to turn away.
        half.push(Math.sin((i / STEPS) * Math.PI) ** 0.9 * (0.3 + 1.15 * Math.abs(Math.sin(turn))) * (strand === 1 ? 1 : 0.55) + 0.03);
      }
      finish();
    }
  }
}

export function drawHalos({ ctx, tones }: Air, halos: Halo[], top: number, front: boolean): void {
  for (const { age, life, wide } of halos) {
    const t = age / life;
    if (t <= 0 || t >= 1) continue;
    const y = mix(0, top - 10, smooth(t));
    // The ring closes over the head.
    const radius = wide * (1 - 0.55 * smooth(clamp((t - 0.55) / 0.45)));
    const alpha = Math.sin(Math.min(1, t * 4) * (Math.PI / 2)) * (1 - smooth(clamp((t - 0.7) / 0.3)));
    for (const [width, much, color] of [[7, 0.22, tones.body], [2.6, 0.55, tones.bright], [0.9, 1, tones.core]] as const) {
      ctx.beginPath();
      ctx.ellipse(0, y, radius, radius * 0.26, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
      ctx.strokeStyle = css(color, alpha * much * (front ? 1 : 0.6));
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
}

/** Embers on paths of their own around the body, as if it were a small sun. */
export function drawOrbit({ ctx, ember, live, time, power }: Air, middle: Point, front: boolean): void {
  for (let i = 0; i < 16; i++) {
    const slope = time * (0.55 + (i % 5) * 0.11) * (i % 3 ? 1 : -1) + i * 2.4;
    if (Math.sin(slope) > 0 !== front) continue;
    const radius = 46 + ((i * 13) % 26) + power * 4;
    const tilt = ((i % 7) - 3) * 0.13;
    const x = middle[0] + Math.cos(slope) * radius;
    const y = middle[1] + 14 + ((i * 23) % 80) - 40 + Math.sin(slope) * radius * 0.3 + Math.cos(slope) * radius * tilt;
    const size = (front ? 7.5 : 4.6) * (0.7 + 0.3 * Math.sin(time * 3 + i));
    ctx.globalAlpha = clamp(live * (front ? 0.95 : 0.5));
    ctx.drawImage(ember, x - size / 2, y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

/** A line that breaks again and again, a little less every time. */
export function breakLine(from: Point, until: Point, wild: number, random: () => number = Math.random): Point[] {
  let points = [from, until];
  let much = Math.hypot(until[0] - from[0], until[1] - from[1]) * wild;
  for (let round = 0; round < 4; round++) {
    const next: Point[] = [points[0]!];
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!;
      const [bx, by] = points[i]!;
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const off = (random() - 0.5) * much;
      next.push([(ax + bx) / 2 - ((by - ay) / long) * off, (ay + by) / 2 + ((bx - ax) / long) * off], points[i]!);
    }
    points = next;
    much *= 0.54;
  }
  return points;
}

export function drawBolts({ ctx, tones }: Air, bolts: Bolt[], front: boolean): void {
  for (const bolt of bolts) {
    if (bolt.front !== front) continue;
    // It strikes at once, goes dark, and flares up a second time.
    const t = bolt.age / bolt.life;
    const alpha = t < 0.3 ? 1 : t < 0.45 ? 0.25 : 1 - (t - 0.45) / 0.55;
    for (const [points, much] of [[bolt.points, 1], [bolt.branch, 0.6]] as const) {
      if (!points) continue;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      for (const [width, strength, color] of [[5, 0.16, tones.body], [2, 0.5, tones.bright], [0.8, 1, tones.core]] as const) {
        ctx.strokeStyle = css(color, alpha * strength * much);
        ctx.lineWidth = width * much;
        ctx.stroke();
      }
    }
  }
}

/** Light that a fast hand or foot leaves in the air. */
export function drawTrails({ ctx, tones }: Air, trails: Trail[], now: number, long: number): void {
  for (const trail of trails) {
    const points: Point[] = [];
    const half: number[] = [];
    for (const { x, y, at, fast } of trail) {
      const left = 1 - (now - at) / long;
      if (left <= 0) break;
      points.push([x, y]);
      half.push(5.4 * fast * left ** 1.3 * Math.min(1, points.length / 2.5) + 0.02);
    }
    if (points.length < 3 || Math.max(...half) < 0.35) continue;
    ctx.fillStyle = css(tones.body, 0.4);
    ctx.fill(tube(points, half));
    ctx.fillStyle = css(tones.bright, 0.55);
    ctx.fill(tube(points, half.map((w) => w * 0.55)));
    ctx.fillStyle = css(tones.core, 0.8);
    ctx.fill(tube(points, half.map((w) => w * 0.2)));
  }
}

export function drawSparks({ ctx, glow, ember }: Air, sparks: Spark[]): void {
  for (const { x, y, size: big, age, life, hot, home } of sparks) {
    const share = age / life;
    const size = big * (1 - share * 0.45) * 4.4;
    ctx.globalAlpha = share < 0.15 ? share / 0.15 : home ? 1 : 1 - (share - 0.15) / 0.85;
    ctx.drawImage(hot ? ember : glow, x - size / 2, y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ over and behind it */

/** The spikes of a gate, made of light, hovering over the hood. */
export function drawCrown({ ctx, tones, live, time }: Air, [x, y]: Point, slope: number, much: number): void {
  const [c, s] = [Math.cos(slope), Math.sin(slope)];
  const hover = Math.sin(time * 0.8) * 0.8;
  for (let i = -2; i <= 2; i++) {
    const away = Math.abs(i);
    const tall = [20, 14, 9][away]! * much;
    const from = 37 - away * 4.6;
    const turn = i * 0.33;
    const at = (u: number, v: number): Point => {
      const [px, py] = [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn) - 4 + hover];
      return [x + px * c - py * s, y + px * s + py * c];
    };
    ctx.beginPath();
    for (const [u, v] of [[0, -from], [-2.2, -from - tall * 0.28], [0, -from - tall], [2.2, -from - tall * 0.28]] as const) ctx.lineTo(...at(u, v));
    ctx.closePath();
    ctx.fillStyle = css(tones.core, 0.9 * live);
    ctx.fill();
    ctx.strokeStyle = css(tones.body, 0.7 * live);
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

export function drawPillar({ ctx, tones }: Air, much: number, tall: number): void {
  const wide = mix(5, 64, much);
  const beam = ctx.createLinearGradient(-wide, 0, wide, 0);
  beam.addColorStop(0, css(tones.deep, 0));
  beam.addColorStop(0.25, css(tones.body, 0.26 * much));
  beam.addColorStop(0.42, css(tones.bright, 0.5 * much));
  beam.addColorStop(0.5, css(tones.core, 0.95 * much));
  beam.addColorStop(0.58, css(tones.bright, 0.5 * much));
  beam.addColorStop(0.75, css(tones.body, 0.26 * much));
  beam.addColorStop(1, css(tones.deep, 0));
  ctx.fillStyle = beam;
  // It fades upwards in small steps, so it never ends at the edge of the picture.
  const steps = 12;
  const fading = tall * 0.6;
  ctx.fillRect(-wide, fading - tall, wide * 2, tall - fading);
  ctx.save();
  for (let i = 1; i < steps; i++) {
    ctx.globalAlpha = (i / steps) ** 1.6;
    ctx.fillRect(-wide, (fading * i) / steps - tall, wide * 2, fading / steps);
  }
  ctx.restore();
}

/** The rose window of the spire. It opens behind the warrior in its greatest moments, and closes again. */
export function drawRose({ ctx, tones, time }: Air, [x, y]: Point, open: number, most: number): void {
  if (open <= 0) return;
  const size = mix(0.6, 1, smooth(open)) * Math.min(1.64, most / 66);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate((1 - open) * 0.9 + time * 0.05);
  for (let i = 0; i < WINDOWS; i++) {
    ctx.save();
    ctx.rotate(((i + 0.5) / WINDOWS) * TAU);
    const glass = ctx.createLinearGradient(0, -31, 0, -62);
    glass.addColorStop(0, css(tones.deep, 0.1 * open));
    glass.addColorStop(0.55, css(tones.body, 0.34 * open));
    glass.addColorStop(1, css(tones.body, 0.85 * open));
    ctx.fillStyle = glass;
    ctx.fill(PANE);
    ctx.strokeStyle = css(tones.bright, 0.6 * open);
    ctx.lineWidth = 0.5;
    ctx.stroke(PANE);
    ctx.stroke(FRAME);
    ctx.restore();
  }
  for (const [radius, width, alpha] of [[65, 1, 0.8], [28, 0.7, 0.5]] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.strokeStyle = css(tones.bright, alpha * open);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * One tenth of the rose window: two narrow lancets under a small round light, as in the tracery of a
 * cathedral. Their sides follow the spokes, and their tops are the pointed arch of the spire.
 */
const [PANE, FRAME] = (() => {
  if (typeof Path2D === "undefined") return [] as unknown as [Path2D, Path2D];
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
