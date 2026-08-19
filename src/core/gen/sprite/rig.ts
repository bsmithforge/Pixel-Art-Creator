// Integer humanoid armature and animation library.
//
// Poses are generated from named joints, never from displaced body-part
// stamps. That makes the body, clothes and equipment share one source of
// truth: a sleeve follows shoulder → elbow → hand; a sword begins at handR;
// the whole figure bobs before any local limb motion is applied.

import type { Facing } from "./skeleton";
import {
  BODY_JOINTS,
  clonePose,
  type BodyBand,
  type BodyJoint,
  type BodyPlan,
  type BodyPose,
  type Point3,
} from "./body";

export const RIG_ANIMATION_IDS = [
  "idle",
  "walk",
  "run",
  "jump",
  "climb",
  "spellcast",
  "thrust",
  "slash",
  "shoot",
  "hurt",
] as const;

export type RigAnimationId = (typeof RIG_ANIMATION_IDS)[number];
export type KeyPose =
  | "idle"
  | "contact"
  | "down"
  | "passing"
  | "up"
  | "launch"
  | "apex"
  | "fall"
  | "land"
  | "windup"
  | "strike"
  | "followThrough"
  | "recovery"
  | "aim"
  | "release"
  | "recoil";

export interface WeaponVector {
  grip: Point3;
  tip: Point3;
}

export interface SmearArc {
  from: Point3;
  to: Point3;
  width: number;
  /** Indexed smear uses the lightest N shades of the weapon ramp. */
  shades: number;
}

export interface RigFrame {
  pose: BodyPose;
  key: KeyPose;
  /** Relative display time. 2 means hold twice as long as an ordinary frame. */
  hold: number;
  weapon?: WeaponVector;
  weaponUse?: "thrust" | "slash" | "shoot";
  smear?: SmearArc;
  event?: "release" | "flash";
}

export interface RigAnimation {
  id: RigAnimationId;
  name: string;
  frames: RigFrame[];
  loop: boolean;
  /** Walk frame 0 is the LPC-compatible standing frame; the cycle starts at 1. */
  loopFrom: number;
}

export interface BobTrack {
  pelvis: readonly number[];
  head: readonly number[];
}

/**
 * Authored pixel tracks, not sampled sine waves. Positive Y is down.
 *
 * The walk triangle intentionally stays low for contact/down, jumps two or
 * more rows to passing, then settles through up. The head track is damped on
 * taller bodies so the spine compresses instead of moving like a rigid board.
 */
export const BOB_TRACKS: Record<BodyBand, Record<"walk6" | "walk8" | "walk9" | "run", BobTrack>> = {
  chibi: {
    walk6: { pelvis: [1, 1, -1, 1, 1, -1], head: [1, 0, -1, 1, 0, -1] },
    walk8: { pelvis: [1, 1, -1, 0, 1, 1, -1, 0], head: [1, 0, -1, 0, 1, 0, -1, 0] },
    walk9: { pelvis: [0, 1, 1, -1, 0, 1, 1, -1, 0], head: [0, 1, 0, -1, 0, 1, 0, -1, 0] },
    run: { pelvis: [1, 2, 0, -2, 1, 2, 0, -2], head: [1, 1, 0, -1, 1, 1, 0, -1] },
  },
  heroic: {
    walk6: { pelvis: [1, 2, -2, 1, 2, -2], head: [1, 1, -1, 1, 1, -1] },
    walk8: { pelvis: [1, 2, -2, -1, 1, 2, -2, -1], head: [1, 1, -1, -1, 1, 1, -1, -1] },
    walk9: { pelvis: [0, 1, 2, -2, -1, 1, 2, -2, -1], head: [0, 1, 1, -1, -1, 1, 1, -1, -1] },
    run: { pelvis: [1, 2, 0, -3, 1, 2, 0, -3], head: [1, 1, 0, -2, 1, 1, 0, -2] },
  },
};

const UPPER: BodyJoint[] = [
  "chest",
  "neck",
  "head",
  "shoulderL",
  "shoulderR",
  "elbowL",
  "elbowR",
  "handL",
  "handR",
];

export function neutralRig(plan: BodyPlan, facing: Facing): BodyPose {
  const cx = plan.centerX;
  const headY = plan.top + Math.floor((plan.headH - 1) / 2);
  const neckY = plan.top + plan.headH;
  const shoulderY = neckY + plan.neckH;
  const pelvisY = shoulderY + plan.trunkH - 1;
  const chestY = Math.round((shoulderY + pelvisY) / 2);
  const kneeY = pelvisY + plan.thighH;
  const shoulderSpan = Math.max(2, Math.floor(plan.shoulderW / 2) - 1);
  const hipSpan = Math.max(2, Math.floor(plan.hipW / 4));

  if (facing === "overhead") {
    const overheadHeadY = plan.top + Math.round(plan.headH * 0.55);
    const overheadNeckY = overheadHeadY + Math.max(3, Math.round(plan.headH * 0.42));
    const overheadShoulderY = overheadNeckY + 1;
    const overheadPelvisY = overheadShoulderY + Math.max(4, Math.round(plan.trunkH * 0.72));
    const overheadKneeY = overheadPelvisY + Math.max(2, Math.round(plan.legH * 0.42));
    const overheadFootY = Math.min(plan.cellH - 3, overheadKneeY + Math.max(2, Math.round(plan.legH * 0.38)));
    return integerPose({
      pelvis: p(cx, overheadPelvisY, 0),
      chest: p(cx, Math.round((overheadShoulderY + overheadPelvisY) / 2), 0),
      neck: p(cx, overheadNeckY, 0),
      head: p(cx, overheadHeadY, 2),
      shoulderL: p(cx - shoulderSpan, overheadShoulderY, 0),
      shoulderR: p(cx + shoulderSpan, overheadShoulderY, 0),
      elbowL: p(cx - shoulderSpan - 1, overheadShoulderY + plan.upperArmH / 2, 1),
      elbowR: p(cx + shoulderSpan + 1, overheadShoulderY + plan.upperArmH / 2, 1),
      handL: p(cx - shoulderSpan, overheadPelvisY, 2),
      handR: p(cx + shoulderSpan, overheadPelvisY, 2),
      hipL: p(cx - hipSpan, overheadPelvisY, -1),
      hipR: p(cx + hipSpan, overheadPelvisY, 1),
      kneeL: p(cx - hipSpan, overheadKneeY, -1),
      kneeR: p(cx + hipSpan, overheadKneeY, 1),
      footL: p(cx - hipSpan, overheadFootY, -1),
      footR: p(cx + hipSpan, overheadFootY, 1),
    });
  }

  if (facing === "side") {
    const headX = cx + 1;
    return integerPose({
      pelvis: p(cx, pelvisY, 0),
      chest: p(cx, chestY, 0),
      neck: p(cx, neckY, 0),
      head: p(headX, headY, 1),
      shoulderL: p(cx - 2, shoulderY, -1),
      shoulderR: p(cx + 3, shoulderY, 1),
      elbowL: p(cx - 2, shoulderY + plan.upperArmH, -1),
      elbowR: p(cx + 4, shoulderY + plan.upperArmH, 1),
      handL: p(cx - 2, shoulderY + plan.upperArmH + plan.forearmH, -1),
      handR: p(cx + 4, shoulderY + plan.upperArmH + plan.forearmH, 1),
      hipL: p(cx - 1, pelvisY, -1),
      hipR: p(cx + 1, pelvisY, 1),
      kneeL: p(cx - 1, kneeY, -1),
      kneeR: p(cx + 1, kneeY, 1),
      footL: p(cx - 2, plan.soleY, -1),
      footR: p(cx + 2, plan.soleY, 1),
    });
  }

  const back = facing === "back";
  const leftZ = back ? 1 : -1;
  const rightZ = -leftZ;
  return integerPose({
    pelvis: p(cx, pelvisY, 0),
    chest: p(cx, chestY, 0),
    neck: p(cx, neckY, 0),
    head: p(cx, headY, 1),
    shoulderL: p(cx - shoulderSpan, shoulderY, leftZ),
    shoulderR: p(cx + shoulderSpan, shoulderY, rightZ),
    elbowL: p(cx - shoulderSpan, shoulderY + plan.upperArmH, leftZ),
    elbowR: p(cx + shoulderSpan, shoulderY + plan.upperArmH, rightZ),
    handL: p(cx - shoulderSpan + 1, shoulderY + plan.upperArmH + plan.forearmH, leftZ),
    handR: p(cx + shoulderSpan - 1, shoulderY + plan.upperArmH + plan.forearmH, rightZ),
    hipL: p(cx - hipSpan, pelvisY, leftZ),
    hipR: p(cx + hipSpan, pelvisY, rightZ),
    kneeL: p(cx - hipSpan, kneeY, leftZ),
    kneeR: p(cx + hipSpan, kneeY, rightZ),
    footL: p(cx - hipSpan, plan.soleY, leftZ),
    footR: p(cx + hipSpan, plan.soleY, rightZ),
  });
}

export function rigAnimation(plan: BodyPlan, facing: Facing, id: RigAnimationId): RigAnimation {
  switch (id) {
    case "idle":
      return idleAnimation(plan, facing);
    case "walk":
      return locomotionAnimation(plan, facing, false);
    case "run":
      return locomotionAnimation(plan, facing, true);
    case "jump":
      return jumpAnimation(plan, facing);
    case "climb":
      return climbAnimation(plan, facing);
    case "spellcast":
      return spellcastAnimation(plan, facing);
    case "thrust":
      return thrustAnimation(plan, facing);
    case "slash":
      return slashAnimation(plan, facing);
    case "shoot":
      return shootAnimation(plan, facing);
    case "hurt":
      return hurtAnimation(plan, facing);
  }
}

function idleAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const inhale = clonePose(base);
  move(inhale, ["chest", "neck", "head", "shoulderL", "shoulderR"], 0, -1);
  const settle = clonePose(base);
  move(settle, ["head"], 0, 1);
  move(settle, ["handL", "handR"], 0, 1);
  return animation("idle", "Idle", true, 0, [frame(base, "idle", 2), frame(inhale, "idle", 1), frame(settle, "idle", 1)]);
}

function locomotionAnimation(plan: BodyPlan, facing: Facing, running: boolean): RigAnimation {
  const base = neutralRig(plan, facing);
  const stride = plan.band === "chibi" ? (running ? 3 : 2) : running ? 6 : 4;
  const lift = plan.band === "chibi" ? (running ? 2 : 1) : running ? 4 : 2;
  const armSwing = plan.band === "chibi" ? (running ? 3 : 2) : running ? 5 : 4;
  const phases = [1, 0.5, 0, -0.5, -1, -0.5, 0, 0.5];
  const keys: KeyPose[] = ["contact", "down", "passing", "up", "contact", "down", "passing", "up"];
  const bob = BOB_TRACKS[plan.band][running ? "run" : "walk8"];
  const frames: RigFrame[] = [];

  if (!running) frames.push(frame(base, "idle", 1));
  for (let i = 0; i < phases.length; i++) {
    const pose = clonePose(base);
    applyBob(pose, bob.pelvis[i], bob.head[i]);
    poseLocomotionLimbs(pose, facing, phases[i], i, stride, lift, armSwing, running);
    frames.push(frame(pose, keys[i], 1));
  }

  return animation(running ? "run" : "walk", running ? "Run" : "Walk", true, running ? 0 : 1, frames);
}

function poseLocomotionLimbs(
  pose: BodyPose,
  facing: Facing,
  phase: number,
  frameIndex: number,
  stride: number,
  lift: number,
  armSwing: number,
  running: boolean,
): void {
  const liftR = frameIndex === 1 ? 1 : frameIndex === 2 || frameIndex === 3 ? lift : 0;
  const liftL = frameIndex === 5 ? 1 : frameIndex === 6 || frameIndex === 7 ? lift : 0;
  const legDx = Math.round(stride * phase);
  const armDx = Math.round(armSwing * phase);

  if (facing === "side") {
    move(pose, ["kneeL"], Math.round(legDx * 0.5), -Math.round(liftL * 0.5));
    move(pose, ["footL"], legDx, -liftL);
    move(pose, ["kneeR"], -Math.round(legDx * 0.5), -Math.round(liftR * 0.5));
    move(pose, ["footR"], -legDx, -liftR);
    move(pose, ["elbowL"], -Math.round(armDx * 0.5), running ? -1 : 0);
    move(pose, ["handL"], -armDx, running ? -2 : 0);
    move(pose, ["elbowR"], Math.round(armDx * 0.5), running ? -1 : 0);
    move(pose, ["handR"], armDx, running ? -2 : 0);
    if (running) move(pose, ["chest", "neck", "head", "shoulderL", "shoulderR"], 1, 0);
    return;
  }

  if (facing === "overhead") {
    move(pose, ["kneeL"], 0, Math.round(legDx * 0.5) - Math.round(liftL * 0.5));
    move(pose, ["footL"], 0, legDx - liftL);
    move(pose, ["kneeR"], 0, -Math.round(legDx * 0.5) - Math.round(liftR * 0.5));
    move(pose, ["footR"], 0, -legDx - liftR);
    move(pose, ["elbowL"], 0, -Math.round(armDx * 0.5));
    move(pose, ["handL"], 0, -armDx);
    move(pose, ["elbowR"], 0, Math.round(armDx * 0.5));
    move(pose, ["handR"], 0, armDx);
    return;
  }

  // Front/back: depth is carried by lift, arm length and z-order rather than
  // pretending the body has a large horizontal stride.
  const spread = Math.abs(phase) === 1 ? 1 : 0;
  move(pose, ["kneeL", "footL"], -spread, -liftL);
  move(pose, ["kneeR", "footR"], spread, -liftR);
  move(pose, ["elbowL"], 0, Math.round(armDx * 0.5));
  move(pose, ["handL"], 0, armDx);
  move(pose, ["elbowR"], 0, -Math.round(armDx * 0.5));
  move(pose, ["handR"], 0, -armDx);
  pose.footL.z = phase >= 0 ? 1 : -1;
  pose.footR.z = -pose.footL.z;
  pose.handL.z = -pose.footL.z;
  pose.handR.z = pose.footL.z;
}

function jumpAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const rise = plan.band === "chibi" ? [1, -1, -3, -2, 1] : [1, -2, -5, -3, 1];
  const keys: KeyPose[] = ["launch", "launch", "apex", "fall", "land"];
  const frames = rise.map((dy, i) => {
    const pose = clonePose(base);
    translate(pose, 0, dy);
    const tuck = i === 0 || i === 4 ? 1 : i === 2 ? 3 : 2;
    move(pose, ["kneeL", "kneeR"], 0, tuck);
    move(pose, ["footL", "footR"], 0, -tuck);
    move(pose, ["elbowL", "elbowR"], 0, -Math.max(1, tuck - 1));
    move(pose, ["handL", "handR"], 0, -tuck);
    return frame(pose, keys[i], i === 2 ? 2 : 1);
  });
  return animation("jump", "Jump", false, 0, frames);
}

function climbAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const reach = plan.band === "chibi" ? 3 : 5;
  const frames: RigFrame[] = [];
  for (let i = 0; i < 6; i++) {
    const pose = clonePose(base);
    const side = i < 3 ? 1 : -1;
    const phase = i % 3;
    translate(pose, 0, phase === 2 ? -1 : 0);
    move(pose, ["elbowL", "handL"], 0, side > 0 ? -reach : -Math.round(reach / 2));
    move(pose, ["elbowR", "handR"], 0, side < 0 ? -reach : -Math.round(reach / 2));
    move(pose, ["kneeL", "footL"], 0, side > 0 ? -Math.round(reach / 2) : 0);
    move(pose, ["kneeR", "footR"], 0, side < 0 ? -Math.round(reach / 2) : 0);
    frames.push(frame(pose, phase === 1 ? "passing" : "contact", 1));
  }
  return animation("climb", "Climb", true, 0, frames);
}

function spellcastAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const reach = plan.band === "chibi" ? 3 : 5;
  const amounts = [0, 1, 2, 3, 3, 2, 1];
  const frames = amounts.map((amount, i) => {
    const pose = clonePose(base);
    move(pose, ["elbowL", "elbowR"], 0, -Math.min(reach, amount + 1));
    move(pose, ["handL", "handR"], 0, -Math.min(reach + 2, amount * 2));
    const spread = Math.min(reach, amount);
    moveLocal(pose, "handL", facing, 0, -spread);
    moveLocal(pose, "handR", facing, 0, spread);
    return frame(pose, i < 3 ? "windup" : i < 5 ? "strike" : "recovery", i === 4 ? 2 : 1);
  });
  return animation("spellcast", "Spellcast", false, 0, frames);
}

function thrustAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const reach = plan.band === "chibi" ? 2 : 4;
  const weaponLen = plan.band === "chibi" ? 9 : 14;
  const handForward = [-1, -1, 0, 0, reach, reach + 1, 1, 0];
  const tipForward = [1, 2, 3, 4, weaponLen, weaponLen + 1, Math.round(weaponLen * 0.65), 3];
  const frames = handForward.map((forward, i) => {
    const pose = clonePose(base);
    move(pose, ["elbowR", "handR"], 0, -Math.round(plan.upperArmH * 0.35));
    moveLocal(pose, "handR", facing, forward, 0);
    moveLocal(pose, "elbowR", facing, Math.round(forward * 0.5), 0);
    const grip = { ...pose.handR };
    const tip = fitPointToCell(
      plan,
      grip,
      localPoint(grip, facing, tipForward[i], i < 3 ? -Math.round(weaponLen * 0.35) : 0),
    );
    return frameWithWeapon(
      pose,
      i < 4 ? "windup" : i < 6 ? "strike" : "recovery",
      i === 4 ? 2 : 1,
      { grip, tip },
      "thrust",
    );
  });
  return animation("thrust", "Thrust", false, 0, frames);
}

function slashAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const weaponLen = plan.band === "chibi" ? 8 : 13;
  const arc: [number, number][] = [
    [-weaponLen, -Math.round(weaponLen * 0.6)],
    [-Math.round(weaponLen * 0.45), -Math.round(weaponLen * 0.9)],
    [Math.round(weaponLen * 0.7), -Math.round(weaponLen * 0.7)],
    [weaponLen, 0],
    [Math.round(weaponLen * 0.6), Math.round(weaponLen * 0.5)],
    [2, Math.round(weaponLen * 0.4)],
  ];
  const frames = arc.map(([forward, lateral], i) => {
    const pose = clonePose(base);
    move(pose, ["elbowR", "handR"], 0, -Math.round(plan.upperArmH * 0.45));
    moveLocal(pose, "handR", facing, Math.round(forward * 0.2), Math.round(lateral * 0.15));
    const grip = { ...pose.handR };
    const tip = fitPointToCell(plan, grip, localPoint(grip, facing, forward, lateral));
    const result = frameWithWeapon(
      pose,
      i === 0 ? "windup" : i < 4 ? "strike" : i === 4 ? "followThrough" : "recovery",
      i === 0 || i === 4 ? 2 : 1,
      { grip, tip },
      "slash",
    );
    if (i >= 1 && i <= 3) {
      const previous = fitPointToCell(
        plan,
        grip,
        localPoint(grip, facing, arc[Math.max(0, i - 1)][0], arc[Math.max(0, i - 1)][1]),
      );
      result.smear = { from: previous, to: tip, width: plan.band === "chibi" ? 2 : 3, shades: 2 };
    }
    return result;
  });
  return animation("slash", "Slash", false, 0, frames);
}

function shootAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const aimLen = plan.band === "chibi" ? 7 : 12;
  const target = archeryTarget(plan, facing, base);
  const draw = [0, 0.15, 0.3, 0.45, 0.6, 0.72, 0.82, 0.9, 1, 1, 0.72, 0.45, 0.2];
  const frames: RigFrame[] = [];
  for (let i = 0; i < 13; i++) {
    const pose = clonePose(base);
    blendJoints(pose, base, target, ["elbowL", "elbowR", "handL", "handR"], draw[i]);
    if (i === 9) {
      // The bow arm keeps pointing at the target. The release hand follows the
      // face/neck rather than snapping toward the bow.
      move(pose, ["handR"], facing === "side" ? -1 : 1, facing === "side" ? 0 : -1);
    }
    const grip = { ...pose.handL };
    const tip = fitPointToCell(plan, grip, localPoint(grip, facing, aimLen, 0));
    const result = frameWithWeapon(
      pose,
      i < 5 ? "windup" : i < 9 ? "aim" : i === 9 ? "release" : "recovery",
      i >= 5 && i <= 8 ? 2 : 1,
      { grip, tip },
      "shoot",
    );
    if (i === 9) result.event = "release";
    frames.push(result);
  }
  return animation("shoot", "Shoot", false, 0, frames);
}

function archeryTarget(plan: BodyPlan, facing: Facing, base: BodyPose): BodyPose {
  const target = clonePose(base);
  const reach = plan.band === "chibi" ? 6 : 11;
  if (facing === "side") {
    target.elbowL = p(base.shoulderL.x + Math.round(reach * 0.52), base.shoulderL.y + 1, 1);
    target.handL = p(base.shoulderL.x + reach, base.shoulderL.y + 1, 1);
    target.elbowR = p(base.shoulderR.x + 1, base.shoulderR.y + 2, 1);
    target.handR = p(base.head.x - 1, base.head.y + 1, 2);
    return target;
  }

  const spread = plan.band === "chibi" ? 4 : 6;
  const aimY = base.chest.y - 1;
  target.elbowL = p(base.chest.x - spread, aimY + 1, facing === "back" ? -1 : 1);
  target.handL = p(base.chest.x - Math.max(3, spread - 1), aimY, facing === "back" ? -1 : 1);
  target.elbowR = p(base.chest.x + spread, aimY + 1, facing === "back" ? -1 : 1);
  target.handR = p(base.head.x + 1, base.head.y + 2, facing === "back" ? -2 : 2);
  return target;
}

function hurtAnimation(plan: BodyPlan, facing: Facing): RigAnimation {
  const base = neutralRig(plan, facing);
  const recoil = plan.band === "chibi" ? [0, 1, 2, 2, 1, 0] : [0, 2, 4, 4, 2, 0];
  const frames = recoil.map((amount, i) => {
    const pose = clonePose(base);
    // Profile recoils opposite its facing; front/back facings use screen-right
    // knockback so the feet remain on their ground row instead of sliding
    // down-screen and leaving the cell.
    const recoilX = facing === "side" ? -amount : amount;
    translate(pose, recoilX, 0);
    move(pose, UPPER, Math.sign(recoilX), -1);
    const result = frame(pose, i < 4 ? "recoil" : "recovery", i === 2 ? 2 : 1);
    if (i === 1 || i === 2) result.event = "flash";
    return result;
  });
  return animation("hurt", "Hurt", false, 0, frames);
}

function applyBob(pose: BodyPose, pelvisY: number, headY: number): void {
  translate(pose, 0, pelvisY);
  const compression = headY - pelvisY;
  move(pose, ["head", "neck"], 0, compression);
  const chestCompression = Math.trunc(compression / 2);
  move(pose, ["chest", "shoulderL", "shoulderR"], 0, chestCompression);
}

function move(pose: BodyPose, joints: readonly BodyJoint[], dx: number, dy: number, dz = 0): void {
  for (const joint of joints) {
    pose[joint].x += dx;
    pose[joint].y += dy;
    pose[joint].z += dz;
  }
}

function blendJoints(
  pose: BodyPose,
  from: BodyPose,
  to: BodyPose,
  joints: readonly BodyJoint[],
  amount: number,
): void {
  for (const joint of joints) {
    pose[joint] = p(
      from[joint].x + (to[joint].x - from[joint].x) * amount,
      from[joint].y + (to[joint].y - from[joint].y) * amount,
      from[joint].z + (to[joint].z - from[joint].z) * amount,
    );
  }
}

function translate(pose: BodyPose, dx: number, dy: number): void {
  move(pose, BODY_JOINTS, dx, dy);
}

function moveLocal(pose: BodyPose, joint: BodyJoint, facing: Facing, forward: number, lateral: number): void {
  const [fx, fy] = forwardAxis(facing);
  const lx = -fy;
  const ly = fx;
  move(pose, [joint], fx * forward + lx * lateral, fy * forward + ly * lateral);
}

function localPoint(origin: Point3, facing: Facing, forward: number, lateral: number): Point3 {
  const [fx, fy] = forwardAxis(facing);
  return p(origin.x + fx * forward - fy * lateral, origin.y + fy * forward + fx * lateral, origin.z);
}

/** Shorten at the cell edge without bending the intended weapon angle. */
function fitPointToCell(plan: BodyPlan, origin: Point3, point: Point3): Point3 {
  const margin = 1;
  const dx = point.x - origin.x;
  const dy = point.y - origin.y;
  let scale = 1;
  if (dx > 0) scale = Math.min(scale, (plan.cellW - 1 - margin - origin.x) / dx);
  else if (dx < 0) scale = Math.min(scale, (margin - origin.x) / dx);
  if (dy > 0) scale = Math.min(scale, (plan.cellH - 1 - margin - origin.y) / dy);
  else if (dy < 0) scale = Math.min(scale, (margin - origin.y) / dy);
  scale = Math.max(0, Math.min(1, scale));
  return p(origin.x + dx * scale, origin.y + dy * scale, point.z);
}

function forwardAxis(facing: Facing): [number, number] {
  if (facing === "side") return [1, 0];
  if (facing === "back") return [0, -1];
  return [0, 1];
}

function frame(pose: BodyPose, key: KeyPose, hold: number): RigFrame {
  return { pose: integerPose(pose), key, hold };
}

function frameWithWeapon(
  pose: BodyPose,
  key: KeyPose,
  hold: number,
  weapon: WeaponVector,
  weaponUse: NonNullable<RigFrame["weaponUse"]>,
): RigFrame {
  return { pose: integerPose(pose), key, hold, weapon: { grip: roundPoint(weapon.grip), tip: roundPoint(weapon.tip) }, weaponUse };
}

function animation(
  id: RigAnimationId,
  name: string,
  loop: boolean,
  loopFrom: number,
  frames: RigFrame[],
): RigAnimation {
  return { id, name, loop, loopFrom, frames };
}

function integerPose(pose: BodyPose): BodyPose {
  return Object.fromEntries(BODY_JOINTS.map((joint) => [joint, roundPoint(pose[joint])])) as BodyPose;
}

function roundPoint(point: Point3): Point3 {
  return p(Math.round(point.x), Math.round(point.y), Math.round(point.z));
}

function p(x: number, y: number, z: number): Point3 {
  return { x, y, z };
}
