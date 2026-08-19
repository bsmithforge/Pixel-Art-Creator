// Ratio-resolved humanoid body plans and the tiny raster vocabulary used to
// draw them.
//
// This is deliberately data + geometry, not a library of traced sprites. The
// two plans express the art direction selected for this project (2.5-head
// chibi and 5-head heroic) and resolve it to whole pixels. Animation owns the
// joint positions; garments reuse these same primitives so a sleeve and the
// arm underneath can never disagree about where the elbow is.

import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";
import type { Facing } from "./skeleton";
import type { Form } from "./material";

export type BodyBand = "chibi" | "heroic";
export type BodyPlanId = "chibi-24" | "heroic-32";

export interface Point3 {
  x: number;
  y: number;
  /** Projected depth: negative is farther away, positive is nearer. */
  z: number;
}

export const BODY_JOINTS = [
  "pelvis",
  "chest",
  "neck",
  "head",
  "shoulderL",
  "shoulderR",
  "elbowL",
  "elbowR",
  "handL",
  "handR",
  "hipL",
  "hipR",
  "kneeL",
  "kneeR",
  "footL",
  "footR",
] as const;

export type BodyJoint = (typeof BODY_JOINTS)[number];
export type BodyPose = Record<BodyJoint, Point3>;

export interface BodyPlan {
  id: BodyPlanId;
  name: string;
  band: BodyBand;
  cellW: number;
  cellH: number;
  /** Occupied neutral body height, before hair, hats or jump displacement. */
  figureH: number;
  top: number;
  soleY: number;
  centerX: number;
  headW: number;
  headH: number;
  neckH: number;
  trunkH: number;
  legH: number;
  shoulderW: number;
  hipW: number;
  armThick: number;
  legThick: number;
  upperArmH: number;
  forearmH: number;
  thighH: number;
  shinH: number;
}

/**
 * Integer resolutions of the chosen proportion bands.
 *
 * The component heights intentionally sum to `figureH`. At these sizes a
 * mathematically exact 2.5 or 5.0 heads is less important than avoiding a
 * half-pixel neck or knee, so the final ratios are 28/11 = 2.55 and
 * 40/8 = 5.0 heads respectively.
 */
export const BODY_PLANS: Record<BodyPlanId, BodyPlan> = {
  "chibi-24": {
    id: "chibi-24",
    name: "Chibi 24×32",
    band: "chibi",
    cellW: 24,
    cellH: 32,
    figureH: 28,
    top: 2,
    soleY: 29,
    centerX: 12,
    headW: 11,
    headH: 11,
    neckH: 1,
    trunkH: 8,
    legH: 8,
    shoulderW: 14,
    hipW: 9,
    armThick: 3,
    legThick: 4,
    upperArmH: 4,
    forearmH: 4,
    thighH: 4,
    shinH: 4,
  },
  "heroic-32": {
    id: "heroic-32",
    name: "Heroic 32×48",
    band: "heroic",
    cellW: 32,
    cellH: 48,
    figureH: 40,
    top: 6,
    soleY: 45,
    centerX: 16,
    headW: 9,
    headH: 8,
    neckH: 2,
    trunkH: 14,
    legH: 16,
    shoulderW: 16,
    hipW: 11,
    armThick: 3,
    legThick: 4,
    upperArmH: 7,
    forearmH: 7,
    thighH: 8,
    shinH: 8,
  },
};

export function bodyPlan(id: BodyPlanId): BodyPlan {
  return BODY_PLANS[id];
}

/** Fail fast when an edited plan crosses a pixel-readability threshold. */
export function validateBodyPlan(plan: BodyPlan): string[] {
  const errors: string[] = [];
  const sum = plan.headH + plan.neckH + plan.trunkH + plan.legH;
  if (sum !== plan.figureH) errors.push(`component heights sum to ${sum}, expected ${plan.figureH}`);
  if (plan.top < 0 || plan.soleY >= plan.cellH) errors.push("neutral figure leaves the cell");
  if (plan.soleY - plan.top + 1 !== plan.figureH) errors.push("top/sole bounds disagree with figureH");
  if (plan.headW < 7) errors.push("headW below 7 cannot separate two 1px eyes and a readable gap");
  if (plan.shoulderW < plan.headW + 2) errors.push("shoulders need at least 1px beyond the head per side");
  if (plan.armThick < 2 || plan.legThick < 2) errors.push("limbs thinner than 2px collapse under shading");
  if (plan.neckH < 1 && plan.figureH >= 24) errors.push("figures 24px and taller need a visible neck row");
  const headsTall = plan.figureH / plan.headH;
  const [minHeads, maxHeads] = plan.band === "chibi" ? [2.4, 2.7] : [4.7, 5.2];
  if (headsTall < minHeads || headsTall > maxHeads) {
    errors.push(`${headsTall.toFixed(2)} heads falls outside ${minHeads}–${maxHeads}`);
  }
  return errors;
}

export interface RasterLayer {
  name: string;
  role: Role;
  /** Normalised authored tone, before tier quantisation and form shading. */
  tone: number;
  depth: number;
  form: Form;
  mask: PixelBuffer;
}

export function maskOf(plan: BodyPlan): PixelBuffer {
  return new PixelBuffer(plan.cellW, plan.cellH);
}

/** Orthographic side projection is body depth, not front-facing shoulder span. */
export function projectedWidths(plan: BodyPlan, facing: Facing): { shoulder: number; hip: number } {
  if (facing !== "side") return { shoulder: plan.shoulderW, hip: plan.hipW };
  return {
    shoulder: Math.max(plan.armThick + 3, Math.round(plan.shoulderW * 0.55)),
    hip: Math.max(plan.legThick + 2, Math.round(plan.hipW * 0.7)),
  };
}

/** Even-height heads rasterize around a half-row while joints remain integral. */
export function headRasterCenterY(plan: BodyPlan, pose: BodyPose): number {
  return pose.head.y + (plan.headH % 2 === 0 ? 0.5 : 0);
}

/** Union `src` into `dst`. Masks use 0/1, never palette indices. */
export function unionMask(dst: PixelBuffer, src: PixelBuffer): void {
  for (let i = 0; i < dst.data.length; i++) if (src.data[i] !== 0) dst.data[i] = 1;
}

/** Remove `cut` from `dst`; used for face openings in hoods and helmets. */
export function subtractMask(dst: PixelBuffer, cut: PixelBuffer): void {
  for (let i = 0; i < dst.data.length; i++) if (cut.data[i] !== 0) dst.data[i] = 0;
}

export function fillRectMask(mask: PixelBuffer, x0: number, y0: number, x1: number, y1: number): void {
  const left = Math.min(Math.round(x0), Math.round(x1));
  const right = Math.max(Math.round(x0), Math.round(x1));
  const top = Math.min(Math.round(y0), Math.round(y1));
  const bottom = Math.max(Math.round(y0), Math.round(y1));
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) mask.set(x, y, 1);
}

/** Filled integer ellipse. Half-pixel padding keeps a requested 3px form 3px wide. */
export function fillEllipseMask(mask: PixelBuffer, cx: number, cy: number, rx: number, ry: number): void {
  const safeRx = Math.max(0.5, rx);
  const safeRy = Math.max(0.5, ry);
  const x0 = Math.floor(cx - safeRx - 0.25);
  const x1 = Math.ceil(cx + safeRx + 0.25);
  const y0 = Math.floor(cy - safeRy - 0.25);
  const y1 = Math.ceil(cy + safeRy + 0.25);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / (safeRx + 0.25);
      const dy = (y - cy) / (safeRy + 0.25);
      if (dx * dx + dy * dy <= 1) mask.set(x, y, 1);
    }
  }
}

/**
 * Capsule with independently tapered ends. Pixel centres are tested against
 * the nearest point on the segment, so diagonal limbs do not develop holes.
 */
export function fillTaperedCapsuleMask(
  mask: PixelBuffer,
  from: Point3,
  to: Point3,
  fromRadius: number,
  toRadius: number,
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy;
  const maxR = Math.max(fromRadius, toRadius) + 0.5;
  const x0 = Math.floor(Math.min(from.x, to.x) - maxR);
  const x1 = Math.ceil(Math.max(from.x, to.x) + maxR);
  const y0 = Math.floor(Math.min(from.y, to.y) - maxR);
  const y1 = Math.ceil(Math.max(from.y, to.y) + maxR);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = len2 === 0 ? 0 : clamp01(((x - from.x) * dx + (y - from.y) * dy) / len2);
      const px = from.x + dx * t;
      const py = from.y + dy * t;
      const radius = fromRadius + (toRadius - fromRadius) * t + 0.2;
      if ((x - px) ** 2 + (y - py) ** 2 <= radius * radius) mask.set(x, y, 1);
    }
  }
}

/** Tapered vertical-ish mass used for torsos, skirts, robes and cloaks. */
export function fillTaperedMassMask(
  mask: PixelBuffer,
  from: Point3,
  to: Point3,
  fromWidth: number,
  toWidth: number,
): void {
  const steps = Math.max(1, Math.abs(to.y - from.y), Math.abs(to.x - from.x));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.round(from.x + (to.x - from.x) * t);
    const cy = Math.round(from.y + (to.y - from.y) * t);
    const width = Math.max(1, Math.round(fromWidth + (toWidth - fromWidth) * t));
    const left = cx - Math.floor((width - 1) / 2);
    for (let x = left; x < left + width; x++) mask.set(x, cy, 1);
  }
}

/** One-pixel line, used for trims and weapon highlights. */
export function fillLineMask(mask: PixelBuffer, from: Point3, to: Point3): void {
  const steps = Math.max(1, Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    mask.set(Math.round(from.x + (to.x - from.x) * t), Math.round(from.y + (to.y - from.y) * t), 1);
  }
}

/**
 * Naked body layers. Garments are independent overlays generated from the
 * same pose in `wardrobe.ts`.
 */
export function bodyLayers(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer[] {
  const layers: RasterLayer[] = [];
  const limbRadius = (plan.armThick - 1) / 2;
  const legRadius = (plan.legThick - 1) / 2;

  const addLimb = (
    side: "L" | "R",
    kind: "arm" | "leg",
    points: [BodyJoint, BodyJoint, BodyJoint],
    radius: number,
  ): void => {
    const mask = maskOf(plan);
    const [a, b, c] = points.map((j) => pose[j]) as [Point3, Point3, Point3];
    fillTaperedCapsuleMask(mask, a, b, radius, radius);
    fillTaperedCapsuleMask(mask, b, c, radius, Math.max(0.75, radius - 0.25));
    if (kind === "arm") fillEllipseMask(mask, c.x, c.y, Math.max(0.75, radius), Math.max(0.75, radius));
    else {
      const toe = facing === "side" ? 1 : side === "L" ? -1 : 1;
      fillTaperedCapsuleMask(mask, c, { x: c.x + toe, y: c.y, z: c.z }, radius, radius);
    }
    const z = Math.round((a.z + b.z + c.z) / 3);
    const base = kind === "arm" ? (z < 0 ? 16 : 46) : 20 + z;
    layers.push({ name: `${kind}-${side}`, role: "skin", tone: 0.62, depth: base, form: "cylinder", mask });
  };

  addLimb("L", "leg", ["hipL", "kneeL", "footL"], legRadius);
  addLimb("R", "leg", ["hipR", "kneeR", "footR"], legRadius);
  addLimb("L", "arm", ["shoulderL", "elbowL", "handL"], limbRadius);
  addLimb("R", "arm", ["shoulderR", "elbowR", "handR"], limbRadius);

  const torso = maskOf(plan);
  const shoulderCenter = midpoint(pose.shoulderL, pose.shoulderR);
  const hipCenter = midpoint(pose.hipL, pose.hipR);
  const widths = projectedWidths(plan, facing);
  fillTaperedMassMask(torso, shoulderCenter, hipCenter, widths.shoulder, widths.hip);
  layers.push({ name: "torso", role: "skin", tone: 0.62, depth: 30, form: "cylinder", mask: torso });

  const neck = maskOf(plan);
  const neckHalf = 1;
  fillRectMask(
    neck,
    pose.neck.x - neckHalf,
    Math.min(pose.neck.y, shoulderCenter.y),
    pose.neck.x + neckHalf,
    Math.max(pose.neck.y, shoulderCenter.y),
  );
  layers.push({ name: "neck", role: "skin", tone: 0.62, depth: 36, form: "cylinder", mask: neck });

  const head = maskOf(plan);
  const topDownSquash = facing === "overhead" ? 1 : 0;
  fillEllipseMask(head, pose.head.x, headRasterCenterY(plan, pose), (plan.headW - 1) / 2, (plan.headH - 1) / 2 - topDownSquash);
  layers.push({ name: "head", role: "skin", tone: 0.62, depth: 60, form: "sphere", mask: head });

  return layers.sort((a, b) => a.depth - b.depth);
}

export function midpoint(a: Point3, b: Point3): Point3 {
  return {
    x: Math.round((a.x + b.x) / 2),
    y: Math.round((a.y + b.y) / 2),
    z: Math.round((a.z + b.z) / 2),
  };
}

export function clonePose(pose: BodyPose): BodyPose {
  return Object.fromEntries(BODY_JOINTS.map((joint) => [joint, { ...pose[joint] }])) as BodyPose;
}

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
