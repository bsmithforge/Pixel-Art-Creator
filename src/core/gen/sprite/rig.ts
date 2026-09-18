import { BODY_JOINTS, BODY_PLAN, type BodyPlan, type BodyPose, type FootAttitude, type Point3 } from "./body";
import type { Facing } from "./facing";
import type { FrameGuides } from "../types";
import { walkCycle } from "./poses/walk";
import { runCycle } from "./poses/run";
import { idlePoses } from "./poses/idle";
import { jumpPoses } from "./poses/jump";

export const RIG_ANIMATION_IDS = ["idle", "walk", "run", "jump"] as const;
export type RigAnimationId = (typeof RIG_ANIMATION_IDS)[number];
export type Vec = readonly [number, number];
/**
 * One limb in one frame, authored the way an artist poses a dummy: where the
 * extremity is, which way the joint bends, and how much of the limb the camera
 * sees. Side view: `end` is [forward, down]. Front/back: [outward, down].
 *
 * `reach` is foreshortening. A leg swinging toward or away from a front camera
 * projects shorter, so both segments are scaled by `reach`; with the ankle
 * lifted the two-bone solve then puts the knee visibly OUT on screen, which
 * is the cheat every top-down artist draws. Nothing is hidden in depth.
 */
export interface LimbKey {
  end: Vec;
  bend?: "fwd" | "back" | "out" | "in";
  /**
   * Foreshortening. A number scales both segments; `"fit"` scales them so the
   * limb is exactly straight to `end` — the front-view way to draw a knee or
   * elbow that bends toward the camera (shorter, no sideways kick).
   */
  reach?: number | "fit";
  foot?: FootAttitude;
  z?: "near" | "far";
  /** Explicit joint relative to the limb origin, for the rare frame IK gets wrong. */
  joint?: Vec;
}
export interface PoseSpec {
  id: string; label: string; ms: number; root: Vec; chest?: Vec; head?: Vec;
  legL: LimbKey; legR: LimbKey; armL: LimbKey; armR: LimbKey;
}
export interface CycleSpec {
  ids: string[]; labels: string[]; ms: number; root: number[]; head?: number[];
  chest?: Vec[]; leg: LimbKey[]; arm: LimbKey[];
}
export interface RigFrame {
  pose: BodyPose; key: string; label: string; ms: number; spec: PoseSpec;
}
export interface RigAnimation { id: RigAnimationId; frames: RigFrame[]; loop: boolean }

/** Analytic two-bone IK. Return the clamp distance so authoring errors cannot hide. */
export function solveTwoBone(origin: Vec, target: Vec, l1: number, l2: number, bendSide = 1) {
  const dx = target[0] - origin[0], dy = target[1] - origin[1];
  const raw = Math.hypot(dx, dy);
  const d = Math.min(l1 + l2, Math.max(Math.abs(l1 - l2), raw));
  const ux = raw ? dx / raw : 0, uy = raw ? dy / raw : 1;
  const along = d ? (l1 * l1 - l2 * l2 + d * d) / (2 * d) : 0;
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return {
    joint: [origin[0] + along * ux - bendSide * height * uy,
      origin[1] + along * uy + bendSide * height * ux] as Vec,
    end: [origin[0] + ux * d, origin[1] + uy * d] as Vec,
    clamped: Math.abs(raw - d),
  };
}

export function solvePose(plan: BodyPlan, facing: Facing, spec: PoseSpec): BodyPose {
  const cx = plan.centerX;
  // Round x AWAY from the centre line so a left joint and its mirror land on
  // mirrored pixels (Math.round alone sends 12.5 → 13 but 19.5 → 20).
  const roundX = (x: number): number => cx + Math.sign(x - cx) * Math.round(Math.abs(x - cx));
  const p = (x: number, y: number, z = 0): Point3 => ({ x: roundX(x), y: Math.round(y), z });
  const shoulderY = plan.top + plan.headH + plan.neckH;
  const hipY = shoulderY + plan.trunkH - 1;
  const ankleY = plan.soleY - 2;
  const [rx, ry] = spec.root;
  const [tx, ty] = spec.chest ?? [0, 0];
  const [hx, hy] = spec.head ?? [0, 0];
  const pose = {
    pelvis: p(cx + rx, hipY + ry),
    chest: p(cx + rx + tx, shoulderY + Math.round(plan.trunkH * 0.35) + ry + ty),
    neck: p(cx + rx + tx, shoulderY - plan.neckH + ry + ty),
    head: p(cx + rx + tx + hx, plan.top + Math.floor((plan.headH - 1) / 2) + ry + ty + hy),
    feet: { L: spec.legL.foot ?? "plant", R: spec.legR.foot ?? "plant" },
    reachErrors: [],
  } as unknown as BodyPose;
  // Thighs are 5px wide and touch at the crotch; ±3 keeps a 1px gap below it.
  const hipSpan = Math.max(2, Math.floor((plan.hipW - 5) / 2));
  // Set the arm joint just inside the nominal shoulder span. The deltoid still
  // reaches the full silhouette width, but now overlaps the chest mass instead
  // of hanging from it by a diagonal pixel.
  const shoulderSpan = Math.max(1, Math.floor((plan.shoulderW - plan.armThick) / 2));
  for (const side of ["L", "R"] as const) {
    // Front/back: L is screen-left and "outward" points away from the centre
    // line. Side view: L is the near side, the far limb sits 1px behind so the
    // two never fully overlap, and "outward" simply means forward (+x).
    const outward = facing === "side" ? 1 : side === "L" ? -1 : 1;
    const farShift = facing === "side" && side === "R" ? -1 : 0;
    const hipX = facing === "side" ? cx + farShift : cx + outward * hipSpan;
    const shoulderX = facing === "side" ? cx + farShift : cx + outward * shoulderSpan;
    for (const kind of ["leg", "arm"] as const) {
      const key = spec[`${kind}${side}`];
      const z = key.z === "far" ? -1 : 1;
      const origin = kind === "leg"
        ? p(hipX + rx, hipY + ry, z)
        : p(shoulderX + rx + tx, shoulderY + ry + ty, z);
      // Legs are anchored to the ground: the root bob never drags a planted
      // foot with it. Arms hang from the body and follow the shoulders.
      const target: Vec = kind === "leg"
        ? [hipX + outward * key.end[0], ankleY + key.end[1]]
        : [origin.x + outward * key.end[0], origin.y + key.end[1]];
      const l1 = kind === "leg" ? plan.thighH : plan.upperArmH;
      const l2 = kind === "leg" ? plan.shinH : plan.forearmH;
      const reach = key.reach === "fit"
        ? Math.min(1, Math.hypot(target[0] - origin.x, target[1] - origin.y) / (l1 + l2))
        : key.reach ?? 1;
      const a = l1 * reach;
      const b = l2 * reach;
      const bend = key.bend ?? (facing === "side" ? (kind === "leg" ? "fwd" : "back") : "out");
      const direction = bend === "fwd" ? -1 : bend === "back" ? 1 : bend === "out" ? -outward : outward;
      const solved = solveTwoBone([origin.x, origin.y], target, a, b, direction);
      const joint = key.joint ? [origin.x + outward * key.joint[0], origin.y + key.joint[1]] : solved.joint;
      pose.reachErrors.push(solved.clamped);
      if (kind === "leg") {
        pose[`hip${side}`] = origin;
        pose[`knee${side}`] = p(joint[0], joint[1], z);
        pose[`foot${side}`] = p(solved.end[0], solved.end[1], z);
        const foot = pose[`foot${side}`];
        const planted = !["lift", "sole"].includes(pose.feet[side]);
        pose[`toe${side}`] = p(foot.x + (facing === "side" ? 2 : 0), planted ? plan.soleY : foot.y + 2, z);
      } else {
        pose[`shoulder${side}`] = origin;
        pose[`elbow${side}`] = p(joint[0], joint[1], z);
        pose[`hand${side}`] = p(solved.end[0], solved.end[1], z);
      }
    }
  }
  return pose;
}

export function expandCycle(cycle: CycleSpec, facing: Facing): PoseSpec[] {
  if ([cycle.ids, cycle.labels, cycle.root, cycle.leg, cycle.arm].some(a => a.length !== 8)) {
    throw new Error("A full cycle must author eight entries");
  }
  const limb = (key: LimbKey, side: "L" | "R"): LimbKey => ({ ...key,
    ...(facing === "side" ? { z: side === "L" ? "near" : "far" } as const : {}),
  });
  return cycle.ids.map((id, i) => ({ id, label: cycle.labels[i], ms: cycle.ms,
    root: [0, cycle.root[i]], head: [0, cycle.head?.[i] ?? 0], chest: cycle.chest?.[i],
    legL: limb(cycle.leg[i], "L"), legR: limb(cycle.leg[(i + 4) % 8], "R"),
    armL: limb(cycle.arm[i], "L"), armR: limb(cycle.arm[(i + 4) % 8], "R"),
  }));
}

/** Walk drops down, then up. Run retains flight/contact, dropping fall then recover. */
export function reduceCycle(frames: RigFrame[], count: 6 | 4): RigFrame[] {
  if (frames.length !== 8) throw new Error("Reduction requires a full eight-frame cycle");
  const indices = count === 4 ? [0, 2, 4, 6] : [0, 2, 3, 4, 6, 7];
  const duration = frames.reduce((sum, f) => sum + f.ms, 0);
  return indices.map((index, i) => ({ ...frames[index], ms: Math.round((i + 1) * duration / count) - Math.round(i * duration / count) }));
}

/** Scale authored limb gestures with the selected stature, keeping 1px cues visible. */
function scaleSpecsForPlan(specs: PoseSpec[], plan: BodyPlan): PoseSpec[] {
  const baseArm = BODY_PLAN.upperArmH + BODY_PLAN.forearmH;
  const arm = plan.upperArmH + plan.forearmH;
  const baseLeg = BODY_PLAN.thighH + BODY_PLAN.shinH;
  const leg = plan.thighH + plan.shinH;
  const component = (value: number, scale: number): number => value === 0
    ? 0
    : Math.sign(value) * Math.max(1, Math.round(Math.abs(value) * scale));
  const scaleLimb = (key: LimbKey, kind: "arm" | "leg"): LimbKey => {
    const scale = kind === "arm" ? arm / baseArm : leg / baseLeg;
    // Short limbs reduce wide gestures to stay reachable; tall limbs retain
    // the authored horizontal stride so height does not also become speed.
    const horizontalScale = Math.min(1, scale);
    const out: LimbKey = { ...key, end: [component(key.end[0], horizontalScale), component(key.end[1], scale)] };
    if (key.joint) {
      const jointYScale = kind === "arm"
        ? plan.upperArmH / BODY_PLAN.upperArmH
        : plan.thighH / BODY_PLAN.thighH;
      out.joint = [component(key.joint[0], horizontalScale), component(key.joint[1], jointYScale)];
    }
    return out;
  };
  return specs.map(spec => {
    const shoulderY = plan.top + plan.headH + plan.neckH + spec.root[1] + (spec.chest?.[1] ?? 0);
    const armInCell = (key: LimbKey): LimbKey => {
      const scaled = scaleLimb(key, "arm");
      return { ...scaled, end: [scaled.end[0], Math.max(scaled.end[1], -shoulderY)] };
    };
    return {
      ...spec,
      legL: scaleLimb(spec.legL, "leg"),
      legR: scaleLimb(spec.legR, "leg"),
      armL: armInCell(spec.armL),
      armR: armInCell(spec.armR),
    };
  });
}

export function rigAnimation(plan: BodyPlan, facing: Facing, id: RigAnimationId, count: 8 | 6 | 4 = 8): RigAnimation {
  const authored = id === "walk" ? expandCycle(walkCycle(facing), facing)
    : id === "run" ? expandCycle(runCycle(facing), facing)
    : id === "idle" ? idlePoses(facing) : jumpPoses(facing);
  const specs = scaleSpecsForPlan(authored, plan);
  const frames = specs.map(spec => ({ pose: solvePose(plan, facing, spec), key: spec.id, label: spec.label, ms: spec.ms, spec }));
  return { id, loop: id !== "jump", frames: (id === "walk" || id === "run") && count !== 8 ? reduceCycle(frames, count) : frames };
}

export function neutralRig(plan: BodyPlan, facing: Facing): BodyPose {
  return solvePose(plan, facing, idlePoses(facing)[0]);
}

export function guidesFor(pose: BodyPose, plan: BodyPlan): FrameGuides {
  const vec = (p: Point3): Vec => [p.x, p.y];
  const lines: [Vec, Vec][] = [[vec(pose.head), vec(pose.neck)], [vec(pose.neck), vec(pose.pelvis)],
    [[1, plan.soleY], [plan.cellW - 2, plan.soleY]]];
  for (const side of ["L", "R"] as const) {
    for (const chain of [[pose[`shoulder${side}`], pose[`elbow${side}`], pose[`hand${side}`]],
      [pose[`hip${side}`], pose[`knee${side}`], pose[`foot${side}`], pose[`toe${side}`]]]) {
      for (let i = 1; i < chain.length; i++) lines.push([vec(chain[i - 1]), vec(chain[i])]);
    }
  }
  return { points: BODY_JOINTS.map(label => ({ ...pose[label], label })), lines };
}
