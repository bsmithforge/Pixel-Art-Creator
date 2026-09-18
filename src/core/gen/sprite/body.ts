import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";
import type { Facing } from "./facing";
import type { Form } from "./material";

export type FootAttitude = "flat" | "heel" | "toe" | "lift" | "plant" | "sole";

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
  "toeL",
  "toeR",
] as const;

export type BodyJoint = (typeof BODY_JOINTS)[number];
export type BodyPose = Record<BodyJoint, Point3> & {
  feet: Record<"L" | "R", FootAttitude>;
  /** Per-limb clamp distance when a target exceeded reach; tests keep it near zero. */
  reachErrors: number[];
};

export interface BodyPlan {
  id: "heroic-32";
  name: string;
  cellW: number;
  cellH: number;
  /** Occupied neutral body height. */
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
 * The one body: a 5-head "heroic" figure resolved to whole pixels.
 *
 * 8 head + 2 neck + 14 trunk + 16 legs = 40 rows on a 48-row cell. Legs are
 * thigh 7 + shin 7 + a 2-row foot, so the ankle sits two rows above the sole
 * and a foot can be drawn as its own block — the part that sells a walk.
 * Wrists land level with the crotch (7 + 7 from a shoulder at row 16), which
 * is where a 5-head figure's hands hang.
 */
export const BODY_PLAN: BodyPlan = {
  id: "heroic-32", name: "Heroic 32×48", cellW: 32, cellH: 48,
  figureH: 40, top: 6, soleY: 45, centerX: 16,
  headW: 9, headH: 8, neckH: 2, trunkH: 14, legH: 16,
  shoulderW: 16, hipW: 11, armThick: 3, legThick: 4,
  upperArmH: 7, forearmH: 7, thighH: 7, shinH: 7,
};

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
  if (plan.thighH + plan.shinH + 2 !== plan.legH) errors.push("legH must be thigh + shin + a 2-row foot");
  const headsTall = plan.figureH / plan.headH;
  const [minHeads, maxHeads] = [4.7, 5.3];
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

/**
 * Trunk widths. `shoulderW` is the span the arms hang from; the trunk under it
 * is one arm thickness narrower per side, so a hanging arm reads as a limb
 * beside the body rather than as the body's own edge. In profile the trunk is
 * body depth, not shoulder span.
 */
export function projectedWidths(plan: BodyPlan, facing: Facing): { shoulder: number; hip: number } {
  if (facing !== "side") return { shoulder: plan.shoulderW - plan.armThick - 1, hip: plan.hipW };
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

/** Naked mannequin: limbs, extremities, torso, neck, cranium/jaw and eyes. */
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
    // Shoulder/thigh mass tapers into the joint; calves taper into ankles.
    // Uniform tubes made every joint look like a kink in a hose.
    const jointRadius = kind === "arm" ? 0.85 : 1.05;
    fillTaperedCapsuleMask(mask, a, b, radius, jointRadius);
    const calf = { x: b.x + (c.x - b.x) * 0.35, y: b.y + (c.y - b.y) * 0.35, z: b.z };
    fillTaperedCapsuleMask(mask, b, calf, jointRadius, kind === "leg" ? 1.4 : 1);
    fillTaperedCapsuleMask(mask, calf, c, kind === "leg" ? 1.4 : 1, 0.7);
    const z = Math.round((a.z + b.z + c.z) / 3);
    const base = kind === "arm" ? (z < 0 ? 16 : 46) : 20 + z;
    // Near limbs a touch lighter than the trunk, far limbs clearly darker: in
    // profile the near arm hangs over the trunk and only tone separates them.
    layers.push({ name: `${kind}-${side}`, role: "skin", tone: z < 0 ? 0.42 : kind === "arm" ? 0.7 : 0.62, depth: base, form: "cylinder", mask });
    const tip = maskOf(plan);
    if (kind === "arm") {
      fillRectMask(tip, c.x, c.y, c.x + (facing === "side" ? 1 : side === "L" ? -1 : 1), c.y + 1);
    } else {
      const attitude = pose.feet[side];
      const grounded = !["lift", "sole"].includes(attitude);
      const bottom = grounded ? plan.soleY : c.y + 2;
      if (facing === "side") {
        // Four heel→toe columns; rotate one row around the contact pixel.
        for (let dx = -1; dx <= 2; dx++) {
          const y = bottom - (attitude === "heel" && dx > 0 ? 1 : attitude === "toe" && dx < 1 ? 1 : 0);
          fillRectMask(tip, c.x + dx, Math.min(c.y, y - 1), c.x + dx, y);
        }
      } else {
        fillRectMask(tip, c.x - 1, Math.min(c.y, bottom - 1), c.x + 1, bottom);
      }
    }
    layers.push({ name: `${kind === "arm" ? "hand" : "foot"}-${side}`, role: "skin",
      tone: kind === "leg" && pose.feet[side] === "sole" ? 0.3 : z < 0 ? 0.46 : 0.62,
      depth: base + 1, form: "flat", mask: tip });
  };

  addLimb("L", "leg", ["hipL", "kneeL", "footL"], legRadius);
  addLimb("R", "leg", ["hipR", "kneeR", "footR"], legRadius);
  addLimb("L", "arm", ["shoulderL", "elbowL", "handL"], limbRadius);
  addLimb("R", "arm", ["shoulderR", "elbowR", "handR"], limbRadius);

  const torso = maskOf(plan);
  const shoulderCenter = midpoint(pose.shoulderL, pose.shoulderR);
  const hipCenter = midpoint(pose.hipL, pose.hipR);
  const widths = projectedWidths(plan, facing);
  const rib = { ...shoulderCenter, y: shoulderCenter.y + 3 };
  const waist = { x: Math.round((shoulderCenter.x + hipCenter.x) / 2), y: hipCenter.y - 3, z: 0 };
  // Sloping shoulders, rib cage, waist and pelvis are separate silhouette landmarks.
  // The top row spans shoulder to shoulder (it is what the arms hang from); the
  // trunk below is narrower so the arms sit beside it.
  const span = facing === "side" ? widths.shoulder : plan.shoulderW - 2;
  fillTaperedMassMask(torso, { ...shoulderCenter, y: shoulderCenter.y - 1 }, shoulderCenter, span - 2, span);
  fillTaperedMassMask(torso, shoulderCenter, rib, widths.shoulder, widths.shoulder);
  fillTaperedMassMask(torso, rib, waist, widths.shoulder, widths.hip - 2);
  fillTaperedMassMask(torso, waist, hipCenter, widths.hip - 2, widths.hip);
  layers.push({ name: "torso", role: "skin", tone: 0.62, depth: 30, form: "cylinder", mask: torso });

  const neck = maskOf(plan);
  const neckHalf = 1;
  fillRectMask(
    neck,
    pose.neck.x - neckHalf,
    Math.min(pose.neck.y, shoulderCenter.y, pose.head.y + Math.floor(plan.headH / 2)),
    pose.neck.x + neckHalf,
    Math.max(pose.neck.y, shoulderCenter.y),
  );
  layers.push({ name: "neck", role: "skin", tone: 0.62, depth: 36, form: "cylinder", mask: neck });

  const head = maskOf(plan);
  const headY = headRasterCenterY(plan, pose);
  const top = pose.head.y - Math.floor((plan.headH - 1) / 2);
  // A compact skull with temples and a narrowing jaw. No bulbous cranium or beak.
  const rows = facing === "side" ? [4, 6, 8, 8, 8, 7, 6, 4] : [5, 7, 9, 9, 9, 7, 7, 5];
  rows.forEach((width, row) => {
    const cx = pose.head.x + (facing === "side" && row >= 3 ? 1 : 0);
    fillRectMask(head, cx - Math.floor(width / 2), top + row, cx + Math.ceil(width / 2) - 1, top + row);
  });
  layers.push({ name: "head", role: "skin", tone: 0.62, depth: 60, form: "sphere", mask: head });
  if (facing !== "back") {
    const eyes = maskOf(plan);
    const y = Math.round(headY);
    if (facing === "front") { eyes.set(pose.head.x - 2, y, 1); eyes.set(pose.head.x + 2, y, 1); }
    else eyes.set(pose.head.x + 3, y, 1);
    layers.push({ name: "eyes", role: "ink", tone: 0, depth: 66, form: "flat", mask: eyes });
  }
  return layers.sort((a, b) => a.depth - b.depth);
}

export function midpoint(a: Point3, b: Point3): Point3 {
  return {
    x: Math.round((a.x + b.x) / 2),
    y: Math.round((a.y + b.y) / 2),
    z: Math.round((a.z + b.z) / 2),
  };
}

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
