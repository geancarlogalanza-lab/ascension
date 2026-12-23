import { armOf, drawArm, drawArmCracks, drawCracks, drawHand, drawShoulder, drawTorso, torsoOf, type ArmShape, type Skin, type Tones } from "./body.ts";
import type { Cloth } from "./cloth.ts";
import { drawBackCloth, drawBelt, drawBracer, drawCape, drawFrontCloth, drawGuard, drawLeg, drawPool, drawSleeve, drawStrap, drawTails, drawVest } from "./dress.ts";
import { drawHead } from "./head.ts";
import type { Ink } from "./ink.ts";
import type { Look } from "./looks.ts";
import { Pen, type Context } from "./outline.ts";
import type { Pose } from "./pose.ts";
import type { Skeleton } from "./rig.ts";

export type Scene = {
  bones: Skeleton;
  pose: Pose;
  look: Look;
  cloth: Cloth;
  ink: Ink;
  tones: Tones;
  /** How brightly the light under the skin burns. */
  live: number;
  /** Whether it is large enough for seams and folds. */
  fine: boolean;
};

/** Puts the whole warrior together, from what is behind it to what is in front. */
export function drawFigure(ctx: Context, { bones, pose, look, cloth, ink, tones, live, fine }: Scene): void {
  const pen = new Pen(ctx, fine);
  const skin: Skin = { pen, ink, look, tones };
  const torso = torsoOf(bones, pose, look.build);
  const far = armOf(bones.farArm, look.build);
  const near = armOf(bones.nearArm, look.build);

  const fore = (arm: ArmShape, open: number, wrist: number, deep: boolean) => {
    const { joint, end } = arm.limb;
    drawArm(skin, arm, "fore", deep);
    drawHand(skin, end, Math.atan2(end[1] - joint[1], end[0] - joint[0]) + wrist, open, deep);
    drawBracer(skin, arm, deep);
  };
  const upper = (arm: ArmShape, out: 1 | -1, deep: boolean, shoulder = true) => {
    drawArm(skin, arm, "upper", deep);
    if (shoulder) drawShoulder(skin, arm, out, deep);
  };

  drawTails(skin, cloth);
  drawCape(skin, bones, cloth);
  drawBackCloth(skin, bones, cloth);

  /* ---------------- the far arm, and the near one when it is behind the back */
  const farBehind = pose.farFront <= 0.5;
  const nearBehind = pose.nearBack > 0.5;
  // Turned to the viewer, the far shoulder lies over the edge of the chest and is drawn after it.
  const farOver = pose.chest > 0.25;
  upper(far, -1, true, !farOver);
  if (farBehind) fore(far, pose.farOpen, pose.farWrist, true);
  drawSleeve(skin, far, true);
  if (nearBehind) {
    fore(near, pose.nearOpen, pose.nearWrist, true);
    upper(near, 1, true);
  }

  /* ---------------- legs and waist cloth. Seated, the legs lie on the cloth. */
  const legs = () => {
    drawLeg(skin, bones.farLeg, pose.farToe, pose.farPitch, true);
    drawLeg(skin, bones.nearLeg, pose.nearToe, pose.nearPitch, false);
  };
  const seated = pose.sit > 0.5;
  if (!seated) legs();
  drawFrontCloth(skin, bones, cloth, pose.sit);
  if (seated) {
    drawPool(skin, pose);
    legs();
  }

  /* ---------------- trunk */
  drawTorso(skin, bones, torso);
  drawCracks(skin, torso, live);
  drawVest(skin, bones, torso);
  drawStrap(skin, torso);
  drawBelt(skin, bones, torso, cloth, pose);
  if (farOver) drawShoulder(skin, far, -1, true);
  drawSleeve(skin, far, true);
  drawGuard(skin, far);
  drawHead(skin, bones, pose);

  /* ---------------- what is closest */
  if (!farBehind) fore(far, pose.farOpen, pose.farWrist, false);
  if (nearBehind) return;
  upper(near, 1, false);
  drawArmCracks(skin, near, live);
  drawSleeve(skin, near, false);
  fore(near, pose.nearOpen, pose.nearWrist, false);
}
