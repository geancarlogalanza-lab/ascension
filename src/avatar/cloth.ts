import { clamp, mix, type Point } from "./math.ts";
import type { Look } from "./looks.ts";
import { SHOULDER, type Limb, type Skeleton } from "./rig.ts";
import type { Pose } from "./pose.ts";

/** Physics runs in steps of this length whatever the frame rate is, so cloth behaves the same everywhere. */
export const STEP = 1 / 60;

/** A line of points that hangs from an anchor. It is drawn towards a shape that was designed, and lags behind it. */
export class Strand {
  readonly x: Float32Array;
  readonly y: Float32Array;
  private readonly lastX: Float32Array;
  private readonly lastY: Float32Array;

  constructor(readonly count: number) {
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.lastX = new Float32Array(count);
    this.lastY = new Float32Array(count);
  }

  at(i: number): Point {
    return [this.x[i]!, this.y[i]!];
  }

  /** Angle is where each piece wants to point: 0 right, a quarter turn down. */
  step(anchor: Point, length: number, angle: (i: number) => number, hold: number, still: boolean): void {
    const { x, y, lastX, lastY, count } = this;
    const piece = length / (count - 1);
    x[0] = anchor[0];
    y[0] = anchor[1];
    for (let i = 1; i < count; i++) {
      const slope = angle(i);
      const goalX = x[i - 1]! + Math.cos(slope) * piece;
      const goalY = y[i - 1]! + Math.sin(slope) * piece;
      if (still) {
        x[i] = lastX[i] = goalX;
        y[i] = lastY[i] = goalY;
        continue;
      }
      const ease = hold * (1 - (0.55 * i) / count);
      let nextX = x[i]! + (x[i]! - lastX[i]!) * 0.9;
      let nextY = y[i]! + (y[i]! - lastY[i]!) * 0.9;
      nextX += (goalX - nextX) * ease;
      nextY += (goalY - nextY) * ease;
      const dx = nextX - x[i - 1]!;
      const dy = nextY - y[i - 1]!;
      const far = Math.hypot(dx, dy) || 0.001;
      lastX[i] = x[i]!;
      lastY[i] = y[i]!;
      x[i] = x[i - 1]! + (dx / far) * piece;
      y[i] = y[i - 1]! + (dy / far) * piece;
    }
  }

  /** Lies on the floor in folds instead of passing through it, and spreads the way it was going. */
  rest(floor: number): void {
    const { x, y, count } = this;
    const piece = Math.hypot(x[1]! - x[0]!, y[1]! - y[0]!);
    for (let i = 1; i < count; i++) {
      if (y[i]! <= floor) continue;
      y[i] = floor;
      const high = Math.min(piece, Math.abs(floor - y[i - 1]!));
      const out = Math.sqrt(piece * piece - high * high) * 0.45;
      const way = x[i]! - x[i - 1]!;
      x[i] = x[i - 1]! + (way < 0 ? -out : out);
    }
  }

  /** Keeps a point on its own side of a leg. */
  clear(leg: Limb, side: -1 | 1, thigh: number, shin: number): void {
    for (let i = 1; i < this.count; i++) {
      const y = this.y[i]!;
      for (const [from, to, room] of [
        [leg.start, leg.joint, thigh],
        [leg.joint, leg.end, shin],
      ] as [Point, Point, number][]) {
        // A raised leg passes in front of the coat and does not carry it along.
        if (y < from[1] || y > to[1] || to[1] - from[1] < Math.abs(to[0] - from[0])) continue;
        const edge = mix(from[0], to[0], (y - from[1]) / (to[1] - from[1] || 1)) + side * room;
        if ((this.x[i]! - edge) * side < 0) this.x[i] = edge;
      }
    }
  }
}

const TAILS = 4;

/** Everything the figure wears that moves by itself. */
export class Cloth {
  readonly tails = Array.from({ length: TAILS }, () => new Strand(13));
  readonly nearSide = new Strand(7);
  readonly nearEdge = new Strand(7);
  readonly farEdge = new Strand(7);
  readonly farSide = new Strand(7);
  readonly back = new Strand(7);
  readonly sash = [new Strand(6), new Strand(6)];
  /** The inner and the outer side of the cape. */
  readonly cape = [new Strand(9), new Strand(9)] as const;

  step(bones: Skeleton, pose: Pose, look: Look, time: number, still = false): void {
    const { body, hipBreadth: hips, front } = bones;
    const down = Math.PI / 2;
    const lift = Math.min(1.25, look.lift + pose.lift);
    const breeze = Math.sin(time * 0.55) * 0.5 + Math.sin(time * 0.23 + 2) * 0.5;

    const { flare, belt } = look;
    // Seated, most of it lies around the legs and is drawn as one piece there.
    const skirt = look.skirt * mix(1, 0.55, clamp(pose.sit));
    // Broader hips carry the cloth further out.
    const wide = mix(10, 12.4, look.build) * hips;
    const spread = flare + lift * 0.16;
    const swing = (i: number, seed: number, much: number) => Math.sin(time * 1.15 - i * 0.62 + seed) * much * (i / 6) + breeze * 0.05 * (i / 6);
    this.nearSide.step(body(-wide, belt), skirt * 1.04, (i) => down + spread + (i / 6) * (0.1 + lift * 0.2) + swing(i, 0, 0.07), 0.2, still);
    this.nearEdge.step(body(-3.2 * hips + front * 5, belt - 2), skirt * 0.86, (i) => down + spread * 0.42 + swing(i, 0.8, 0.06), 0.2, still);
    this.farEdge.step(body(3.4 * hips + front * 6, belt - 2), skirt * 0.84, (i) => down - spread * 0.36 + swing(i, 1.7, 0.06), 0.2, still);
    this.farSide.step(body(wide * 0.97, belt), skirt, (i) => down - spread * 0.92 - (i / 6) * (0.06 + lift * 0.18) + swing(i, 2.4, 0.07), 0.2, still);
    this.back.step(body(-1, belt - 3), skirt * 0.98, (i) => down + 0.06 + swing(i, 3.1, 0.08), 0.18, still);
    const thigh = mix(8.4, 12, look.build);
    this.nearSide.clear(bones.nearLeg, -1, thigh, 7.5);
    this.farSide.clear(bones.farLeg, 1, thigh, 7.5);
    // The floor is seen a little from above: what lies in front of the figure lies lower in the picture.
    const floor = 1.5 - pose.rise * 0.4;
    for (const [strand, nearer] of [
      [this.nearSide, -1.5],
      [this.nearEdge, 6],
      [this.farEdge, 5],
      [this.farSide, -2.5],
      [this.back, -7],
    ] as const)
      strand.rest(floor + nearer);

    // The scarf hangs down the back at first. Later the aura carries it.
    this.tails.forEach((tail, n) => {
      if (n >= look.tails) return;
      const second = n % 2;
      const upper = n >= 2;
      const float = Math.min(1, lift * (upper ? 1.15 : 1));
      const from = body(-5 + second * 2.5 - n, SHOULDER + 5);
      const length = look.tail * (second ? 0.84 : 1) * (upper ? 0.9 : 1);
      tail.step(
        from,
        length,
        (i) => {
          const share = i / 12;
          const hanging = down + 0.34 + second * 0.16 + share * 0.1;
          // Leaves the neck level, dips, and rises again at the end.
          const floating = Math.PI + (upper ? 0.42 : 0.02) - second * 0.3 - Math.sin(share * Math.PI * 1.25) * 0.55 + share * share * 0.35;
          const wave = Math.sin(i * 0.72 - time * (1.25 + second * 0.2) + n * 1.9) * (0.1 + 0.26 * float) * (0.25 + share);
          return mix(hanging, floating, float) + wave + breeze * 0.06 * share;
        },
        0.13,
        still,
      );
    });

    this.sash.forEach((end, n) => {
      end.step(body(-6.5 * hips + front * 3 + n * 1.5, belt), look.sash * (n ? 0.78 : 1), (i) => down + 0.12 - n * 0.24 + lift * 0.12 + swing(i, 4 + n, 0.12), 0.16, still);
      end.rest(floor + 3 - n * 2);
    });

    if (look.cape <= 0) return;
    // Heavy cloth: it falls first and only then gives way to the aura.
    const [inner, outer] = this.cape;
    const [shoulderX, shoulderY] = bones.farArm.start;
    const fall = look.cape * mix(1, 0.72, clamp(pose.sit));
    inner.step(body(1, SHOULDER - 2), 108 * fall, (i) => down - 0.05 - lift * 0.05 + swing(i, 5.2, 0.06), 0.15, still);
    outer.step([shoulderX + 6, shoulderY], 112 * fall, (i) => down - 0.1 - (i / 8) * (0.16 + lift * 0.24) + swing(i, 6.1, 0.1), 0.13, still);
    inner.rest(floor - 3);
    outer.rest(floor - 8);
  }
}
