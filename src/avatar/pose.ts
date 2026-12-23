import { mix } from "./math.ts";

/*
  A pose is a list of numbers, so any two poses can be blended and a movement is only a list of
  poses with times. Lengths are in units of the figure, which is 200 units tall and stands on y = 0
  with y pointing down. It faces right in three-quarter view. "Near" is the side closer to the
  viewer, on the left of the picture. "Far" is the other one.
*/

export type Pose = {
  /** Where the hips are, away from their place in a plain upright stance. */
  hipX: number;
  hipY: number;
  /** Slope of the spine at the hips, and how much more it curves up to the neck. Right is positive. */
  lean: number;
  bend: number;
  /** How open the shoulders and hips are to the viewer: 1 is square on, 0 is side on, below 0 turned past it. */
  chest: number;
  pelvis: number;
  shrug: number;
  /** The head: rolled to a side, turned (1 is right, -1 is left, 0 at the viewer), and lowered. */
  roll: number;
  turn: number;
  nod: number;
  /** Hands, measured from the base of the neck. The elbow swings around the line from shoulder to
      hand: 1 bends it away from the body, -1 towards it, 0 at the viewer. */
  nearX: number;
  nearY: number;
  nearElbow: number;
  /** 0 is a fist, 1 an open hand. */
  nearOpen: number;
  nearWrist: number;
  farX: number;
  farY: number;
  farElbow: number;
  farOpen: number;
  farWrist: number;
  /** Feet on the ground plane. Toe is where the foot points: 1 right, -1 left, 0 at the viewer. */
  nearFootX: number;
  nearFootY: number;
  nearToe: number;
  nearPitch: number;
  nearKnee: number;
  farFootX: number;
  farFootY: number;
  farToe: number;
  farPitch: number;
  farKnee: number;
  /** Above one half, the far forearm passes in front of the chest, or the near one behind the back. */
  farFront: number;
  nearBack: number;
  /** 1 folds the legs, which are then seen from the front. Up raises the far knee while seated. */
  sit: number;
  up: number;
  /** How far the whole figure is off the ground. */
  rise: number;
  /** How far the cloth is carried by the aura. 0 hangs, 1 floats. */
  lift: number;
  /** Eyes: 0 closed, 1 open. */
  eyes: number;
  /** Air in the chest: 0 at rest, 1 a deep breath. */
  air: number;
};

export const STAND: Pose = {
  hipX: 0,
  hipY: 0,
  lean: 0,
  bend: 0.02,
  chest: 0.86,
  pelvis: 0.8,
  shrug: 0,
  roll: 0,
  turn: 0.42,
  nod: 0,
  nearX: -26,
  nearY: 54,
  nearElbow: 0.4,
  nearOpen: 0.35,
  nearWrist: 0,
  farX: 23,
  farY: 53,
  farElbow: 0.4,
  farOpen: 0.35,
  farWrist: 0,
  nearFootX: -13,
  nearFootY: 0,
  nearToe: -0.35,
  nearPitch: 0,
  nearKnee: 0.25,
  farFootX: 12,
  farFootY: 0,
  farToe: 0.7,
  farPitch: 0,
  farKnee: 0.3,
  farFront: 0,
  nearBack: 0,
  sit: 0,
  up: 0,
  rise: 0,
  lift: 0,
  eyes: 1,
  air: 0,
};

export const KEYS = Object.keys(STAND) as (keyof Pose)[];

export const pose = (change: Partial<Pose>, from: Pose = STAND): Pose => ({ ...from, ...change });

export function blendPose(a: Pose, b: Pose, share: number): Pose {
  if (share <= 0) return a;
  if (share >= 1) return b;
  const out = { ...a };
  for (const key of KEYS) out[key] = mix(a[key], b[key], share);
  return out;
}
