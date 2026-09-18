import { BODY_JOINTS, type BodyPlan, type BodyPose, type FootAttitude, type Point3 } from "./body";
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

/** Limb length (two segments) the pose tables were authored against. */
export const REFERENCE_LIMB = 14;

export function solvePose(plan: BodyPlan, facing: Facing, spec: PoseSpec): BodyPose {
  const cx = plan.centerX;
  // Round x AWAY from the centre line so a left joint and its mirror land on
  // mirrored pixels (Math.round alone sends 12.5 → 13 but 19.5 → 20).
  const roundX = (x: number): number => cx + Math.sign(x - cx) * Math.round(Math.abs(x - cx));
  const p = (x: number, y: number, z = 0): Point3 => ({ x: roundX(x), y: Math.round(y), z });
  const shoulderY = plan.top + plan.headH + plan.neckH;
  const hipY = shoulderY + plan.trunkH - 1;
  const ankleY = plan.soleY - 2;
  // The bob is a fraction of the stride, so it scales with the legs like the
  // stride does (rounded, so the reference build is untouched).
  const legScale = (plan.thighH + plan.shinH) / REFERENCE_LIMB;
  const [rx, rawRy] = spec.root;
  const ry = Math.sign(rawRy) * Math.round(Math.abs(rawRy) * legScale);
  // Posture is a standing offset under every animation: a slouch carries the
  // head forward and down with the chest back; a proud stance does the reverse.
  const posture = plan.posture ?? 0.6;
  const lean = facing === "side" ? Math.round((posture - 0.5) * 2) : 0;   // -1 … +1
  const [tx, ty] = [(spec.chest?.[0] ?? 0) + lean, spec.chest?.[1] ?? 0];
  const [hx, hy] = [(spec.head?.[0] ?? 0) - lean + (facing === "side" && posture < 0.3 ? 1 : 0), (spec.head?.[1] ?? 0) + (posture < 0.3 ? 1 : 0)];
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
      const l1 = kind === "leg" ? plan.thighH : plan.upperArmH;
      const l2 = kind === "leg" ? plan.shinH : plan.forearmH;
      // Tables are authored against the 40px reference (14px legs and arms).
      // Targets scale with the limb they belong to, so a long-legged or
      // short-armed build keeps the same stride and swing by construction.
      const scale = (l1 + l2) / REFERENCE_LIMB;
      const target: Vec = kind === "leg"
        ? [hipX + outward * key.end[0] * scale, ankleY + key.end[1] * scale]
        // Arms raised overhead on a tall build stop one row inside the cell.
        : [origin.x + outward * key.end[0] * scale, Math.max(1, origin.y + key.end[1] * scale)];
      const reach = key.reach === "fit"
        ? Math.min(1, Math.hypot(target[0] - origin.x, target[1] - origin.y) / (l1 + l2))
        : key.reach ?? 1;
      const a = l1 * reach;
      const b = l2 * reach;
      const bend = key.bend ?? (facing === "side" ? (kind === "leg" ? "fwd" : "back") : "out");
      const direction = bend === "fwd" ? -1 : bend === "back" ? 1 : bend === "out" ? -outward : outward;
      const solved = solveTwoBone([origin.x, origin.y], target, a, b, direction);
      // An explicit joint is authored against the reference limb too.
      const joint = key.joint ? [origin.x + outward * key.joint[0] * scale, origin.y + key.joint[1] * scale] : solved.joint;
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

export function rigAnimation(plan: BodyPlan, facing: Facing, id: RigAnimationId, count: 8 | 6 | 4 = 8): RigAnimation {
  const authored = id === "walk" ? expandCycle(walkCycle(facing), facing)
    : id === "run" ? expandCycle(runCycle(facing), facing)
    : id === "idle" ? idlePoses(facing) : jumpPoses(facing);
  const frames = authored.map(spec => ({ pose: solvePose(plan, facing, spec), key: spec.id, label: spec.label, ms: spec.ms, spec }));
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
