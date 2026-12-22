import { mix, type Point } from "./math.ts";
import type { Form } from "./forms.ts";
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

  /** Lies on the floor instead of passing through it. */
  rest(floor: number): void {
    for (let i = 1; i < this.count; i++) if (this.y[i]! > floor) this.y[i] = floor;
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

  step(bones: Skeleton, pose: Pose, form: Form, time: number, still = false): void {
    const { body, hipBreadth: hips, front } = bones;
    const down = Math.PI / 2;
    const lift = Math.min(1.25, form.lift + pose.lift);
    const breeze = Math.sin(time * 0.55) * 0.5 + Math.sin(time * 0.23 + 2) * 0.5;

    const { coat, flare } = form;
    const spread = flare + lift * 0.16;
    const swing = (i: number, seed: number, much: number) => Math.sin(time * 1.15 - i * 0.62 + seed) * much * (i / 6) + breeze * 0.05 * (i / 6);
    this.nearSide.step(body(-10.5 * hips, 9), coat * 1.04, (i) => down + spread + (i / 6) * (0.1 + lift * 0.2) + swing(i, 0, 0.07), 0.2, still);
    this.nearEdge.step(body(-3.2 * hips + front * 5, 7), coat * 0.86, (i) => down + spread * 0.42 + swing(i, 0.8, 0.06), 0.2, still);
    this.farEdge.step(body(3.4 * hips + front * 6, 7), coat * 0.84, (i) => down - spread * 0.36 + swing(i, 1.7, 0.06), 0.2, still);
    this.farSide.step(body(10 * hips, 9), coat, (i) => down - spread * 0.92 - (i / 6) * (0.06 + lift * 0.18) + swing(i, 2.4, 0.07), 0.2, still);
    this.back.step(body(-1, 6), coat * 1.1, (i) => down + 0.06 + swing(i, 3.1, 0.08), 0.18, still);
    this.nearSide.clear(bones.nearLeg, -1, 10, 7.5);
    this.farSide.clear(bones.farLeg, 1, 10, 7.5);
    for (const strand of [this.nearSide, this.nearEdge, this.farEdge, this.farSide, this.back, ...this.sash]) strand.rest(1.5 - pose.rise * 0.4);

    // The scarf hangs down the back at first. Later the aura carries it.
    this.tails.forEach((tail, n) => {
      if (n >= form.tails) return;
      const second = n % 2;
      const upper = n >= 2;
      const float = Math.min(1, lift * (upper ? 1.15 : 1));
      const from = body(-5 + second * 2.5 - n, SHOULDER + 5);
      const length = form.tail * (second ? 0.84 : 1) * (upper ? 0.9 : 1);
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
      end.step(body(-6.5 * hips + front * 3 + n * 1.5, 10), form.sash * (n ? 0.78 : 1), (i) => down + 0.12 - n * 0.24 + lift * 0.12 + swing(i, 4 + n, 0.12), 0.16, still);
    });
  }
}
