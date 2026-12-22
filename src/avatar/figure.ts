import type { Cloth, Strand } from "./cloth.ts";
import type { Form } from "./forms.ts";
import type { Ink } from "./ink.ts";
import { between, clamp, css, mix, type Point } from "./math.ts";
import type { Pose } from "./pose.ts";
import { along, SHOULDER, type Limb, type Skeleton } from "./rig.ts";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/* ------------------------------------------------------------------ outlines */

const go = (path: Path2D, [x, y]: Point) => path.moveTo(x, y);
const to = (path: Path2D, [x, y]: Point) => path.lineTo(x, y);
const bow = (path: Path2D, [cx, cy]: Point, [x, y]: Point) => path.quadraticCurveTo(cx, cy, x, y);
const arc = (path: Path2D, [ax, ay]: Point, [bx, by]: Point, [x, y]: Point) => path.bezierCurveTo(ax, ay, bx, by, x, y);

/** A soft line through points that only touches the first and the last. */
function flow(path: Path2D, points: Point[]): void {
  for (let i = 1; i < points.length - 1; i++) bow(path, points[i]!, i === points.length - 2 ? points[i + 1]! : between(points[i]!, points[i + 1]!, 0.5));
}

/** Cloth or flesh around a line, with its half-width at every point. The start can be round, for shoulders. */
function tube(points: Point[], half: number[], round = false): Path2D {
  const near: Point[] = [];
  const far: Point[] = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)]!;
    const [bx, by] = points[Math.min(points.length - 1, i + 1)]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const w = half[i]!;
    const nx = (-(by - ay) / length) * w;
    const ny = ((bx - ax) / length) * w;
    near.push([x + nx, y + ny]);
    far.push([x - nx, y - ny]);
  });
  const path = new Path2D();
  go(path, near[0]!);
  flow(path, near);
  far.reverse();
  to(path, far[0]!);
  flow(path, far);
  if (round) {
    const [[ax, ay], [bx, by]] = [points[0]!, points[1]!];
    const reach = (half[0]! * 1.25) / (Math.hypot(bx - ax, by - ay) || 1);
    const [ox, oy] = [(ax - bx) * reach, (ay - by) * reach];
    const [from, until] = [far.at(-1)!, near[0]!];
    arc(path, [from[0] + ox, from[1] + oy], [until[0] + ox, until[1] + oy], until);
  }
  path.closePath();
  return path;
}

const strandPoints = (strand: Strand, from = 0): Point[] => Array.from({ length: strand.count - from }, (_, i) => strand.at(i + from));

/** The line that runs between two hems. */
const amid = (a: Strand, b: Strand, share: number, from: number, until: number): Point[] => {
  const points: Point[] = [];
  for (let i = from; i <= until; i++) points.push(between(a.at(i), b.at(i), share));
  return points;
};

/* ------------------------------------------------------------------ the figure */

export type Scene = { bones: Skeleton; pose: Pose; form: Form; cloth: Cloth; ink: Ink; /** Whether it is large enough for seams and folds. */ fine: boolean };

export function drawFigure(ctx: Context, scene: Scene): void {
  const { bones, pose, form, cloth, ink, fine } = scene;
  const { body, breadth: broad, hipBreadth: hips, front } = bones;

  /** Every piece catches a little moonlight along its upper left side. */
  const part = (path: Path2D, tone: string, edge?: string, by = 0.95) => {
    if (edge) {
      ctx.fillStyle = edge;
      ctx.translate(-by, -by * 0.75);
      ctx.fill(path);
      ctx.translate(by, by * 0.75);
    }
    ctx.fillStyle = tone;
    ctx.fill(path);
  };
  const line = (points: Point[], color: string, width: number) => {
    const path = new Path2D();
    go(path, points[0]!);
    if (points.length === 2) to(path, points[1]!);
    else flow(path, points);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
  };
  const [lit1, lit2, lit3] = ink.light;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  /* ---------------- behind the body */
  const tail = (n: number) => {
    const strand = cloth.tails[n]!;
    const points = strandPoints(strand);
    const wide = (n >= 2 ? 3.4 : 4.6) * (n % 2 ? 0.86 : 1);
    const half = points.map((_, i) => {
      const share = i / (points.length - 1);
      return wide * Math.min(1, 0.55 + share * 1.6) * (share > 0.86 ? 1 - (share - 0.86) * 5.2 : 1) * (0.86 + 0.14 * Math.sin(i * 1.1 + n));
    });
    part(tube(points, half), n % 2 ? ink.scarfDeep : ink.scarf, ink.scarfEdge, 0.8);
    if (fine) line(points.slice(1, -1).map(([x, y], i) => [x, y + half[i + 1]! * 0.25] as Point), n % 2 ? ink.void : ink.scarfDeep, 0.8);
    if (form.trim > 0.2) {
      // The ends turn into light, further up with every form.
      const start = Math.round(mix(11, n >= 2 ? 3 : 6, form.trim));
      const end = points.slice(start);
      if (end.length > 2) {
        const [x0, y0] = end[0]!;
        const [x1, y1] = end.at(-1)!;
        const glow = ctx.createLinearGradient(x0, y0, x1, y1);
        glow.addColorStop(0, css(lit3, 0));
        glow.addColorStop(0.55, css(lit2, 0.75 * form.trim));
        glow.addColorStop(1, css(lit1, form.trim));
        ctx.fillStyle = glow;
        ctx.fill(tube(end, half.slice(start)));
      }
    }
  };
  for (let n = form.tails - 1; n >= 0; n--) tail(n);

  const { nearSide, nearEdge, farEdge, farSide, back } = cloth;
  const last = back.count - 1;
  {
    const path = new Path2D();
    go(path, body(-10 * hips, 13));
    flow(path, [body(-10 * hips, 13), ...strandPoints(nearSide)]);
    bow(path, between(nearSide.at(last - 1), back.at(last), 0.55), back.at(last));
    bow(path, between(farSide.at(last - 1), back.at(last), 0.55), farSide.at(last));
    flow(path, [...strandPoints(farSide).reverse(), body(10 * hips, 13)]);
    path.closePath();
    part(path, ink.coatDeep);
    if (form.lining > 0) {
      const [x, y] = back.at(0);
      const [, y1] = back.at(last);
      const glow = ctx.createLinearGradient(x, y + 6, x, y1);
      glow.addColorStop(0, css(lit3, 0.5 * form.lining));
      glow.addColorStop(0.5, css(lit3, 0.34 * form.lining));
      glow.addColorStop(1, css(lit3, 0));
      ctx.fillStyle = glow;
      ctx.fill(path);
    }
  }

  const foot = ({ end }: Limb, toe: number, pitch: number, deep: boolean) => {
    const side = toe < 0 ? -1 : 1;
    const turned = Math.abs(toe);
    const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
    const wide = mix(0.62, 1, turned);
    const drop = (1 - turned) * 2.2;
    const at = (x: number, y: number): Point => [end[0] + side * (x * wide * c + y * s), end[1] + y * c - x * wide * s];
    const length = 10.5 + 7.5 * turned;
    const path = new Path2D();
    go(path, at(-4, -7));
    arc(path, at(-4.6, -2), at(-7, 3), at(-6, 7.2));
    to(path, at(length - 3, 7.4 + drop));
    arc(path, at(length + 0.8, 7.2 + drop), at(length + 0.4, 4 + drop), at(length - 4.5, 2.6 + drop));
    arc(path, at(8, 1), at(4.6, -1.5), at(4, -7));
    path.closePath();
    part(path, deep ? ink.under : ink.coatDeep, deep ? ink.legsDeep : ink.legsEdge, 0.8);
  };
  /** Strips of cloth wound around a forearm or a shin, each one lying over the next. */
  const wound = (from: Point, until: Point, half: (share: number) => number, turns: number, deep: boolean) => {
    const slope = Math.atan2(until[1] - from[1], until[0] - from[0]);
    const [dx, dy] = [Math.cos(slope + 1.86), Math.sin(slope + 1.86)];
    part(tube([from, between(from, until, 0.34), between(from, until, 0.68), until], [half(0), half(0.34), half(0.68), half(1)]), deep ? ink.wrapDeep : ink.wrap, deep ? undefined : ink.wrapEdge, 0.7);
    if (!fine) return;
    for (let i = 0; i < turns; i++) {
      const share = (i + 0.6) / turns;
      const [x, y] = between(from, until, share);
      const w = half(share) * 1.02;
      line([[x - dx * w, y - dy * w], [x + dx * 0.1 + Math.cos(slope) * 0.9, y + dy * 0.1 + Math.sin(slope) * 0.9], [x + dx * w, y + dy * w]], deep ? ink.under : ink.wrapDeep, 0.7);
    }
  };
  const leg = (limb: Limb, toe: number, pitch: number, deep: boolean) => {
    const { start, joint, end } = limb;
    const points = along(limb);
    foot(limb, toe, pitch, deep);
    wound(between(joint, end, 0.24), between(joint, end, 0.99), (share) => 5.9 - share * 1.9 + Math.sin(share * 3) * 0.35, 7, deep);
    const cloth: Point[] = [start, points[1]!, points[2]!, points[3]!, between(joint, end, 0.14), between(joint, end, 0.27), between(joint, end, 0.35)];
    part(tube(cloth, [9.4, 10.2, 9.4, 8.2, 8.3, 8, 5.4], true), deep ? ink.legsDeep : ink.legs, deep ? ink.fold : ink.legsEdge);
    if (fine) {
      const knee = points[3]!;
      line([between(start, joint, 0.5), [knee[0] - 2, knee[1] - 6], between(joint, end, 0.26)], deep ? ink.void : ink.legsDeep, 1);
      line([[knee[0] + 4, knee[1] - 5], [knee[0] + 2.5, knee[1] + 4], between(joint, end, 0.3)], deep ? ink.void : ink.legsDeep, 0.8);
    }
  };

  /* ---------------- arms */
  const wide = form.sleeves;
  const sleeved = wide > 0.2;
  const upperArm = (limb: Limb, deep: boolean) => {
    const { start, joint, end } = limb;
    // The arm itself is one dark shape from the shoulder to the wrist, and everything else lies on it.
    const points = along(limb);
    part(tube(points, [5.8, 6.3, 5, 4.4, 4.8, 4.1, 3.1], true), deep ? ink.legsDeep : ink.under, deep ? ink.fold : ink.legsEdge, 0.8);
    void end;
    if (!sleeved) return;
    const until = 0.62 + 0.42 * wide;
    const cloth = [start, between(start, joint, until * 0.36), between(start, joint, until * 0.72), between(start, joint, until)];
    part(tube(cloth, [6.6, 7.4, mix(6.8, 8, wide), mix(6.6, 9.4, wide)], true), deep ? ink.coatDeep : ink.coat, deep ? ink.fold : ink.coatEdge);
    if (fine && !deep) {
      line([between(start, joint, 0.3), between(start, joint, until * 0.96)].map(([x, y]) => [x + 2.6, y] as Point), ink.fold, 1);
      line([between(start, joint, 0.5), between(start, joint, until * 0.94)].map(([x, y]) => [x - 2.4, y] as Point), ink.fold, 0.7);
    }
    if (form.trim > 0.35) {
      const slope = Math.atan2(joint[1] - start[1], joint[0] - start[0]);
      const [x, y] = between(start, joint, until * 0.985);
      const w = mix(6.6, 9.4, wide) * 0.96;
      line([[x - Math.sin(slope) * w, y + Math.cos(slope) * w], [x + Math.sin(slope) * w, y - Math.cos(slope) * w]], css(lit2, form.trim * (deep ? 0.5 : 0.85)), 1);
    }
  };
  const foreArm = (limb: Limb, open: number, wrist: number, deep: boolean) => {
    const { joint, end } = limb;
    const slope = Math.atan2(end[1] - joint[1], end[0] - joint[0]);
    const at = (share: number) => between(joint, end, share);
    const off = ([x, y]: Point, u: number, v: number): Point => [x + u * Math.cos(slope) - v * Math.sin(slope), y + u * Math.sin(slope) + v * Math.cos(slope)];
    part(tube([at(-0.05), at(0.3), at(0.65), at(1)], [4.9, 4.9, 4.2, 3.3], true), deep ? ink.legsDeep : ink.under);
    hand(end, slope + wrist, open, deep);
    wound(at(form.bracers > 0 ? 0.6 : 0.26), at(1.04), (share) => 4.7 - share * 1.2, form.bracers > 0 ? 3 : 5, deep);
    if (form.bracers > 0) {
      // A plate shaped like an arch that points at the elbow.
      const foot = mix(0.62, 0.86, form.bracers);
      const plate = new Path2D();
      go(plate, off(at(foot), 0, -4.7));
      arc(plate, off(at(0.42), 0, -5.9), off(at(0.12), 0, -5.6), off(at(-0.12), -1, 0));
      arc(plate, off(at(0.12), 0, 5.6), off(at(0.42), 0, 5.9), off(at(foot), 0, 4.7));
      bow(plate, off(at(foot), 1.6, 0), off(at(foot), 0, -4.7));
      plate.closePath();
      part(plate, deep ? ink.fold : ink.metal, deep ? ink.coat : ink.metalEdge, 0.8);
      if (form.bracers > 0.9) {
        for (const share of [0.24, 0.42, 0.6]) line([off(at(share), 0, -2.1), off(at(share), 0, 2.1)], css(form.trim > 0.7 ? lit1 : lit2, deep ? 0.6 : 0.95), 1.5);
      }
    }
  };
  const hand = ([x, y]: Point, slope: number, open: number, deep: boolean) => {
    const [c, s] = [Math.cos(slope), Math.sin(slope)];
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
    const [tone, edge, mark] = deep ? [ink.wrapDeep, undefined, ink.under] : [ink.wrap, ink.wrapEdge, ink.wrapDeep];
    part(path, tone, edge, 0.7);
    if (!fine) return;
    // Fingers, and a thumb that lies across a fist and leaves an open hand.
    for (const v of [-1.7, 0.1, 1.9]) line([at(mix(5.4, 6.6, open), v), at(length - mix(0.4, 2.2, open), v * mix(1, 0.6, open))], mark, 0.55);
    line([at(1.4, -2.6), at(mix(4.4, 5, open), -mix(1.8, 5.6, open)), at(mix(6.4, 8.4, open), -mix(0.2, 6, open))], mark, mix(1, 0.6, open));
    if (open > 0.5) line([at(1.4, -3.2), at(4.4, -5.4), at(7.6, -5.9)], tone, 2);
  };

  const farBehind = pose.farFront <= 0.5;
  upperArm(bones.farArm, true);
  if (farBehind) foreArm(bones.farArm, pose.farOpen, pose.farWrist, true);
  if (sleeved && farBehind) upperArm(bones.farArm, true);
  if (pose.nearBack > 0.5) {
    foreArm(bones.nearArm, pose.nearOpen, pose.nearWrist, true);
    upperArm(bones.nearArm, true);
  }

  const legs = () => {
    leg(bones.farLeg, pose.farToe, pose.farPitch, true);
    leg(bones.nearLeg, pose.nearToe, pose.nearPitch, false);
  };
  const seated = pose.sit > 0.5;
  if (!seated) legs();

  /* ---------------- coat */
  const panel = (outer: Strand, inner: Strand, side: -1 | 1, deep: boolean) => {
    const path = new Path2D();
    const top = body(side * 10.5 * hips, 13);
    const inside = body(side * 2.6 * hips + front * 5.5, 12);
    go(path, top);
    flow(path, [top, ...strandPoints(outer)]);
    // The hem falls to a point at the outer corner, like the foot of an arch.
    bow(path, between(outer.at(last - 1), inner.at(last), 0.62), inner.at(last));
    flow(path, [...strandPoints(inner).reverse(), inside]);
    path.closePath();
    part(path, deep ? ink.fold : ink.coat, deep ? ink.coat : ink.coatEdge);
    if (fine && form.coat > 22) {
      for (const [share, from] of [[0.3, 1], [0.66, 2]] as const) line(amid(outer, inner, share, from, last - (share > 0.5 ? 0 : 1)), deep ? ink.coatDeep : ink.fold, 1.3);
      line(amid(outer, inner, 0.2, 1, last - 2), deep ? ink.coat : ink.coatEdge, 0.5);
    }
    if (form.trim > 0.2) {
      const trim = strandPoints(inner, 1);
      // On the floor the hem is seen from the side, and a line of light there would look like a wire.
      line(trim, css(lit2, clamp(form.trim * 1.1) * (deep ? 0.65 : 0.95) * (1 - 0.85 * clamp(pose.sit))), mix(0.7, 1.5, form.trim));
      if (form.trim > 0.6 && !seated) {
        const hem = new Path2D();
        go(hem, outer.at(last));
        bow(hem, between(outer.at(last - 1), inner.at(last), 0.62), inner.at(last));
        ctx.strokeStyle = css(lit2, (form.trim - 0.45) * (deep ? 0.8 : 1.4));
        ctx.lineWidth = 1.2;
        ctx.stroke(hem);
      }
    }
  };
  panel(farSide, farEdge, 1, true);
  panel(nearSide, nearEdge, -1, false);
  if (seated) legs();

  /* ---------------- body */
  const near = (width: number, up: number) => body(-width, up);
  const middle = front * 5;
  {
    const path = new Path2D();
    go(path, near(11 * hips, 0));
    arc(path, near(9.6 * hips, 8), near(8.6 * mix(hips, broad, 0.5), 15), near(10.4 * broad, 25));
    arc(path, near(13 * broad, 33), near(17.5 * broad, 40), near(18 * broad, SHOULDER - 1));
    arc(path, near(17 * broad, SHOULDER + 4), near(9, SHOULDER + 5), near(5, SHOULDER + 9));
    to(path, body(5, SHOULDER + 9));
    arc(path, body(9, SHOULDER + 5), body(16 * broad, SHOULDER + 4), body(17 * broad, SHOULDER - 1));
    arc(path, body(16.5 * broad, 40), body(12.4 * broad, 33), body(10 * broad, 25));
    arc(path, body(8.4 * mix(hips, broad, 0.5), 15), body(9.4 * hips, 8), body(10.8 * hips, 0));
    path.closePath();
    part(path, ink.coat, ink.coatEdge);
    // The far half turns away from the moon.
    const shade = new Path2D();
    go(shade, body(middle + 2, SHOULDER + 7));
    arc(shade, body(middle + 6, 34), body(middle + 3, 22), body(middle + 2, 9));
    to(shade, body(10.8 * hips, 2));
    arc(shade, body(8.4 * hips, 15), body(12.4 * broad, 33), body(17 * broad, SHOULDER - 1));
    arc(shade, body(14 * broad, SHOULDER + 4), body(9, SHOULDER + 5), body(5, SHOULDER + 9));
    shade.closePath();
    part(shade, ink.fold);
    if (fine) {
      line([near(8 * broad, 30), near(3, 24), body(middle * 0.6, 22)], ink.fold, 1);
      line([near(11.5 * broad, 36), near(7, 28), near(2, 20)], ink.coatDeep, 0.8);
    }
    // Two lapels, one over the other.
    const lapel = (from: Point, bend: Point, until: Point, tone: string, edge?: string) => part(tube([from, bend, until], [2.3, 2.2, 1.7]), tone, edge, 0.7);
    lapel(near(7 * broad, SHOULDER + 5), body(middle - 1.5, 36), body(middle + 3.5, 22), ink.under, ink.legsEdge);
    lapel(body(8 * broad, SHOULDER + 5), body(middle + 1, 34), near(6.5 * broad, 17), ink.under, ink.coatEdge);
    if (form.trim > 0.4) line([body(8 * broad - 1.6, SHOULDER + 4), body(middle - 0.8, 33.5), near(6.5 * broad, 18)], css(lit2, form.trim * 0.9), 0.9);
  }

  /* ---------------- sash */
  const [endA, endB] = [cloth.sash[0]!, cloth.sash[1]!];
  const strip = (strand: Strand, wideness: number, tone: string, edge: string) => {
    const points = strandPoints(strand);
    part(tube(points, points.map((_, i) => wideness * (0.6 + 0.5 * (i / (points.length - 1))))), tone, edge, 0.7);
    if (form.trim > 0.55) line([strand.at(4), strand.at(5)], css(lit2, form.trim), 1.2);
  };
  const rope = form.sash < 20;
  const [belt, beltEdge, beltDeep] = rope ? [ink.wrap, ink.wrapEdge, ink.wrapDeep] : [ink.scarf, ink.scarfEdge, ink.scarfDeep];
  strip(endB, rope ? 1.4 : 2.9, beltDeep, belt);
  strip(endA, rope ? 1.6 : 3.3, belt, beltEdge);
  {
    const [low, high] = rope ? [9, 14] : [6.5, 18];
    const path = new Path2D();
    go(path, near(10.6 * hips, low + 1));
    arc(path, near(5 * hips, low - 2), body(5 * hips, low - 2.4), body(10.4 * hips, low + 0.6));
    to(path, body(9.4 * mix(hips, broad, 0.6), high));
    arc(path, body(4 * hips, high - 2.4), near(5 * hips, high - 2), near(9.6 * mix(hips, broad, 0.6), high));
    path.closePath();
    part(path, belt, beltEdge, 0.8);
    if (fine && !rope) {
      line([near(10 * hips, 10.5), near(1, 7.6), body(10 * hips, 10)], beltDeep, 0.9);
      line([near(9.8 * hips, 14.4), body(1, 11.4), body(9.8 * hips, 14)], beltDeep, 0.9);
    }
    const knot = body(-6.5 * hips + front * 3, 11);
    const tie = new Path2D();
    tie.ellipse(knot[0], knot[1], rope ? 2.6 : 4.2, rope ? 2.2 : 3.5, bones.neckSlope + 0.35, 0, Math.PI * 2);
    part(tie, belt, beltEdge, 0.8);
  }

  /* ---------------- mantle, over the shoulders and the top of the arms */
  if (pose.nearBack <= 0.5) upperArm(bones.nearArm, false);
  const follow = ({ start, joint }: Limb): Point => {
    const rest = 28;
    return [(joint[0] - start[0]) * 0.34, (joint[1] - start[1] - rest) * 0.34];
  };
  if (form.mantle > 0) {
    const [ax, ay] = follow(bones.nearArm);
    const [bx, by] = follow(bones.farArm);
    const shift = ([x, y]: Point, dx: number, dy: number): Point => [x + dx, y + dy];
    const path = new Path2D();
    const tipA = shift(near(25 * broad + 1, 20), ax * 1.2, ay);
    const tipB = shift(body(24 * broad, 21), bx * 1.2, by);
    const outA = shift(near(25.5 * broad, 36), ax, ay * 0.6);
    const outB = shift(body(24 * broad, 36), bx, by * 0.6);
    const center = body(middle * 1.2 - 1, 19);
    const notchA = shift(near(12 * broad - middle * 0.3, 31), ax * 0.3, ay * 0.3);
    const notchB = shift(body(13 * broad + middle * 0.3, 32), bx * 0.3, by * 0.3);
    go(path, near(6, SHOULDER + 9));
    arc(path, near(12 * broad, SHOULDER + 7), near(22 * broad, SHOULDER + 4), outA);
    bow(path, between(outA, tipA, 0.6), tipA);
    arc(path, between(tipA, [notchA[0], notchA[1] - 4], 0.45), between(tipA, notchA, 0.85), notchA);
    arc(path, between(notchA, [center[0], notchA[1]], 0.5), between(notchA, center, 0.75), center);
    arc(path, between(notchB, center, 0.75), between(notchB, [center[0], notchB[1]], 0.5), notchB);
    arc(path, between(tipB, notchB, 0.85), between(tipB, [notchB[0], notchB[1] - 4], 0.45), tipB);
    bow(path, between(outB, tipB, 0.6), outB);
    arc(path, body(21 * broad, SHOULDER + 4), body(12 * broad, SHOULDER + 7), body(6, SHOULDER + 9));
    path.closePath();
    part(path, ink.coat, ink.coatEdge, 1.1);
    const shade = new Path2D();
    go(shade, body(4, SHOULDER + 8));
    arc(shade, body(middle + 4, 38), body(middle + 2, 26), center);
    arc(shade, between(notchB, center, 0.75), between(notchB, [center[0], notchB[1]], 0.5), notchB);
    arc(shade, between(tipB, notchB, 0.85), between(tipB, [notchB[0], notchB[1] - 4], 0.45), tipB);
    bow(shade, between(outB, tipB, 0.6), outB);
    arc(shade, body(21 * broad, SHOULDER + 4), body(12 * broad, SHOULDER + 7), body(6, SHOULDER + 9));
    shade.closePath();
    part(shade, ink.fold);
    if (fine) {
      line([near(9 * broad, SHOULDER + 4), between(outA, notchA, 0.45), between(tipA, notchA, 0.4)], ink.fold, 1.1);
      line([body(10 * broad, SHOULDER + 4), between(outB, notchB, 0.45), between(tipB, notchB, 0.4)], ink.coatDeep, 1.1);
      line([near(2, SHOULDER + 3), between(notchA, center, 0.4)], ink.fold, 0.9);
    }
    const hem = new Path2D();
    go(hem, tipA);
    arc(hem, between(tipA, [notchA[0], notchA[1] - 4], 0.45), between(tipA, notchA, 0.85), notchA);
    arc(hem, between(notchA, [center[0], notchA[1]], 0.5), between(notchA, center, 0.75), center);
    arc(hem, between(notchB, center, 0.75), between(notchB, [center[0], notchB[1]], 0.5), notchB);
    arc(hem, between(tipB, notchB, 0.85), between(tipB, [notchB[0], notchB[1] - 4], 0.45), tipB);
    ctx.strokeStyle = css(lit2, 0.35 + form.trim * 0.6);
    ctx.lineWidth = mix(0.8, 1.5, form.trim);
    ctx.stroke(hem);
  }
  if (form.shoulder > 0) {
    // One guard, on the near side, with the spikes of a gate.
    const [sx, sy] = bones.nearArm.start;
    const slope = Math.atan2(bones.nearArm.joint[1] - sy, bones.nearArm.joint[0] - sx) - Math.PI / 2;
    const [c, s] = [Math.cos(slope * 0.55), Math.sin(slope * 0.55)];
    const at = (u: number, v: number): Point => [sx + u * c - v * s, sy + u * s + v * c];
    for (const [drop, size] of [[6, 1], [0, 1.02]] as const) {
      const path = new Path2D();
      go(path, at(-9.5 * size, 5 + drop));
      arc(path, at(-10.5 * size, -3 + drop), at(-5 * size, -8.5 + drop), at(1.5, -8.5 + drop));
      arc(path, at(7 * size, -8 + drop), at(9.5 * size, -2 + drop), at(9 * size, 4 + drop));
      bow(path, at(4, 5 + drop), at(0, 11.5 + drop));
      bow(path, at(-4, 6 + drop), at(-9.5 * size, 5 + drop));
      path.closePath();
      part(path, ink.metal, ink.metalEdge, 0.9);
      if (form.trim > 0.5) {
        const trim = new Path2D();
        go(trim, at(9 * size, 4 + drop));
        bow(trim, at(4, 5 + drop), at(0, 11.5 + drop));
        bow(trim, at(-4, 6 + drop), at(-9.5 * size, 5 + drop));
        ctx.strokeStyle = css(lit2, form.trim);
        ctx.lineWidth = 0.9;
        ctx.stroke(trim);
      }
    }
    for (const [u, tall] of [[-6, 7], [-1.5, 10]] as const) {
      const spike = new Path2D();
      go(spike, at(u - 1.6, -7.2));
      to(spike, at(u - 1.8, -7.6 - tall));
      to(spike, at(u + 1.8, -7.6));
      spike.closePath();
      part(spike, ink.metal, ink.metalEdge, 0.7);
    }
  }

  drawHead(ctx, scene, part, line);

  if (!farBehind) foreArm(bones.farArm, pose.farOpen, pose.farWrist, false);
  if (pose.nearBack <= 0.5) foreArm(bones.nearArm, pose.nearOpen, pose.nearWrist, false);
}

/* ------------------------------------------------------------------ the hood is an arch, and the face its window */

function drawHead(ctx: Context, { bones, pose, form, ink, fine }: Scene, part: (path: Path2D, tone: string, edge?: string, by?: number) => void, line: (points: Point[], color: string, width: number) => void): void {
  const [hx, hy] = bones.head;
  const [c, s] = [Math.cos(bones.headSlope), Math.sin(bones.headSlope)];
  const at = (x: number, y: number): Point => [hx + x * c - y * s, hy + x * s + y * c];
  const { turn, nod } = pose;
  const { peak } = form;
  const [lit1, lit2] = ink.light;

  /* The scarf around the neck. */
  const { body } = bones;
  const ring = (up: number, width: number, thick: number, tone: string, edge: string) => {
    const path = new Path2D();
    const x = turn * 1.4;
    go(path, body(-width + x, up + 2.5));
    arc(path, body(-width * 0.6 + x, up - thick), body(width * 0.6 + x, up - thick), body(width + x, up + 2.2));
    arc(path, body(width * 1.02 + x, up + thick * 0.7), body(width * 0.55 + x, up + thick * 0.55), body(x, up + thick * 0.2));
    arc(path, body(-width * 0.55 + x, up + thick * 0.6), body(-width * 1.02 + x, up + thick * 0.8), body(-width + x, up + 2.5));
    path.closePath();
    part(path, tone, edge, 0.8);
  };

  /* Hood. */
  const lean = -turn * 3.2;
  const top = -(20.5 + 9 * peak);
  const outline = new Path2D();
  const point: Point = at(lean - 1.5 * peak, top);
  go(outline, at(-14, 15));
  arc(outline, at(-15.2, 7), at(-15.6 + lean * 0.3, -5), at(-10.6 + lean * 0.7, -12.5));
  arc(outline, at(-7.5 + lean, -17), at(-3.4 + lean, mix(-21.5, -22, peak)), point);
  arc(outline, at(mix(5, 2.2, peak) + lean, mix(-21, -22.5, peak)), at(8 + lean * 0.7, -17), at(11 + lean * 0.3, -11.5));
  arc(outline, at(15, -4.5), at(14.6, 7), at(13.4, 15));
  bow(outline, at(0, 21), at(-14, 15));
  outline.closePath();
  part(outline, ink.coat, ink.coatEdge, 1.1);

  /* The side that turns away is darker, and folds run down from the point. */
  const shade = new Path2D();
  go(shade, point);
  arc(shade, at(mix(5, 2.2, peak) + lean, mix(-21, -22.5, peak)), at(8 + lean * 0.7, -17), at(11 + lean * 0.3, -11.5));
  arc(shade, at(15, -4.5), at(14.6, 7), at(13.4, 15));
  bow(shade, at(6, 17), at(4, 14));
  arc(shade, at(10, 4), at(8, -10), point);
  shade.closePath();
  part(shade, ink.fold);
  if (fine) {
    line([at(lean * 0.9 - 2, top + 6), at(-9 + lean * 0.5, -8), at(-11.5, 8)], ink.fold, 1);
    line([at(lean * 0.9 - 4, top + 11), at(-11.5 + lean * 0.4, -3), at(-12.6, 10)], ink.fold, 0.7);
  }

  /* The opening. */
  const x = turn * 3.6;
  const slim = 1 - Math.abs(turn) * 0.16;
  const face = (grow: number): Path2D => {
    const w = (8.1 + grow) * slim;
    const path = new Path2D();
    go(path, at(x - w, 9 + grow * 0.4));
    arc(path, at(x - w - 0.8, 1), at(x - w * 0.82, -7.5), at(x + lean * 0.35, -(14 + 2.4 * peak) - grow * 1.3 + nod * 1.6));
    arc(path, at(x + w * 0.82, -7.5), at(x + w + 0.8, 1), at(x + w, 9 + grow * 0.4));
    bow(path, at(x, 14), at(x - w, 9 + grow * 0.4));
    path.closePath();
    return path;
  };
  part(face(1.9), ink.fold, ink.coatEdge, 0.7);
  part(face(0), ink.void);
  if (form.trim > 0.1) {
    ctx.strokeStyle = css(lit2, 0.2 + form.trim * 0.75);
    ctx.lineWidth = mix(0.6, 1.2, form.trim);
    ctx.stroke(face(0.7));
  }

  /* Eyes. */
  const open = clamp(pose.eyes);
  const level = 0.4 + nod * 2.2;
  for (const side of [-1, 1] as const) {
    const far = side * turn > 0 ? 1 - Math.abs(turn) * 0.32 : 1;
    const ex = x + turn * 1.6 + side * 3.7 * slim * (far < 1 ? 0.92 : 1);
    const wide = 2.5 * far;
    const tall = mix(0.18, 1.15, open);
    const inner: Point = at(ex - side * wide, level + 0.95);
    const outer: Point = at(ex + side * wide, level - 0.75);
    const path = new Path2D();
    go(path, inner);
    bow(path, at(ex - side * 0.4, level - tall * 1.25), outer);
    bow(path, at(ex + side * 0.5, level + tall * 1.1), inner);
    path.closePath();
    ctx.fillStyle = css(open > 0.5 ? lit1 : lit2, mix(0.35, 1, form.eyes) * mix(0.55, 1, open));
    ctx.fill(path);
  }

  ring(SHOULDER + 5.5, 13.5, 6.5, ink.scarfDeep, ink.scarf);
  ring(SHOULDER + 9.5, 11.8, 6.2, ink.scarf, ink.scarfEdge);
  if (fine) {
    line([body(-9 + turn, SHOULDER + 8), body(turn, SHOULDER + 5.2), body(9 + turn, SHOULDER + 7.8)], ink.scarfDeep, 0.8);
    line([body(-8 + turn, SHOULDER + 12), body(turn, SHOULDER + 9), body(8 + turn, SHOULDER + 11.5)], ink.scarfDeep, 0.7);
  }
}
