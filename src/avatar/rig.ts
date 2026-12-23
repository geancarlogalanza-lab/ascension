import { between, clamp, mix, smooth, type Point } from "./math.ts";
import type { Pose } from "./pose.ts";

/** Lengths of the figure's parts, in its own units. */
const THIGH = 49;
const SHIN = 47;
const UPPER = 28.5;
const FORE = 26;
const HIP_HEIGHT = 101;
const SPINE = 54;
export const SHOULDER = 46;
/** Half the distance between the shoulder joints and between the hip joints, slender and fully grown. */
const SHOULDERS = [15.4, 23.4] as const;
const HIPS = [7.6, 9.8] as const;
/** The width the poses were made for. */
const USUAL = 19;

/** Two bones that bend in the middle. Swing turns the joint around the line between both ends. */
export type Limb = { start: Point; joint: Point; end: Point };

function reach(start: Point, target: Point, first: number, second: number, swing: number): Limb {
  const dx = target[0] - start[0];
  const dy = target[1] - start[1];
  const wanted = Math.hypot(dx, dy) || 0.001;
  const length = clamp(wanted, Math.abs(first - second) + 1, first + second - 0.05);
  const ux = dx / wanted;
  const uy = dy / wanted;
  const along = (first * first + length * length - second * second) / (2 * length);
  const out = Math.sqrt(Math.max(0, first * first - along * along)) * swing;
  return {
    start,
    joint: [start[0] + ux * along - uy * out, start[1] + uy * along + ux * out],
    end: [start[0] + ux * length, start[1] + uy * length],
  };
}

export type Skeleton = {
  /** A point on the body, from its middle line and its height above the hips. */
  body: (across: number, up: number) => Point;
  /** How wide the body looks at this turn, from side on (about half) to square on (1). */
  breadth: number;
  hipBreadth: number;
  /** How far the front of the body is turned to the right. */
  front: number;
  neckSlope: number;
  neck: Point;
  head: Point;
  headSlope: number;
  nearArm: Limb;
  farArm: Limb;
  nearLeg: Limb;
  farLeg: Limb;
};

const broad = (open: number) => Math.sqrt(open * open + 0.3 * (1 - open * open));

/** Hands at the sides move out with the shoulders. Hands in front of the body stay where the pose wants them. */
const outward = (x: number, extra: number): number => x + Math.sign(x) * extra * smooth(clamp((Math.abs(x) - 12) / 18));

/** Build is how far the body has grown, from 0 to 1. Its bones keep their length and only the shoulders and hips widen. */
export function solve(pose: Pose, build = 0.45): Skeleton {
  const wide = mix(...SHOULDERS, build);
  const apart = mix(...HIPS, build);
  const hip: Point = [pose.hipX, pose.hipY - HIP_HEIGHT - pose.rise];
  const body = (across: number, up: number): Point => {
    const middle = pose.lean + (pose.bend * up) / SPINE / 2;
    const here = pose.lean + (pose.bend * up) / SPINE;
    return [hip[0] + Math.sin(middle) * up + Math.cos(here) * across, hip[1] - Math.cos(middle) * up + Math.sin(here) * across];
  };
  const chest = clamp(pose.chest, -1, 1);
  const pelvis = clamp(pose.pelvis, -1, 1);
  const neckSlope = pose.lean + pose.bend;
  const neck = body(0, SPINE - 3);
  const nearShoulder = body(-wide * 1.02 * chest, SHOULDER + pose.shrug);
  const farShoulder = body(wide * 0.97 * chest, SHOULDER + pose.shrug);
  const nearHip = body(-apart * pelvis, -1);
  const farHip = body(apart * pelvis, -1);
  const ankle = (x: number, y: number, toe: number, pitch: number): Point => [x - Math.sin(pitch) * 7 * Math.sign(toe || 1), y - 7 * Math.cos(pitch) - pose.rise];
  const [thigh, shin] = [THIGH * mix(1, 0.75, pose.sit), SHIN * mix(1, 0.7, pose.sit)];
  const leg = (hipJoint: Point, foot: Point, swing: number, side: -1 | 1): Limb => {
    const limb = reach(hipJoint, foot, thigh, shin, swing);
    // Seated, the knees rest on the floor to both sides and the shins cross in front.
    if (pose.sit > 0) {
      const up = side > 0 ? pose.up : 0;
      limb.joint = between(limb.joint, [pose.hipX + mix(side * 36, 25, up), mix(-9.5, -46, up) - pose.rise], pose.sit);
    }
    // Nobody's knee goes through the floor.
    limb.joint[1] = Math.min(limb.joint[1], -6.5 - pose.rise);
    return limb;
  };
  const headSlope = neckSlope * 0.45 + pose.roll;
  return {
    body,
    breadth: broad(chest),
    hipBreadth: broad(pelvis),
    front: Math.sqrt(1 - chest * chest),
    neckSlope,
    neck,
    head: [neck[0] + Math.sin(neckSlope * 0.6 + pose.roll * 0.6) * 15 + pose.turn * 1.6, neck[1] - Math.cos(neckSlope * 0.6 + pose.roll * 0.6) * 15 + pose.nod * 2.5],
    headSlope,
    nearArm: reach(nearShoulder, [neck[0] + outward(pose.nearX, wide - USUAL), neck[1] + pose.nearY], UPPER, FORE, pose.nearElbow),
    farArm: reach(farShoulder, [neck[0] + outward(pose.farX, wide - USUAL), neck[1] + pose.farY], UPPER, FORE, -pose.farElbow),
    nearLeg: leg(nearHip, ankle(pose.nearFootX, pose.nearFootY, pose.nearToe, pose.nearPitch), pose.nearKnee, -1),
    farLeg: leg(farHip, ankle(pose.farFootX, pose.farFootY, pose.farToe, pose.farPitch), -pose.farKnee, 1),
  };
}

/** Points along a limb with a rounded joint, for drawing cloth around it. */
export function along({ start, joint, end }: Limb, round = 0.12): Point[] {
  const middle = between(start, end, 0.5);
  const elbow = between(joint, middle, round);
  return [start, between(start, elbow, 0.36), between(start, elbow, 0.72), elbow, between(elbow, end, 0.3), between(elbow, end, 0.65), end];
}
