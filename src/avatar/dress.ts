import type { ArmShape, Skin, Torso } from "./body.ts";
import type { Cloth, Strand } from "./cloth.ts";
import { between, clamp, css, mix, type Point } from "./math.ts";
import { arc, bow, flow, go, sides, to, tube } from "./outline.ts";
import type { Pose } from "./pose.ts";
import { along, SHOULDER, type Limb, type Skeleton } from "./rig.ts";

/* What the warrior wears. Every piece takes its place from the body, so it grows and moves with it. */

const strandPoints = (strand: Strand, from = 0): Point[] => Array.from({ length: strand.count - from }, (_, i) => strand.at(i + from));

/** The line that runs between two hems. */
const amid = (a: Strand, b: Strand, share: number, from: number, until: number): Point[] => {
  const points: Point[] = [];
  for (let i = from; i <= until; i++) points.push(between(a.at(i), b.at(i), share));
  return points;
};

/** A torn hem from one corner to the other. Up is the way back along the cloth. */
const TEETH = [0.35, 0.95, 0.2, 0.7, 0.05, 1, 0.45, 0.85, 0.15, 0.6];
function hem(path: Path2D, from: Point, until: Point, up: Point, torn: number, count: number, seed: number): void {
  const pick = (i: number) => TEETH[i % TEETH.length]!;
  const wide = Array.from({ length: count }, (_, i) => 0.55 + pick(i * 3 + seed));
  const all = wide.reduce((sum, one) => sum + one, 0);
  const at = (share: number, high: number): Point => {
    const [x, y] = between(from, until, share);
    return [x + up[0] * high, y + up[1] * high];
  };
  let done = 0;
  let before = from;
  wide.forEach((one, i) => {
    const [a, b] = [done / all, (done + one) / all];
    done += one;
    const tip = at(mix(a, b, 0.4 + 0.4 * pick(i * 7 + seed)), -torn * 0.5 * pick(i + seed * 3));
    const notch = i === count - 1 ? until : at(b, torn * (0.5 + 1.15 * pick(i * 3 + seed + 1)));
    // A strip hangs in a curve on one side and is torn straight on the other.
    bow(path, [mix(before[0], tip[0], 0.3), mix(before[1], tip[1], 0.75)], tip);
    bow(path, [mix(tip[0], notch[0], 0.75), mix(tip[1], notch[1], 0.45)], notch);
    before = notch;
  });
}

/** Cloth that has been in the fire for long: its end glows in the color of the aura. */
function singe({ pen, look, tones }: Skin, path: Path2D, [x0, y0]: Point, [x1, y1]: Point, much: number): void {
  if (look.trim <= 0.2 || much <= 0) return;
  const glow = pen.ctx.createLinearGradient(x0, y0, x1, y1);
  glow.addColorStop(0, css(tones.deep, 0));
  glow.addColorStop(0.62, css(tones.deep, 0.34 * look.trim * much));
  glow.addColorStop(1, css(tones.body, 0.8 * look.trim * much));
  pen.fill(path, glow);
}

/* ------------------------------------------------------------------ the scarf's tails */

export function drawTails({ pen, ink, look, tones }: Skin, cloth: Cloth): void {
  const { ctx, fine } = pen;
  for (let n = look.tails - 1; n >= 0; n--) {
    const points = strandPoints(cloth.tails[n]!);
    const last = points.length - 1;
    const wide = (n >= 2 ? 3.6 : 5) * (n % 2 ? 0.86 : 1);
    const half = points.map((_, i) => {
      const share = i / last;
      return wide * Math.min(1, 0.55 + share * 1.6) * (share > 0.8 ? 1 - (share - 0.8) * 4.4 : 1) * (0.86 + 0.14 * Math.sin(i * 1.1 + n));
    });
    pen.part(tube(points, half), n % 2 ? ink.scarfDeep : ink.scarf, ink.scarfEdge, 0.8);
    if (look.torn > 0.3) {
      // A second point, torn from the side.
      const [side] = sides(points, half);
      const rip = new Path2D();
      const at = last - 3;
      go(rip, side[at]!);
      to(rip, [side[at + 2]![0] * 2 - points[at + 2]![0], side[at + 2]![1] * 2 - points[at + 2]![1] + 1.5]);
      to(rip, points[at + 1]!);
      rip.closePath();
      pen.fill(rip, n % 2 ? ink.scarfDeep : ink.scarf);
    }
    if (fine) pen.line(points.slice(1, -1).map(([x, y], i): Point => [x, y + half[i + 1]! * 0.25]), n % 2 ? ink.void : ink.scarfDeep, 0.8);
    if (look.trim <= 0.2) continue;
    // The ends turn into light, further up with every stage.
    const start = Math.round(mix(11, n >= 2 ? 3 : 6, look.trim));
    const end = points.slice(start);
    if (end.length < 3) continue;
    const [x0, y0] = end[0]!;
    const [x1, y1] = end.at(-1)!;
    const glow = ctx.createLinearGradient(x0, y0, x1, y1);
    glow.addColorStop(0, css(tones.deep, 0));
    glow.addColorStop(0.5, css(tones.body, 0.8 * look.trim));
    glow.addColorStop(1, css(tones.bright, look.trim));
    pen.fill(tube(end, half.slice(start)), glow);
  }
}

/* ------------------------------------------------------------------ waist cloth */

/** The part that hangs behind the legs. */
export function drawBackCloth(skin: Skin, bones: Skeleton, cloth: Cloth): void {
  const { pen, ink, look, tones } = skin;
  const { body, hipBreadth: hips } = bones;
  const { nearSide, farSide, back } = cloth;
  const last = back.count - 1;
  const top = look.belt + 4;
  const path = new Path2D();
  go(path, body(-10.5 * hips, top));
  flow(path, [body(-10.5 * hips, top), ...strandPoints(nearSide)]);
  const up = (strand: Strand): Point => [strand.at(last - 1)[0] - strand.at(last)[0], strand.at(last - 1)[1] - strand.at(last)[1]];
  if (look.torn > 0.1) {
    hem(path, nearSide.at(last), back.at(last), up(back), look.torn * 0.9, 4, 2);
    hem(path, back.at(last), farSide.at(last), up(back), look.torn * 0.9, 4, 5);
  } else {
    bow(path, between(nearSide.at(last - 1), back.at(last), 0.55), back.at(last));
    bow(path, between(farSide.at(last - 1), back.at(last), 0.55), farSide.at(last));
  }
  flow(path, [...strandPoints(farSide).reverse(), body(10.5 * hips, top)]);
  path.closePath();
  pen.part(path, ink.coatDeep);
  if (look.lining <= 0) return;
  const [x, y] = back.at(0);
  const [, y1] = back.at(last);
  const glow = pen.ctx.createLinearGradient(x, y + 6, x, y1);
  glow.addColorStop(0, css(tones.deep, 0.5 * look.lining));
  glow.addColorStop(0.5, css(tones.deep, 0.3 * look.lining));
  glow.addColorStop(1, css(tones.body, 0.3 * look.lining));
  pen.fill(path, glow);
}

/** The two parts that fall over the hips. Seen from the front they stand open. */
export function drawFrontCloth(skin: Skin, bones: Skeleton, cloth: Cloth, sit: number): void {
  const { pen, ink, look } = skin;
  const { body, hipBreadth: hips, front } = bones;
  const { nearSide, nearEdge, farEdge, farSide } = cloth;
  const last = nearSide.count - 1;
  const [, lit2] = ink.light;
  const top = look.belt + 4;
  const wide = mix(10.4, 12.4, look.build);
  for (const [outer, inner, side, deep] of [
    [farSide, farEdge, 1, true],
    [nearSide, nearEdge, -1, false],
  ] as const) {
    const path = new Path2D();
    const from = body(side * wide * hips, top);
    const inside = body(side * 2.6 * hips + front * 5.5, top - 1);
    go(path, from);
    flow(path, [from, ...strandPoints(outer)]);
    if (look.torn > 0.1) hem(path, outer.at(last), inner.at(last), [outer.at(last - 1)[0] - outer.at(last)[0], outer.at(last - 1)[1] - outer.at(last)[1]], look.torn, 5, deep ? 1 : 4);
    else bow(path, between(outer.at(last - 1), inner.at(last), 0.62), inner.at(last));
    flow(path, [...strandPoints(inner).reverse(), inside]);
    path.closePath();
    pen.part(path, deep ? ink.fold : ink.coat, deep ? ink.coat : ink.coatEdge);
    if (sit < 0.5) singe(skin, path, between(outer.at(3), inner.at(3), 0.5), between(outer.at(last), inner.at(last), 0.5), deep ? 0.6 : 0.85);
    if (pen.fine && look.skirt > 22) {
      for (const [share, start] of [[0.3, 1], [0.66, 2]] as const) pen.line(amid(outer, inner, share, start, last - (share > 0.5 ? 0 : 1)), deep ? ink.coatDeep : ink.fold, 1.3);
      pen.line(amid(outer, inner, 0.2, 1, last - 2), deep ? ink.coat : ink.coatEdge, 0.5);
    }
    if (look.trim > 0.2) {
      // On the floor the hem is seen from the side, and a line of light there would look like a wire.
      pen.line(strandPoints(inner, 1), css(lit2, clamp(look.trim * 1.1) * (deep ? 0.6 : 0.92) * (1 - 0.85 * clamp(sit))), mix(0.7, 1.3, look.trim));
    }
  }
}

/** Seated, the coat lies on the floor all around the legs. */
export function drawPool({ pen, ink, look, tones }: Skin, pose: Pose): void {
  const spread = clamp((pose.sit - 0.5) * 2);
  if (spread <= 0 || look.skirt < 20) return;
  const reach = mix(24, 36 + look.skirt * 0.26, spread);
  const deep = mix(2, 5.5 + look.skirt * 0.05, spread);
  const middle: Point = [pose.hipX - 2, 0.5 - pose.rise];
  // It fell there, so no side of it is like another.
  const at = (share: number, far: number): Point => {
    const turn = share * Math.PI * 2;
    const fell = far * (1 + 0.13 * Math.sin(turn * 3 + 0.6) + 0.09 * Math.sin(turn * 5 + 2.2));
    return [middle[0] + Math.cos(turn) * reach * fell, middle[1] + Math.sin(turn) * deep * fell];
  };
  const count = 20;
  const torn = mix(0.05, 0.22, look.torn);
  const rim = Array.from({ length: count + 1 }, (_, i) => at(i / count, 1 + (TEETH[((i % count) * 3) % TEETH.length]! - 0.4) * torn * (i % 2 ? 1 : -1)));
  const path = new Path2D();
  go(path, rim[0]!);
  for (let i = 1; i <= count; i++) bow(path, between(at((i - 0.7) / count, 1), rim[i]!, 0.3), rim[i]!);
  path.closePath();
  pen.part(path, ink.coatDeep, ink.coat, 0.9);
  if (look.trim > 0.2) {
    // Its ends glow like those of the coat, most of all in front.
    const glow = pen.ctx.createLinearGradient(0, middle[1], 0, middle[1] + deep * 1.2);
    glow.addColorStop(0, css(tones.deep, 0));
    glow.addColorStop(1, css(tones.body, 0.6 * look.trim));
    pen.fill(path, glow);
  }
  if (!pen.fine) return;
  for (let i = 1; i < count / 2; i++) pen.line([at(i / count + 0.02, 0.45), at(i / count + 0.004, 0.7), at(i / count, 0.94)], i % 3 ? ink.void : ink.coatEdge, i % 3 ? 1 : 0.6);
}

/** The cape that hangs from the guard on the far shoulder. */
export function drawCape(skin: Skin, bones: Skeleton, cloth: Cloth): void {
  const { pen, ink, look } = skin;
  if (look.cape <= 0) return;
  const [inner, outer] = cloth.cape;
  const last = inner.count - 1;
  const { body } = bones;
  const path = new Path2D();
  go(path, body(-2, SHOULDER + 4));
  flow(path, [body(-2, SHOULDER + 4), ...strandPoints(inner)]);
  hem(path, inner.at(last), outer.at(last), [inner.at(last - 1)[0] - inner.at(last)[0], inner.at(last - 1)[1] - inner.at(last)[1]], look.torn * 1.1, 5, 3);
  flow(path, [...strandPoints(outer).reverse(), bones.farArm.start]);
  path.closePath();
  pen.part(path, ink.coatDeep, ink.fold, 1);
  singe(skin, path, between(inner.at(2), outer.at(2), 0.5), between(inner.at(last), outer.at(last), 0.5), 0.8);
  if (!pen.fine) return;
  for (const share of [0.28, 0.56, 0.8]) pen.line(amid(inner, outer, share, 1, last - 1), ink.void, 1.2);
}

/* ------------------------------------------------------------------ legs */

export function drawLeg({ pen, ink, look }: Skin, limb: Limb, toe: number, pitch: number, deep: boolean): void {
  const { start, joint, end } = limb;
  const { build } = look;
  const points = along(limb);

  /* The boot. */
  const side = toe < 0 ? -1 : 1;
  const turned = Math.abs(toe);
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
  const size = mix(0.94, 1.12, build);
  const wide = mix(0.62, 1, turned);
  const drop = (1 - turned) * 2.2;
  const at = (x: number, y: number): Point => [end[0] + side * (x * wide * c + y * s) * size, end[1] + y * c - x * wide * s * size];
  const length = 10.5 + 7.5 * turned;
  const foot = new Path2D();
  go(foot, at(-4, -7));
  arc(foot, at(-4.6, -2), at(-7, 3), at(-6, 7.2));
  to(foot, at(length - 3, 7.4 + drop));
  arc(foot, at(length + 0.8, 7.2 + drop), at(length + 0.4, 4 + drop), at(length - 4.5, 2.6 + drop));
  arc(foot, at(8, 1), at(4.6, -1.5), at(4, -7));
  foot.closePath();
  pen.part(foot, deep ? ink.under : ink.coatDeep, deep ? ink.legsDeep : ink.legsEdge, 0.8);

  wound({ pen, ink }, between(joint, end, 0.24), between(joint, end, 0.99), (share) => (mix(4.1, 6.8, build) - share * mix(1.1, 2.4, build) + Math.sin(share * 3) * mix(0.2, 0.7, build)), 7, deep);

  const cloth: Point[] = [start, points[1]!, points[2]!, points[3]!, between(joint, end, 0.14), between(joint, end, 0.27), between(joint, end, 0.35)];
  const half = [6.6, 7.1, 6.6, 6, 6.4, 6.3, 4.2].map((slim, i) => mix(slim, [11, 12.6, 11.4, 9.4, 9.4, 8.8, 6]![i]!, build));
  pen.part(tube(cloth, half, 1), deep ? ink.legsDeep : ink.legs, deep ? ink.fold : ink.legsEdge);
  if (!pen.fine) return;
  const knee = points[3]!;
  pen.line([between(start, joint, 0.5), [knee[0] - 2, knee[1] - 6], between(joint, end, 0.26)], deep ? ink.void : ink.legsDeep, 1);
  pen.line([[knee[0] + 4, knee[1] - 5], [knee[0] + 2.5, knee[1] + 4], between(joint, end, 0.3)], deep ? ink.void : ink.legsDeep, 0.8);
}

/** Strips of cloth wound around a forearm or a shin, each one lying over the next. */
export function wound({ pen, ink }: Pick<Skin, "pen" | "ink">, from: Point, until: Point, half: (share: number) => number, turns: number, deep: boolean): void {
  const slope = Math.atan2(until[1] - from[1], until[0] - from[0]);
  const [dx, dy] = [Math.cos(slope + 1.86), Math.sin(slope + 1.86)];
  pen.part(tube([from, between(from, until, 0.34), between(from, until, 0.68), until], [half(0), half(0.34), half(0.68), half(1)]), deep ? ink.wrapDeep : ink.wrap, deep ? undefined : ink.wrapEdge, 0.7);
  if (!pen.fine) return;
  for (let i = 0; i < turns; i++) {
    const share = (i + 0.6) / turns;
    const [x, y] = between(from, until, share);
    const w = half(share) * 1.02;
    pen.line([[x - dx * w, y - dy * w], [x + dx * 0.1 + Math.cos(slope) * 0.9, y + dy * 0.1 + Math.sin(slope) * 0.9], [x + dx * w, y + dy * w]], deep ? ink.under : ink.wrapDeep, 0.7);
  }
}

/* ------------------------------------------------------------------ on the arms */

/** Wraps from the wrist up, and later a plate shaped like an arch that points at the elbow. */
export function drawBracer({ pen, ink, look }: Skin, arm: ArmShape, deep: boolean): void {
  const { joint, end } = arm.limb;
  const at = (share: number) => between(joint, end, share);
  const from = 1 - look.wraps;
  wound({ pen, ink }, at(from), at(1.03), (share) => arm.half(from + share * (1 - from)) + mix(0.7, 0.9, look.build), Math.round(3 + look.wraps * 4), deep);
  if (look.bracers <= 0) return;
  const [lit1, lit2] = ink.light;
  const slope = Math.atan2(end[1] - joint[1], end[0] - joint[0]);
  const [c, s] = [Math.cos(slope), Math.sin(slope)];
  const off = ([x, y]: Point, u: number, v: number): Point => [x + u * c - v * s, y + u * s + v * c];
  const foot = 0.94;
  const wide = (share: number) => arm.half(share) + 1.5;
  const plate = new Path2D();
  go(plate, off(at(foot), 0, -wide(foot)));
  arc(plate, off(at(0.74), 0, -wide(0.74) - 0.5), off(at(0.54), 0, -wide(0.54) - 0.2), off(at(0.36), -1, 0));
  arc(plate, off(at(0.54), 0, wide(0.54) + 0.2), off(at(0.74), 0, wide(0.74) + 0.5), off(at(foot), 0, wide(foot)));
  bow(plate, off(at(foot), 1.6, 0), off(at(foot), 0, -wide(foot)));
  plate.closePath();
  pen.part(plate, deep ? ink.fold : ink.metal, deep ? ink.coat : ink.metalEdge, 0.8);
  if (look.bracers > 0.9) for (const share of [0.58, 0.69, 0.8]) pen.line([off(at(share), 0, -wide(share) * 0.42), off(at(share), 0, wide(share) * 0.42)], css(look.trim > 0.7 ? lit1 : lit2, deep ? 0.6 : 0.95), 1.4);
}

/** The short loose sleeves of the first tunic. */
export function drawSleeve({ pen, ink, look }: Skin, arm: ArmShape, deep: boolean): void {
  const until = look.sleeves;
  if (until < 0.08) return;
  const { start, joint } = arm.limb;
  const half = mix(5.4, 9.5, look.build);
  const points = [start, between(start, joint, until * 0.36), between(start, joint, until * 0.72), between(start, joint, until)];
  pen.part(tube(points, [half * 1.02, half * 1.12, half * 1.14, half * 1.24], 1), deep ? ink.coatDeep : ink.coat, deep ? ink.fold : ink.coatEdge);
  if (!pen.fine || deep) return;
  pen.line([between(start, joint, until * 0.3), between(start, joint, until * 0.95)].map(([x, y]): Point => [x + 1.8, y]), ink.fold, 0.9);
}

/* ------------------------------------------------------------------ over the chest */

/** The tunic, from closed to a vest that only covers the sides. */
export function drawVest({ pen, ink, look }: Skin, bones: Skeleton, torso: Torso): void {
  if (!look.vest) return;
  const { open, belt } = look;
  const { at, edge, seen } = torso;
  const { body } = bones;
  const [, lit2] = ink.light;
  const ease = mix(2.1, 0.9, clamp(open * 1.6));
  const steps = [0, 0.18, 0.4, 0.65, 0.85, 1];
  const [high, low] = [SHOULDER + 1, belt - 1];
  /** Where the cloth ends, around the body, from the collar down to the belt. */
  const brim = (side: number, share: number) => (side < 0 ? mix(mix(-24, -56, open), mix(15, -78, open), share ** mix(0.9, 0.6, open)) : mix(mix(24, 52, open), mix(-26, 70, open), share ** mix(0.9, 0.6, open)));
  for (const side of [-1, 1] as const) {
    const collar = steps.map((share) => at(brim(side, share), mix(high, low, share), ease));
    const flank = steps.map((share) => {
      const up = mix(SHOULDER - 6, low, share);
      // Loose cloth bags a little over the belt.
      return edge(side, up, ease + (1 - open) * 2.2 * Math.sin(share * 2.7) ** 2);
    });
    const arm = side < 0 ? bones.nearArm.start : bones.farArm.start;
    const top = body(side * mix(6, 9.6, look.build), SHOULDER + mix(6.5, 9.4, look.build));
    const path = new Path2D();
    go(path, top);
    flow(path, [top, ...collar]);
    to(path, flank.at(-1)!);
    flow(path, [...flank].reverse());
    bow(path, [arm[0] + side * 1.5, arm[1] + 6], [arm[0] + side * 0.6, arm[1] - mix(3.6, 6.4, look.build)]);
    bow(path, between([arm[0], arm[1] - mix(3.6, 7.4, look.build)], top, 0.6), top);
    path.closePath();
    const deep = side > 0;
    pen.part(path, deep ? ink.fold : ink.coat, deep ? ink.coatDeep : ink.coatEdge);
    if (pen.fine) {
      const fold = (around: number, from: number, until: number, color: string, width: number) => seen(around, 20) && pen.line([at(around * side, from, ease), at((around + 5) * side, (from + until) / 2, ease), at((around - 6) * side, until, ease)], color, width);
      if (!deep) {
        fold(52, 36, belt + 3, ink.fold, 1);
        fold(76, 30, belt + 1, ink.coatDeep, 0.8);
      } else fold(56, 34, belt + 2, ink.coatDeep, 0.9);
    }
    // The collar is a band of its own.
    const band = [top, ...collar];
    pen.part(tube(band, band.map((_, i) => 1.9 - i * 0.12)), ink.under, deep ? ink.coatEdge : ink.legsEdge, 0.7);
    if (look.trim > 0.1) pen.line(band.map(([x, y]): Point => [x - side * 1.5, y]), css(lit2, clamp(look.trim * 1.6) * (deep ? 0.6 : 0.9)), 0.8);
  }
}

/** One strap from the far shoulder to the near hip, with a clasp on the breastbone. */
export function drawStrap({ pen, ink, look }: Skin, torso: Torso): void {
  if (!look.strap) return;
  const { at, seen } = torso;
  const [lit1, lit2] = ink.light;
  const way: [number, number][] = [[62, 46], [40, 42], [14, 36.5], [-14, 29], [-42, 19], [-68, 8]];
  const points = way.map(([around, up]) => at(around, up, 0.5));
  pen.part(tube(points, points.map(() => 2.3)), ink.under, ink.legsEdge, 0.8);
  if (pen.fine) pen.line(points, ink.coatEdge, 0.4);
  if (!seen(0, 33)) return;
  const [x, y] = at(-1, 33, 0.8);
  const clasp = new Path2D();
  go(clasp, [x, y - 5]);
  bow(clasp, [x + 4, y - 2], [x + 3.2, y + 2.4]);
  to(clasp, [x, y + 4.6]);
  to(clasp, [x - 3.2, y + 2.4]);
  bow(clasp, [x - 4, y - 2], [x, y - 5]);
  clasp.closePath();
  pen.part(clasp, ink.metal, ink.metalEdge, 0.8);
  pen.line([[x, y - 2.2], [x, y + 1.8]], css(look.trim > 0.8 ? lit1 : lit2, look.trim), 1.2);
}

/** Two plates and three spikes on the far shoulder. */
export function drawGuard({ pen, ink, look }: Skin, arm: ArmShape): void {
  if (!look.guard) return;
  const [, lit2] = ink.light;
  const [sx, sy] = arm.limb.start;
  const slope = Math.atan2(arm.limb.joint[1] - sy, arm.limb.joint[0] - sx) - Math.PI / 2;
  const [c, s] = [Math.cos(slope * 0.6), Math.sin(slope * 0.6)];
  const at = (u: number, v: number): Point => [sx + u * c - v * s, sy + u * s + v * c];
  const size = mix(1.06, 1.24, clamp((look.build - 0.7) / 0.3));
  for (const [u, tall, tilt] of [[-3, 8, -0.5], [3, 12, 1.5], [8.4, 9, 5]] as const) {
    const spike = new Path2D();
    go(spike, at((u - 2.1) * size, -6.4 * size));
    to(spike, at((u + tilt) * size, (-7.4 - tall) * size));
    to(spike, at((u + 2.1) * size, -5.6 * size));
    spike.closePath();
    pen.part(spike, ink.metal, ink.metalEdge, 0.7);
  }
  for (const [drop, wide] of [[9.5, 0.9], [4.6, 0.98], [-0.4, 1.02]] as const) {
    const w = size * wide;
    const path = new Path2D();
    go(path, at(-8 * w, 3 + drop));
    arc(path, at(-9 * w, -4 + drop), at(-5 * w, -9 + drop), at(1, -9.4 + drop));
    arc(path, at(7.4 * w, -9 + drop), at(11.4 * w, -3 + drop), at(11 * w, 4.6 + drop));
    bow(path, at(6.4 * w, 5 + drop), at(2.4 * w, 10.4 + drop));
    bow(path, at(-3.4 * w, 5 + drop), at(-8 * w, 3 + drop));
    path.closePath();
    pen.part(path, ink.metalDeep, ink.metalEdge, 0.9);
    const trim = new Path2D();
    go(trim, at(11 * w, 4.6 + drop));
    bow(trim, at(6.4 * w, 5 + drop), at(2.4 * w, 10.4 + drop));
    bow(trim, at(-3.4 * w, 5 + drop), at(-8 * w, 3 + drop));
    pen.stroke(trim, css(lit2, look.trim * 0.85), 0.9);
  }
}

/* ------------------------------------------------------------------ around the waist */

export function drawBelt({ pen, ink, look }: Skin, bones: Skeleton, torso: Torso, cloth: Cloth, pose: Pose): void {
  const { hipBreadth: hips, front, body } = bones;
  const [, lit2] = ink.light;
  const { belt } = look;
  const rope = look.sash < 20;

  /* The seat of the trousers, so nothing shows between belt and legs. */
  const seat = new Path2D();
  const heights = [belt + 3, belt - 3, -8];
  go(seat, torso.edge(-1, heights[0]!, 0.6));
  for (const up of heights) to(seat, torso.edge(-1, Math.max(-8, up), 0.6));
  for (const up of heights.reverse()) to(seat, torso.edge(1, Math.max(-8, up), 0.6));
  seat.closePath();
  if (pose.sit < 0.5) pen.fill(seat, ink.legsDeep);

  const [tone, edge, deep] = rope ? [ink.wrap, ink.wrapEdge, ink.wrapDeep] : [ink.scarf, ink.scarfEdge, ink.scarfDeep];
  const strip = (strand: Strand, wide: number, color: string, rim: string) => {
    const points = strandPoints(strand);
    pen.part(tube(points, points.map((_, i) => wide * (0.6 + 0.5 * (i / (points.length - 1))))), color, rim, 0.7);
    if (look.trim > 0.55) pen.line([strand.at(4), strand.at(5)], css(lit2, look.trim), 1.2);
  };
  strip(cloth.sash[1]!, rope ? 1.4 : 3, deep, tone);
  strip(cloth.sash[0]!, rope ? 1.6 : 3.5, tone, edge);

  const [low, high] = rope ? [belt - 2, belt + 2.6] : [belt - 5, belt + 5.4];
  const ease = 1.2;
  const path = new Path2D();
  go(path, torso.edge(-1, low, ease));
  arc(path, torso.at(-50, low - 2.6, ease), torso.at(30, low - 3.2, ease), torso.edge(1, low, ease));
  to(path, torso.edge(1, high, ease));
  arc(path, torso.at(30, high - 2.8, ease), torso.at(-50, high - 2.2, ease), torso.edge(-1, high, ease));
  path.closePath();
  pen.part(path, tone, edge, 0.8);
  if (pen.fine && !rope) {
    pen.line([torso.edge(-1, belt - 1.6, ease), torso.at(-6, belt - 4.4, ease), torso.edge(1, belt - 2, ease)], deep, 0.9);
    pen.line([torso.edge(-1, belt + 2.4, ease), torso.at(6, belt - 0.6, ease), torso.edge(1, belt + 1.8, ease)], deep, 0.9);
  }
  const knot = body(-6.5 * hips + front * 3, belt);
  const tie = new Path2D();
  tie.ellipse(knot[0], knot[1], rope ? 2.6 : 4.5, rope ? 2.2 : 3.8, bones.neckSlope + 0.35, 0, Math.PI * 2);
  pen.part(tie, tone, edge, 0.8);
}
