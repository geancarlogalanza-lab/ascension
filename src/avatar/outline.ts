import { between, type Point } from "./math.ts";

/* Lines and shapes the figure is made of. Everything is a path through a few points. */

export type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const go = (path: Path2D, [x, y]: Point) => path.moveTo(x, y);
export const to = (path: Path2D, [x, y]: Point) => path.lineTo(x, y);
export const bow = (path: Path2D, [cx, cy]: Point, [x, y]: Point) => path.quadraticCurveTo(cx, cy, x, y);
export const arc = (path: Path2D, [ax, ay]: Point, [bx, by]: Point, [x, y]: Point) => path.bezierCurveTo(ax, ay, bx, by, x, y);

/** A soft line through points that only touches the first and the last. */
export function flow(path: Path2D, points: Point[]): void {
  if (points.length === 2) return to(path, points[1]!);
  for (let i = 1; i < points.length - 1; i++) bow(path, points[i]!, i === points.length - 2 ? points[i + 1]! : between(points[i]!, points[i + 1]!, 0.5));
}

/** A closed soft shape inside its corners. A corner that is named twice stays sharp. */
export function blob(points: Point[], path = new Path2D()): Path2D {
  const last = points.at(-1)!;
  go(path, between(last, points[0]!, 0.5));
  points.forEach((point, i) => bow(path, point, between(point, points[(i + 1) % points.length]!, 0.5)));
  path.closePath();
  return path;
}

/** The two sides of something with a certain half-width at every point. The sides can differ. */
export function sides(points: Point[], left: number[], right: number[] = left): [Point[], Point[]] {
  const a: Point[] = [];
  const b: Point[] = [];
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)]!;
    const [bx, by] = points[Math.min(points.length - 1, i + 1)]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / length;
    const ny = (bx - ax) / length;
    a.push([x + nx * left[i]!, y + ny * left[i]!]);
    b.push([x - nx * right[i]!, y - ny * right[i]!]);
  });
  return [a, b];
}

/** Cloth or flesh around a line. The start can be round, for shoulders. */
export function tube(points: Point[], left: number[], round = 0, right: number[] = left): Path2D {
  const [near, far] = sides(points, left, right);
  const path = new Path2D();
  go(path, near[0]!);
  flow(path, near);
  far.reverse();
  to(path, far[0]!);
  flow(path, far);
  if (round) {
    const [[ax, ay], [bx, by]] = [points[0]!, points[1]!];
    const reach = ((left[0]! + right[0]!) * 0.5 * 1.25 * round) / (Math.hypot(bx - ax, by - ay) || 1);
    const [ox, oy] = [(ax - bx) * reach, (ay - by) * reach];
    const [from, until] = [far.at(-1)!, near[0]!];
    arc(path, [from[0] + ox, from[1] + oy], [until[0] + ox, until[1] + oy], until);
  }
  path.closePath();
  return path;
}

/** The brush. It knows the canvas and whether the picture is large enough for seams and folds. */
export class Pen {
  constructor(
    readonly ctx: Context,
    readonly fine: boolean,
  ) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  fill(path: Path2D, color: string | CanvasGradient): void {
    this.ctx.fillStyle = color;
    this.ctx.fill(path);
  }

  /** Every piece catches a little moonlight along its upper left side. */
  part(path: Path2D, tone: string, edge?: string, by = 0.95): void {
    const { ctx } = this;
    if (edge) {
      ctx.fillStyle = edge;
      ctx.translate(-by, -by * 0.75);
      ctx.fill(path);
      ctx.translate(by, by * 0.75);
    }
    ctx.fillStyle = tone;
    ctx.fill(path);
  }

  stroke(path: Path2D, color: string, width: number): void {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = width;
    this.ctx.stroke(path);
  }

  line(points: Point[], color: string, width: number): void {
    const path = new Path2D();
    go(path, points[0]!);
    flow(path, points);
    this.stroke(path, color, width);
  }
}
