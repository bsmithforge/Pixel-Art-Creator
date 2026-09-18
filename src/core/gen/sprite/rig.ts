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
export interface LimbKey {
  end: Vec;
  bend?: "fwd" | "back" | "out" | "in";
  reach?: number;
  /** Fraction of bend visible sideways. Front knees bend mostly into depth. */
  bendProjection?: number;
  /** Forward/backward target distance, hidden by a front/back camera. */
  forward?: number;
  foot?: FootAttitude;
  z?: "near" | "far";
  /** Explicit joint relative to the limb origin; still subject to length tests. */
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

/** Spatial IK: the pole chooses the bend plane instead of forcing it onto the screen. */
export function solveSpatialLimb(target: readonly [number, number, number], l1: number, l2: number,
  pole: readonly [number, number, number]) {
  const raw = Math.hypot(...target);
  const d = Math.min(l1 + l2, Math.max(Math.abs(l1 - l2), raw));
  const u = raw ? target.map(n => n / raw) : [0, 1, 0];
  const dot = pole.reduce((sum, n, i) => sum + n * u[i], 0);
  let perpendicular = pole.map((n, i) => n - dot * u[i]);
  let norm = Math.hypot(...perpendicular);
  if (norm < 1e-8) {
    const fallback = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const dotFallback = fallback.reduce((sum, n, i) => sum + n * u[i], 0);
    perpendicular = fallback.map((n, i) => n - dotFallback * u[i]);
    norm = Math.hypot(...perpendicular);
  }
  const along = d ? (l1 * l1 - l2 * l2 + d * d) / (2 * d) : 0;
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return { joint: u.map((n, i) => n * along + perpendicular[i] / norm * h),
    end: u.map(n => n * d), clamped: Math.abs(raw - d) };
}

export function solvePose(plan: BodyPlan, facing: Facing, spec: PoseSpec): BodyPose {
  const p = (x: number, y: number, z = 0): Point3 => ({ x: Math.round(x), y: Math.round(y), z });
  const cx = plan.centerX, shoulderY = plan.top + plan.headH + plan.neckH;
  const hipY = shoulderY + plan.trunkH - 1, ankleY = plan.soleY - 2;
  const [rx, ry] = spec.root, [tx, ty] = spec.chest ?? [0, 0], [hx, hy] = spec.head ?? [0, 0];
  const pose = {
    pelvis: p(cx + rx, hipY + ry), chest: p(cx + rx + tx, shoulderY + 5 + ry + ty),
    neck: p(cx + rx + tx, shoulderY - plan.neckH + ry + ty),
    head: p(cx + rx + tx + hx, plan.top + Math.floor((plan.headH - 1) / 2) + ry + ty + hy),
    feet: { L: spec.legL.foot ?? "plant", R: spec.legR.foot ?? "plant" }, reachErrors: [], bendDepth: {},
  } as unknown as BodyPose;
  for (const side of ["L", "R"] as const) {
    const outward = facing === "side" ? 1 : side === "L" ? -1 : 1;
    // Near side is L. The far-side origin AND target share the 1px offset.
    const hipX = facing === "side" ? cx - (side === "R" ? 1 : 0) : cx + outward * 3;
    const shoulderX = facing === "side" ? cx - (side === "R" ? 1 : 0) : cx + outward * Math.floor((plan.shoulderW - 1) / 2);
    for (const kind of ["leg", "arm"] as const) {
      const key = spec[`${kind}${side}`];
      const z = key.z === "far" ? -1 : 1;
      const origin = kind === "leg" ? p(hipX + rx, hipY + ry, z) : p(shoulderX + rx + tx, shoulderY + ry + ty, z);
      const target: Vec = kind === "leg"
        ? [hipX + outward * key.end[0], ankleY + key.end[1]]
        : [origin.x + outward * key.end[0], origin.y + key.end[1]];
      const reach = key.reach ?? 1;
      const a = (kind === "leg" ? plan.thighH : plan.upperArmH) * reach;
      const b = (kind === "leg" ? plan.shinH : plan.forearmH) * reach;
      const bend = key.bend ?? (facing === "side" ? "fwd" : "out");
      const direction = bend === "fwd" ? -1 : bend === "back" ? 1 : bend === "out" ? -outward : outward;
      const projection = key.bendProjection ?? (facing === "side" ? 1 : kind === "leg" ? 0.12 : 0.2);
      const solved = solveTwoBone([origin.x, origin.y], target, a, b, direction);
      const spatial = facing === "side" ? undefined : solveSpatialLimb(
        [target[0] - origin.x, target[1] - origin.y, key.forward ?? 0], a, b,
        [outward * projection, 0, (kind === "leg" ? 1 : -1) * Math.sqrt(1 - projection ** 2)],
      );
      const end = spatial ? [origin.x + spatial.end[0], origin.y + spatial.end[1]] : solved.end;
      const joint = key.joint ? [origin.x + outward * key.joint[0], origin.y + key.joint[1]]
        : spatial ? [origin.x + spatial.joint[0], origin.y + spatial.joint[1]] : solved.joint;
      pose.reachErrors.push(spatial?.clamped ?? solved.clamped);
      pose.bendDepth[`${kind === "leg" ? "knee" : "elbow"}${side}`] = key.joint ? 0 : spatial?.joint[2] ?? 0;
      pose.bendDepth[`${kind === "leg" ? "foot" : "hand"}${side}`] = spatial?.end[2] ?? 0;
      if (kind === "leg") {
        pose[`hip${side}`] = origin;
        pose[`knee${side}`] = p(joint[0], joint[1], z);
        pose[`foot${side}`] = p(end[0], end[1], z);
        const foot = pose[`foot${side}`];
        const planted = !["lift", "sole"].includes(pose.feet[side]);
        pose[`toe${side}`] = p(foot.x + (facing === "side" ? 2 : 0), planted ? plan.soleY : foot.y + 2, z);
      } else {
        pose[`shoulder${side}`] = origin;
        pose[`elbow${side}`] = p(joint[0], joint[1], z);
        pose[`hand${side}`] = p(end[0], end[1], z);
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
  const specs = id === "walk" ? expandCycle(walkCycle(facing), facing)
    : id === "run" ? expandCycle(runCycle(facing), facing)
    : id === "idle" ? idlePoses(facing) : jumpPoses(facing);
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
