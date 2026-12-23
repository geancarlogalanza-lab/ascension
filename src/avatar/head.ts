import type { Skin } from "./body.ts";
import { clamp, css, mix, type Point } from "./math.ts";
import { arc, bow, go } from "./outline.ts";
import type { Pose } from "./pose.ts";
import { SHOULDER, type Skeleton } from "./rig.ts";

/* The hood is an arch, and the face its window. Only the eyes are ever seen. */

/** Where the eyes are, for the light around them. */
export function eyesOf({ head, headSlope }: Skeleton, pose: Pose): Point[] {
  const [c, s] = [Math.cos(headSlope), Math.sin(headSlope)];
  const y = 0.4 + pose.nod * 2.2;
  return [-1, 1].map((side) => {
    const x = pose.turn * 5.2 + side * 3.5;
    return [head[0] + x * c - y * s, head[1] + x * s + y * c];
  });
}

/** The arch of the hood, and its highest point. */
function hoodOf(bones: Skeleton, pose: Pose, peak: number): { outline: Path2D; point: Point; at: (x: number, y: number) => Point; lean: number; top: number } {
  const [hx, hy] = bones.head;
  const [c, s] = [Math.cos(bones.headSlope), Math.sin(bones.headSlope)];
  const at = (x: number, y: number): Point => [hx + x * c - y * s, hy + x * s + y * c];
  const lean = -pose.turn * 3.2;
  const top = -(20.5 + 9 * peak);
  const outline = new Path2D();
  const point: Point = at(lean - 1.5 * peak, top);
  go(outline, at(-13.4, 15));
  arc(outline, at(-14.8, 7), at(-15.2 + lean * 0.3, -5), at(-10.4 + lean * 0.7, -12.5));
  arc(outline, at(-7.5 + lean, -17), at(-3.4 + lean, mix(-21.5, -22, peak)), point);
  arc(outline, at(mix(5, 2.2, peak) + lean, mix(-21, -22.5, peak)), at(8 + lean * 0.7, -17), at(10.8 + lean * 0.3, -11.5));
  arc(outline, at(14.8, -4.5), at(14.2, 7), at(12.8, 15));
  bow(outline, at(0, 21), at(-13.4, 15));
  outline.closePath();
  return { outline, point, at, lean, top };
}

/**
 * The outline of the other self: the same hood and the same gestures on a far heavier body. It wears
 * no scarf and no cloth. The fire finishes it, see flames.ts.
 */
export function drawShade(ctx: CanvasRenderingContext2D, bones: Skeleton, pose: Pose): void {
  const { body, nearArm, farArm } = bones;
  ctx.fillStyle = ctx.strokeStyle = "#000";
  ctx.lineCap = ctx.lineJoin = "round";
  const [near, far] = [nearArm.start, farArm.start];
  const trunk = new Path2D();
  go(trunk, body(-7, SHOULDER + 24));
  bow(trunk, body(-13, SHOULDER + 9), [near[0] - 7, near[1] - 5]);
  bow(trunk, body(-27, SHOULDER - 24), body(-19, 0));
  trunk.lineTo(...body(19, 0));
  bow(trunk, body(27, SHOULDER - 24), [far[0] + 7, far[1] - 5]);
  bow(trunk, body(13, SHOULDER + 9), body(7, SHOULDER + 24));
  trunk.closePath();
  ctx.fill(trunk);
  for (const { start, joint, end } of [nearArm, farArm]) {
    for (const [a, b, width] of [[start, joint, 19], [joint, end, 15]] as const) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
  }
  ctx.fill(hoodOf(bones, pose, 1.5).outline);
}

export function drawHead({ pen, ink, look, tones }: Skin, bones: Skeleton, pose: Pose): void {
  const { ctx, fine } = pen;
  const { turn, nod } = pose;
  const { peak, build } = look;
  const [, lit2] = ink.light;

  /* Hood. */
  const { outline, point, at, lean, top } = hoodOf(bones, pose, peak);
  pen.part(outline, ink.coat, ink.coatEdge, 1.1);

  /* The side that turns away is darker, and folds run down from the point. */
  const shade = new Path2D();
  go(shade, point);
  arc(shade, at(mix(5, 2.2, peak) + lean, mix(-21, -22.5, peak)), at(8 + lean * 0.7, -17), at(10.8 + lean * 0.3, -11.5));
  arc(shade, at(14.8, -4.5), at(14.2, 7), at(12.8, 15));
  bow(shade, at(6, 17), at(4, 14));
  arc(shade, at(10, 4), at(8, -10), point);
  shade.closePath();
  pen.fill(shade, ink.fold);
  if (fine) {
    pen.line([at(lean * 0.9 - 2, top + 6), at(-9 + lean * 0.5, -8), at(-11.5, 8)], ink.fold, 1);
    pen.line([at(lean * 0.9 - 4, top + 11), at(-11.5 + lean * 0.4, -3), at(-12.6, 10)], ink.fold, 0.7);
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
  pen.part(face(1.9), ink.fold, ink.coatEdge, 0.7);
  pen.fill(face(0), ink.void);
  if (look.trim > 0.1) pen.stroke(face(0.7), css(lit2, 0.2 + look.trim * 0.75), mix(0.6, 1.2, look.trim));

  /* Eyes. */
  const open = clamp(pose.eyes);
  const level = 0.4 + nod * 2.2;
  for (const side of [-1, 1] as const) {
    const far = side * turn > 0 ? 1 - Math.abs(turn) * 0.32 : 1;
    const ex = x + turn * 1.6 + side * 3.8 * slim * (far < 1 ? 0.92 : 1);
    const wide = mix(2.4, 2.9, look.eyes) * far;
    const tall = mix(0.18, mix(1.1, 1.4, look.eyes), open);
    // The further it has come, the sharper the look.
    const sharp = mix(0.5, 1.15, look.eyes);
    const inner: Point = at(ex - side * wide, level + 1.05 * sharp);
    const outer: Point = at(ex + side * wide * 1.06, level - 0.95 * sharp);
    const path = new Path2D();
    go(path, inner);
    bow(path, at(ex - side * 0.4, level - tall * 1.1), outer);
    bow(path, at(ex + side * 0.5, level + tall * 1.15), inner);
    path.closePath();
    ctx.fillStyle = css(open > 0.5 ? tones.bright : tones.body, mix(0.5, 1, look.eyes) * mix(0.55, 1, open));
    ctx.fill(path);
  }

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
    pen.part(path, tone, edge, 0.8);
  };
  const wide = mix(0.86, 1.1, build);
  ring(SHOULDER + 5.5, 13.5 * wide, 6.5, ink.scarfDeep, ink.scarf);
  ring(SHOULDER + 9.5, 11.8 * wide, 6.2, ink.scarf, ink.scarfEdge);
  if (fine) {
    pen.line([body(-9 * wide + turn, SHOULDER + 8), body(turn, SHOULDER + 5.2), body(9 * wide + turn, SHOULDER + 7.8)], ink.scarfDeep, 0.8);
    pen.line([body(-8 * wide + turn, SHOULDER + 12), body(turn, SHOULDER + 9), body(8 * wide + turn, SHOULDER + 11.5)], ink.scarfDeep, 0.7);
  }
}
