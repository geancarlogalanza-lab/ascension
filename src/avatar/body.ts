import type { Ink } from "./ink.ts";
import { TONES } from "./ink.ts";
import type { Look } from "./looks.ts";
import { between, clamp, css, mix, smooth, type Point, type Rgb } from "./math.ts";
import { arc, blob, bow, flow, go, to, tube, type Pen } from "./outline.ts";
import type { Pose } from "./pose.ts";
import { SHOULDER, type Limb, type Skeleton } from "./rig.ts";

/*
  The body under the cloth. The torso is a real solid: every muscle has a place around it and a
  height on it, so when the figure turns, the far side narrows, the near side opens, and past a
  quarter turn the back comes into view. Each shape has a slender and a grown size, and everything
  in between is a body as well.

  Light comes from the upper left and a little from the viewer. A muscle is a lit plane on a dark
  ground. How far the ground falls into shadow is the definition.
*/

/* ------------------------------------------------------------------ the torso as a solid */

/** Heights above the hips, and half the width and depth of the body there. */
const UP = [-8, -2, 4, 10, 16, 22, 28, 34, 40, 45];
const SIZE = {
  wide: [
    [10.6, 10.4, 9.6, 9, 9.3, 10.3, 11.5, 12.6, 13.1, 12.6],
    [12.8, 13, 12.3, 12, 13.6, 16.8, 20.2, 22.6, 23.2, 21.5],
  ],
  deep: [
    [7.4, 7.2, 6.5, 6, 6.2, 7, 7.8, 8.2, 8, 7],
    [9.6, 9.4, 8.8, 8.5, 9, 10.4, 12.2, 13.4, 13.2, 11],
  ],
} as const;

function read(list: readonly number[], up: number): number {
  let i = 0;
  while (i < UP.length - 2 && up > UP[i + 1]!) i++;
  return mix(list[i]!, list[i + 1]!, smooth(clamp((up - UP[i]!) / (UP[i + 1]! - UP[i]!))));
}

const RIGHT = Math.PI / 180;

/** Where the light comes from: left, above, and in front. */
const LIGHT = [-0.56, -0.44, 0.7] as const;
const lightOn = (nx: number, ny: number, nz: number): number => 0.13 + 0.74 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

export type Torso = {
  /** A point on the skin. Around is in degrees: 0 at the breastbone, 90 at the far side, -90 at the near side, 180 at the spine. */
  at: (around: number, up: number, off?: number) => Point;
  /** The outline: -1 is the near side, 1 the far side. Off is room for cloth. */
  edge: (side: number, up: number, off?: number) => Point;
  /** How much light falls on that place, for a surface that leans up (positive) or down. */
  level: (around: number, up: number, tilt?: number) => number;
  /** Whether that place can be seen from here. */
  seen: (around: number, up: number) => boolean;
};

export function torsoOf(bones: Skeleton, pose: Pose, build: number): Torso {
  const [low, high] = [Math.acos(clamp(pose.pelvis, -1, 1)), Math.acos(clamp(pose.chest, -1, 1))];
  const turn = (up: number) => mix(low, high, smooth(clamp((up + 2) / 34)));
  const size = (list: readonly (readonly number[])[], up: number) => mix(read(list[0]!, up), read(list[1]!, up), build) * (1 + 0.035 * pose.air * clamp((up - 14) / 16));
  const last = (up: number, yaw: number) => Math.atan2(size(SIZE.wide, up) * Math.cos(yaw), size(SIZE.deep, up) * Math.sin(yaw));
  return {
    at(around, up, off = 0) {
      const yaw = turn(up);
      const end = last(up, yaw);
      const a = clamp(around * RIGHT, end - Math.PI, end);
      const [w, d] = [size(SIZE.wide, up) + off, size(SIZE.deep, up) + off];
      return bones.body(w * Math.sin(a) * Math.cos(yaw) + d * Math.cos(a) * Math.sin(yaw), up);
    },
    edge(side, up, off = 0) {
      const yaw = turn(up);
      return bones.body(side * (Math.hypot(size(SIZE.wide, up) * Math.cos(yaw), size(SIZE.deep, up) * Math.sin(yaw)) + off), up);
    },
    level(around, up, tilt = 0) {
      const a = around * RIGHT + turn(up);
      const flat = Math.sqrt(1 - tilt * tilt);
      return lightOn(Math.sin(a) * flat, -tilt, Math.cos(a) * flat);
    },
    seen(around, up) {
      const yaw = turn(up);
      const end = last(up, yaw);
      const a = around * RIGHT;
      return a < end - 0.04 && a > end - Math.PI + 0.04;
    },
  };
}

/* ------------------------------------------------------------------ planes of light */

type Place = [around: number, up: number];

const mirror = (places: Place[]): Place[] => places.map(([around, up]) => [-around, up]);

/** The near half of the body. The far half is its mirror image. */
const CHEST: Place[] = [[-3, 43.5], [-28, 46], [-56, 45.6], [-78, 40.5], [-74, 34.5], [-54, 29.4], [-26, 27.6], [-4, 30.5]];
const BELLY: Place[][] = [
  [[-3, 26.6], [-13, 26.4], [-27, 24.4], [-30, 21.6], [-15, 20.2], [-3, 20.6]],
  [[-3, 19.7], [-14, 19.3], [-30, 20.4], [-31, 14.6], [-15, 13.4], [-3, 13.8]],
  [[-3, 12.9], [-14, 12.5], [-31, 13.5], [-30, 7.8], [-14, 6.6], [-3, 7]],
  [[-3, 6.1], [-14, 5.7], [-29, 6.7], [-22, -5], [-10, -10], [-3, -10]],
];
const RIBS: Place[][] = [
  [[-44, 28.2], [-66, 31], [-72, 28.4], [-54, 24.6], [-41, 24.8]],
  [[-41, 23.8], [-58, 26], [-68, 25.2], [-54, 20.4], [-40, 20.4]],
  [[-40, 19.4], [-54, 21.4], [-65, 21.2], [-54, 16], [-40, 15.8]],
];
const FLANK: Place[] = [[-38, 14.6], [-54, 15.4], [-78, 17.5], [-84, 10], [-74, 3], [-52, 0], [-36, 6]];
const WING: Place[] = [[-78, 39], [-92, 40], [-108, 34], [-100, 26], [-88, 17], [-76, 14.5], [-70, 20], [-74, 30]];
const BACK: { places: Place[]; tilt: number }[] = [
  { places: [[-176, 51], [-138, 50], [-128, 46], [-152, 38], [-177, 28]], tilt: 0.3 },
  { places: [[-148, 43], [-112, 43], [-100, 37], [-118, 32], [-146, 33]], tilt: 0.1 },
  { places: [[-174, 27], [-146, 31], [-112, 30.5], [-96, 24], [-104, 13], [-150, 6], [-172, 8]], tilt: -0.1 },
  { places: [[-177, 16], [-167, 16], [-165, -4], [-177, -4]], tilt: 0 },
];

/** The colors of the aura, from its depths to its hottest point, and the one of its sparks. */
export type Tones = { deep: Rgb; body: Rgb; bright: Rgb; core: Rgb; spark: Rgb };

/** Everything a part needs to draw itself. */
export type Skin = { pen: Pen; ink: Ink; look: Look; tones: Tones };

const tone = ({ ink }: Skin, level: number): string => ink.skin[Math.round(clamp(level) * (TONES - 1))]!;

/**
 * Planes that do not lie over each other can wait here, and those in the same light are then painted
 * as one shape. That is much less work than one muscle after the other.
 */
class Planes {
  private readonly grounds = new Map<string, Path2D>();
  private readonly lights = new Map<string, Path2D>();

  add(points: Point[], color: string, lit: boolean): void {
    const list = lit ? this.lights : this.grounds;
    let path = list.get(color);
    if (!path) list.set(color, (path = new Path2D()));
    blob(points, path);
  }

  paint(pen: Pen): void {
    for (const list of [this.grounds, this.lights]) for (const [color, path] of list) pen.fill(path, color);
  }
}

/** The same tones, in steps that are easier to share. */
const shared = (level: number): number => Math.round(level * 13) / 13;

/** One muscle: a plane in the light it stands in, with a brighter part where it turns to the light. */
function plane(skin: Skin, points: Point[], light: number, relief = 1, planes?: Planes): void {
  const { pen, look } = skin;
  const level = planes ? shared(light) : light;
  const calm = 0.31 + level * 0.1;
  const paint = (shape: Point[], color: string, lit: boolean) => (planes ? planes.add(shape, color, lit) : pen.fill(blob(shape), color));
  paint(points, tone(skin, mix(calm, level, look.cut)), false);
  if (!pen.fine || look.cut < 0.12) return;
  let [x, y] = [0, 0];
  for (const point of points) {
    x += point[0] / points.length;
    y += point[1] / points.length;
  }
  const lit = points.map(([px, py]): Point => [x + (px - x) * 0.7 - 0.55 * relief, y + (py - y) * 0.7 - 0.7 * relief]);
  paint(lit, tone(skin, mix(calm + 0.02, level + 0.05 + 0.12 * level, look.cut)), true);
}

/** Everything between the neck and the belt. */
export function drawTorso(skin: Skin, bones: Skeleton, torso: Torso): void {
  const { pen, look } = skin;
  const { body } = bones;
  const { build, cut } = look;
  const { at, edge, level, seen } = torso;
  const neck = mix(4.6, 8.4, build);
  const slope = mix(0.6, 4.4, build);

  /* The whole shape first. It is the shadow all the planes lie in. */
  const outline = new Path2D();
  const heights = [-8, -2, 4, 10, 16, 22, 28, 34, 40, 44];
  const near = heights.map((up) => edge(-1, up));
  const far = heights.map((up) => edge(1, up)).reverse();
  const [nearTop, farTop] = [bones.nearArm.start, bones.farArm.start];
  const lift = (point: Point, by: number): Point => [point[0] + (body(0, 1)[0] - body(0, 0)[0]) * by, point[1] - by];
  go(outline, near[0]!);
  flow(outline, [...near, lift(nearTop, 2.4)]);
  arc(outline, between(lift(nearTop, 3.4 + slope * 0.7), body(-neck, SHOULDER + 5 + slope), 0.4), body(-neck * 1.3, SHOULDER + 5.5 + slope), body(-neck, SHOULDER + 13));
  to(outline, body(neck, SHOULDER + 13));
  arc(outline, body(neck * 1.3, SHOULDER + 5.5 + slope), between(lift(farTop, 3.4 + slope * 0.7), body(neck, SHOULDER + 5 + slope), 0.4), lift(farTop, 2.4));
  flow(outline, [lift(farTop, 2.4), ...far]);
  outline.closePath();
  pen.fill(outline, tone(skin, mix(0.32, 0.12, cut)));

  /* Soft light over the whole trunk, which is all a slender body shows. */
  const { ctx } = pen;
  const [lx, ly] = edge(-1, 30);
  const [rx, ry] = edge(1, 30);
  const wash = ctx.createLinearGradient(lx, ly, rx, ry);
  wash.addColorStop(0, tone(skin, 0.52));
  wash.addColorStop(0.55, tone(skin, 0.34));
  wash.addColorStop(1, tone(skin, 0.12));
  ctx.globalAlpha = mix(0.9, 0.16, cut);
  pen.fill(outline, wash);
  ctx.globalAlpha = 1;

  const planes = new Planes();
  /** A muscle on the near side, or its mirror image on the far side. */
  const muscle = (places: Place[], tilt: number, relief = 1) => {
    if (!places.some(([around, up]) => seen(around, up))) return;
    let [around, up] = [0, 0];
    for (const place of places) {
      around += place[0] / places.length;
      up += place[1] / places.length;
    }
    plane(skin, places.map(([a, u]) => at(a, u)), level(around, up, tilt), relief, planes);
  };
  const both = (places: Place[], tilt: number, relief = 1) => {
    muscle(mirror(places), tilt, relief);
    muscle(places, tilt, relief);
  };

  if (cut > 0.08) {
    /* Between neck and shoulders. */
    for (const side of [1, -1] as const) {
      const top = side < 0 ? nearTop : farTop;
      const inner = body(side * neck * 0.7, SHOULDER + 11);
      const points = [inner, body(side * neck * 1.25, SHOULDER + 6 + slope), between(lift(top, 3 + slope * 0.6), body(side * neck, SHOULDER + 5 + slope), 0.35), lift(top, 1.4), between(top, body(side * 4, SHOULDER), 0.45), body(side * 3.4, SHOULDER + 1)];
      plane(skin, points, side < 0 ? 0.5 : 0.24, 1, planes);
    }
  }
  if (cut > 0.05) {
    for (const { places, tilt } of BACK) {
      muscle(places, tilt);
      muscle(places.map(([a, u]) => [-360 - a, u]), tilt);
    }
    both(WING, -0.05);
    both(FLANK, 0.05);
    for (const rib of RIBS) both(rib, 0.05, 0.5);
    for (const row of BELLY) both(row, 0.02, 0.6);
    both(CHEST, 0.24, 1.5);
  }
  planes.paint(pen);
  if (!pen.fine) return;
  /* What shows on a slender body as well: collarbones, the lower line of the chest, the middle line. */
  const thin = mix(0.65, 1, cut);
  for (const side of [1, -1] as const) {
    const bone = [at(side * 5, 45.2), at(side * 26, 46.4), at(side * 52, 47.6)];
    if (seen(side * 20, 45)) {
      pen.line(bone.map(([x, y]): Point => [x + 0.4, y + 0.9]), tone(skin, 0.06), 0.9);
      pen.line(bone, tone(skin, side < 0 ? 0.66 : 0.4), 0.7);
    }
    if (cut < 0.5 && seen(side * 30, 30)) pen.line([at(side * 8, 30.6), at(side * 34, 29), at(side * 62, 33)], tone(skin, 0.14), thin);
  }
  if (seen(0, 20)) pen.line([at(0, 42), at(0, 26), at(0, 6)], tone(skin, 0.05), mix(0.4, 1.1, cut));
}

/**
 * Cracks that light shines through. They start at the heart and follow the grooves between the
 * muscles, so they explain the body and do not lie across it.
 */
const CRACKS: Place[][] = [
  [[-4, 37], [-9, 33.4], [-7, 30], [-20, 27.2], [-38, 27.6], [-52, 24.4], [-60, 26]],
  [[-20, 27.2], [-29, 23.6], [-30.5, 17.4], [-34, 13.6], [-32, 7]],
  [[-4, 37], [-15, 40.6], [-22, 39.4], [-36, 43.6], [-47, 42]],
  [[-36, 43.6], [-44, 46]],
  [[5, 36], [9, 31.4], [22, 27.4], [33, 21], [31, 13], [35, 7]],
  [[5, 36], [18, 40.4], [34, 39], [46, 43.6]],
];

/** One crack, thick where it starts and gone where it ends. */
function crack(pen: Pen, points: Point[], wide: number, color: string): void {
  const last = points.length - 1;
  const [near, far]: [Point[], Point[]] = [[], []];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)]!;
    const [bx, by] = points[Math.min(last, i + 1)]!;
    const long = Math.hypot(bx - ax, by - ay) || 1;
    const w = wide * (1 - i / last) ** 0.7 * (i % 2 ? 1 : 0.62);
    near.push([x - ((by - ay) / long) * w, y + ((bx - ax) / long) * w]);
    far.unshift([x + ((by - ay) / long) * w, y - ((bx - ax) / long) * w]);
  });
  const path = new Path2D();
  go(path, near[0]!);
  for (const point of [...near.slice(1), ...far]) to(path, point);
  path.closePath();
  pen.fill(path, color);
}

export function drawCracks({ pen, look, tones }: Skin, torso: Torso, live: number): void {
  if (look.marks <= 0) return;
  const { ctx } = pen;
  const wide = mix(0.35, 0.72, look.marks);
  const paint = (points: Point[]) => {
    ctx.globalAlpha = clamp(look.marks * 1.2) * live * 0.34;
    crack(pen, points, wide * 3.4, css(tones.body));
    ctx.globalAlpha = clamp(look.marks * 1.4) * live;
    crack(pen, points, wide, css(tones.core));
  };
  for (const places of CRACKS) if (places.every(([around, up]) => torso.seen(around, up))) paint(places.map(([around, up]) => torso.at(around, up)));
  ctx.globalAlpha = 1;
}

/** The same light, further along the arm. */
export function drawArmCracks({ pen, look, tones }: Skin, arm: ArmShape, live: number): void {
  if (look.marks < 0.5) return;
  const { ctx } = pen;
  const f = arm.bends >= 0 ? 1 : -1;
  for (const marks of [
    [[0.5, 0.02], [0.62, 0.12], [0.74, -0.04], [0.92, 0.12], [1.02, 0.3]],
    [[0.62, 0.12], [0.7, 0.42], [0.84, 0.5]],
  ] as Mark[][]) {
    const points = marks.map(([share, across]) => arm.upper(share, across * f));
    ctx.globalAlpha = look.marks * live * 0.34;
    crack(pen, points, 2.2, css(tones.body));
    ctx.globalAlpha = look.marks * live;
    crack(pen, points, 0.66, css(tones.core));
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------------ arms */

/** Half the width of an arm, slender and grown, at places along the upper arm and the forearm. */
const ALONG_UPPER = [0, 0.17, 0.38, 0.6, 0.82, 1];
const ALONG_FORE = [0.12, 0.3, 0.52, 0.76, 1];
const ARM = {
  bone: [
    [3.7, 4.1, 3.6, 3.2, 2.9, 2.9, 3, 3.1, 2.8, 2.3, 1.95],
    [8.4, 9, 7.4, 6.6, 5.6, 5.3, 6, 6.7, 5.8, 4.2, 3.2],
  ],
  /** What the front of the arm adds, and the back of it. */
  front: [0, 0, 0.9, 2.3, 1.3, 0.2, 0.9, 0.8, 0.3, 0, 0],
  back: [0, 0.6, 1.9, 1.7, 0.4, 0, 0.1, 0.5, 0.4, 0, 0],
} as const;

export type ArmShape = {
  limb: Limb;
  points: Point[];
  left: number[];
  right: number[];
  /** Which side of the upper arm bends: 1 is to the left of its direction, -1 to the right. */
  bends: number;
  /** A point on the upper arm or the forearm, from its start (0) to its end (1), across from -1 to 1. */
  upper: (share: number, across: number) => Point;
  fore: (share: number, across: number) => Point;
  /** Half the width of the forearm at a share of it. */
  half: (share: number) => number;
};

export function armOf(limb: Limb, build: number): ArmShape {
  const { start, joint, end } = limb;
  const long = Math.hypot(joint[0] - start[0], joint[1] - start[1]) || 1;
  const n: Point = [-(joint[1] - start[1]) / long, (joint[0] - start[0]) / long];
  const reach = Math.hypot(end[0] - joint[0], end[1] - joint[1]) || 1;
  const m: Point = [-(end[1] - joint[1]) / reach, (end[0] - joint[0]) / reach];
  // An arm that is almost straight shows its front to the right, which is where the figure looks.
  const bent = ((end[0] - joint[0]) * n[0] + (end[1] - joint[1]) * n[1]) / reach;
  const sure = smooth(clamp(Math.abs(bent) / 0.5));
  const bends = mix(-0.75, Math.sign(bent), sure);
  const flexed = clamp(Math.abs(bent));
  const share = (bends + 1) / 2;
  const base = ARM.bone[0].map((slim, i) => mix(slim, ARM.bone[1][i]!, build));
  const grown = smooth(build);
  const front = ARM.front.map((much, i) => much * grown * (i === 3 || i === 2 ? mix(0.75, 1.5, flexed) : 1));
  const back = ARM.back.map((much) => much * grown);
  const left = base.map((half, i) => half + mix(back[i]!, front[i]!, share));
  const right = base.map((half, i) => half + mix(front[i]!, back[i]!, share));
  const points = [...ALONG_UPPER.map((at) => between(start, joint, at)), ...ALONG_FORE.map((at) => between(joint, end, at))];
  // The outside of a bent elbow is a corner, and the inside a fold.
  const half = (list: number[], from: number[], offset: number, at: number) => {
    let i = 0;
    while (i < from.length - 2 && at > from[i + 1]!) i++;
    return mix(list[offset + i]!, list[offset + i + 1]!, clamp((at - from[i]!) / (from[i + 1]! - from[i]!)));
  };
  return {
    limb,
    points,
    left,
    right,
    bends,
    upper: (at, across) => {
      const [x, y] = between(start, joint, at);
      const w = across * half(across > 0 ? left : right, ALONG_UPPER, 0, clamp(at));
      return [x + n[0] * w, y + n[1] * w];
    },
    fore: (at, across) => {
      const [x, y] = between(joint, end, at);
      const w = across * half(across > 0 ? left : right, ALONG_FORE, ALONG_UPPER.length, clamp(at, 0.12, 1));
      return [x + m[0] * w, y + m[1] * w];
    },
    half: (at) => (half(left, ALONG_FORE, ALONG_UPPER.length, clamp(at, 0.12, 1)) + half(right, ALONG_FORE, ALONG_UPPER.length, clamp(at, 0.12, 1))) / 2,
  };
}

type Mark = [share: number, across: number];

/** Drawn for an arm whose front is on the left of its direction. Across is mirrored for the other one. */
const FRONT_ARM: Mark[] = [[0.42, 0.16], [0.5, 0.8], [0.68, 1.02], [0.88, 0.84], [1.0, 0.4], [0.9, 0.1], [0.66, 0]];
const BACK_ARM: Mark[] = [[0.32, -0.3], [0.42, -0.94], [0.62, -1.02], [0.82, -0.84], [0.95, -0.42], [0.76, -0.12], [0.5, -0.1]];
const FORE_FRONT: Mark[] = [[-0.1, 0.5], [0.06, 0.98], [0.3, 1], [0.56, 0.78], [0.8, 0.4], [0.56, 0.08], [0.18, 0.04]];
const FORE_BACK: Mark[] = [[0.04, -0.5], [0.16, -0.98], [0.38, -0.98], [0.62, -0.76], [0.82, -0.36], [0.58, -0.08], [0.2, -0.1]];

const levelOf = (from: Point, until: Point, across: number): number => {
  const long = Math.hypot(until[0] - from[0], until[1] - from[1]) || 1;
  const s = clamp(across, -1, 1) * 0.92;
  return lightOn((-(until[1] - from[1]) / long) * s, ((until[0] - from[0]) / long) * s, Math.sqrt(1 - s * s));
};

/** One half of the arm. The shoulder is drawn on its own, over the chest. */
export function drawArm(skin: Skin, arm: ArmShape, half: "upper" | "fore", deep: boolean): void {
  const { pen, look } = skin;
  const { limb, points, left, right, bends } = arm;
  const dim = deep ? 0.52 : 1;
  const base = tone(skin, mix(0.34, 0.13, look.cut) * (deep ? 0.7 : 1));
  const elbow = ALONG_UPPER.length - 1;
  const part = <T>(list: T[]) => (half === "upper" ? list.slice(0, elbow + 1) : list.slice(elbow));
  pen.fill(tube(part(points), part(left), half === "upper" ? 0.8 : 1, part(right)), base);
  if (look.cut < 0.5) {
    // A slender arm is one soft shape, lit along its side.
    pen.ctx.globalAlpha = (1 - look.cut * 2) * 0.8;
    pen.fill(tube(part(points).map(([x, y]): Point => [x - 0.5, y - 0.3]), part(left).map((w) => w * 0.62), 0.6, part(right).map((w) => w * 0.62)), tone(skin, 0.4 * dim));
    pen.ctx.globalAlpha = 1;
  }
  const muscle = (marks: Mark[], place: (share: number, across: number) => Point, from: Point, until: Point, relief = 1) => {
    const facing = bends >= 0 ? 1 : -1;
    // Seen from the front, both muscles move towards the middle of the arm.
    const turned = mix(0.45, 0, Math.abs(bends)) * facing;
    let middle = 0;
    const shape = marks.map(([share, across]): Point => {
      const s = across * facing - turned;
      middle += s / marks.length;
      return place(share, clamp(s, -1.02, 1.02));
    });
    plane(skin, shape, levelOf(from, until, middle) * dim, relief, planes);
  };
  if (look.cut < 0.08 && !pen.fine) return;
  const planes = new Planes();
  if (half === "fore") {
    muscle(FORE_BACK, arm.fore, limb.joint, limb.end, 0.7);
    muscle(FORE_FRONT, arm.fore, limb.joint, limb.end, 0.7);
  } else {
    muscle(BACK_ARM, arm.upper, limb.start, limb.joint);
    muscle(FRONT_ARM, arm.upper, limb.start, limb.joint);
  }
  planes.paint(pen);
}

/** The cap of the shoulder. Out is the side away from the neck: 1 is to the left of the arm's direction. */
export function drawShoulder(skin: Skin, arm: ArmShape, out: 1 | -1, deep: boolean): void {
  const { pen, look } = skin;
  const { start, joint } = arm.limb;
  const long = Math.hypot(joint[0] - start[0], joint[1] - start[1]) || 1;
  const [ux, uy] = [(joint[0] - start[0]) / long, (joint[1] - start[1]) / long];
  const size = mix(4.3, 9.9, look.build);
  const drop = mix(10, 16, look.build);
  const place = (along: number, across: number): Point => [start[0] + ux * along * drop - uy * across * size * out, start[1] + uy * along * drop + ux * across * size * out];
  const dim = deep ? 0.55 : 1;
  const cap: Mark[] = [[-0.4, -0.5], [-0.5, 0.1], [-0.36, 0.74], [0, 1.06], [0.42, 0.98], [0.86, 0.46], [1.06, 0.02], [0.8, -0.36], [0.4, -0.78], [0, -0.86]];
  pen.fill(blob(cap.map(([along, across]) => place(along, across))), tone(skin, mix(0.34, 0.13, look.cut) * dim));
  const light = (across: number) => levelOf(start, joint, across * out) * dim;
  const heads: [Mark[], number][] = [
    // Three heads that run together above the arm.
    [[[-0.2, -0.62], [-0.3, -0.24], [0.2, -0.2], [0.94, 0], [0.7, -0.38], [0.3, -0.72]], -0.4],
    [[[-0.34, -0.3], [-0.42, 0.14], [-0.3, 0.6], [0.12, 0.72], [0.6, 0.42], [0.98, 0.06], [0.4, -0.16]], 0.2],
    [[[-0.2, 0.66], [0.02, 0.98], [0.4, 0.92], [0.78, 0.46], [0.5, 0.5], [0.14, 0.78]], 0.86],
  ];
  for (const [marks, across] of heads) plane(skin, marks.map(([along, s]) => place(along, s)), light(across) + (deep ? 0 : 0.06), 1.1);
}

/** A hand at the end of an arm: a fist, an open hand, or anything between them. */
export function drawHand({ pen, ink, look }: Skin, [x, y]: Point, slope: number, open: number, deep: boolean): void {
  const size = mix(0.9, 1.16, look.build);
  const [c, s] = [Math.cos(slope) * size, Math.sin(slope) * size];
  const at = (u: number, v: number): Point => [x + u * c - v * s, y + u * s + v * c];
  const length = mix(8, 14.6, open);
  const tip = mix(3.7, 1.3, open);
  const path = new Path2D();
  go(path, at(-1.5, -2.9));
  arc(path, at(1, -4), at(4, -4.4), at(6.4, -3.9));
  arc(path, at(length - 1, -mix(4, 2.7, open)), at(length + 0.6, -tip), at(length, 0));
  arc(path, at(length + 0.4, tip), at(length - 2, mix(4, 2.9, open)), at(6, 3.7));
  arc(path, at(4, 4.2), at(1, 3.6), at(-1.5, 2.9));
  path.closePath();
  const [flesh, edge, mark] = deep ? [ink.skin[5]!, ink.skin[8]!, ink.skin[1]!] : [ink.skin[10]!, ink.skin[16]!, ink.skin[3]!];
  pen.part(path, flesh, edge, 0.7);
  // The palm stays wrapped, the fingers are free.
  const palm = new Path2D();
  go(palm, at(-1.6, -3));
  arc(palm, at(0.6, -4), at(2.6, -4.3), at(4.4, -4.1));
  bow(palm, at(5.2, 0), at(4, 4));
  arc(palm, at(2.4, 4), at(0.4, 3.5), at(-1.6, 3));
  palm.closePath();
  pen.fill(palm, deep ? ink.wrapDeep : ink.wrap);
  if (!pen.fine) return;
  // Fingers, and a thumb that lies across a fist and leaves an open hand.
  for (const v of [-1.7, 0.1, 1.9]) pen.line([at(mix(5.4, 6.6, open), v), at(length - mix(0.4, 2.2, open), v * mix(1, 0.6, open))], mark, 0.55);
  pen.line([at(1.4, -2.6), at(mix(4.4, 5, open), -mix(1.8, 5.6, open)), at(mix(6.4, 8.4, open), -mix(0.2, 6, open))], mark, mix(1, 0.6, open));
  if (open > 0.5) pen.line([at(1.4, -3.2), at(4.4, -5.4), at(7.6, -5.9)], flesh, 2);
}
