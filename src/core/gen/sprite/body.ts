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
  /**
   * Pixels of THIS part drawn one shade darker: placed definition (a knee, a
   * pec line, a navel). Kept inside the part so the contact pass does not
   * treat them as a nearer object and halo them.
   */
  shade?: PixelBuffer;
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

/**
 * The naked hero, drawn the way a 16-bit action-game sprite is built rather
 * than as tubes on a box. Every mass below is a silhouette landmark an
 * artist places on purpose: trapezius sloping from neck to shoulder, deltoid
 * caps, a chest that tapers to a waist and flares to the pelvis, thighs that
 * touch at the crotch and separate below it, a calf bulge, boots with a heel,
 * fists, and a jaw under a hair mass. Muscle definition at this size is a
 * few placed dark pixels (pecs, navel, knees), never gradients.
 */
export function bodyLayers(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer[] {
  const layers: RasterLayer[] = [];
  const side = facing === "side";
  const cx = plan.centerX;
  const add = (name: string, role: Role, tone: number, depth: number, form: Form, mask: PixelBuffer): void => {
    layers.push({ name, role, tone, depth, form, mask });
  };
  const nearTone = 0.64;
  const farTone = 0.42;

  // ---- legs: thigh → knee → calf → ankle, then a boot ----
  for (const sideId of ["L", "R"] as const) {
    const hip = pose[`hip${sideId}`];
    const knee = pose[`knee${sideId}`];
    const ankle = pose[`foot${sideId}`];
    const z = ankle.z;
    const mask = maskOf(plan);
    fillTaperedCapsuleMask(mask, hip, knee, 2.4, 1.7);
    const calf = lerp(knee, ankle, 0.4);
    fillTaperedCapsuleMask(mask, knee, calf, 1.7, 2.0);
    fillTaperedCapsuleMask(mask, calf, ankle, 2.0, 1.2);
    add(`leg-${sideId}`, "skin", z < 0 ? farTone : 0.6, 20 + z, "cylinder", mask);

    const boot = maskOf(plan);
    const attitude = pose.feet[sideId];
    const grounded = !["lift", "sole"].includes(attitude);
    // A planted foot sits on the sole row; a forward foot lowered a row (the
    // 3/4-view "closer to camera" cheat) dips below it rather than shrinking.
    const top = grounded ? Math.max(plan.soleY - 2, ankle.y) : ankle.y;
    const bottom = top + 2;
    if (side) {
      // Heel two columns behind the ankle, toe three ahead: a boot, not a dot.
      fillRectMask(boot, ankle.x - 2, top, ankle.x + 3, bottom);
      if (attitude === "heel") { boot.set(ankle.x + 2, bottom, 0); boot.set(ankle.x + 3, bottom, 0); } // toe raised
      if (attitude === "toe") { boot.set(ankle.x - 2, bottom, 0); boot.set(ankle.x - 1, bottom, 0); } // heel raised
      if (attitude === "lift") { boot.set(ankle.x - 2, bottom, 0); boot.set(ankle.x + 3, top, 0); } // hangs toe-down
    } else {
      const outward = sideId === "L" ? -1 : 1;
      // Boot is wider than the ankle and sits a pixel further out than in.
      fillRectMask(boot, ankle.x - 2 + (outward < 0 ? -1 : 0), top, ankle.x + 2 + (outward > 0 ? 1 : 0), bottom);
    }
    add(`foot-${sideId}`, "skin", attitude === "sole" ? 0.3 : z < 0 ? 0.4 : 0.5, 21 + z, "flat", boot);
  }

  // ---- trunk: explicit row widths from shoulders to pelvis ----
  const shoulderC = midpoint(pose.shoulderL, pose.shoulderR);
  const hipC = midpoint(pose.hipL, pose.hipR);
  const trunk = maskOf(plan);
  const rowsN = hipC.y - shoulderC.y + 1;
  // Landmarks as fractions of trunk height: chest to 0.3, waist at 0.65, pelvis at 1.
  const frontWidths = (t: number): number => {
    if (t < 0.08) return plan.shoulderW - 6;          // under the trapezius; deltoids widen it
    if (t < 0.32) return plan.shoulderW - 2;          // chest / lats
    if (t < 0.65) return Math.round(plan.shoulderW - 2 - (t - 0.32) / 0.33 * (plan.shoulderW - 2 - (plan.hipW - 2)));
    return Math.round(plan.hipW - 2 + (t - 0.65) / 0.35 * 2);   // pelvis flare
  };
  const sideWidths = (t: number): number => (t < 0.32 ? 9 : t < 0.65 ? 8 : 9);
  for (let i = 0; i < rowsN; i++) {
    const t = rowsN === 1 ? 0 : i / (rowsN - 1);
    const y = shoulderC.y + i;
    const x = Math.round(shoulderC.x + (hipC.x - shoulderC.x) * t);
    const w = side ? sideWidths(t) : frontWidths(t);
    // Profile S-curve: chest carried forward, seat carried back.
    const shift = side ? (t < 0.32 ? 1 : t > 0.7 ? -1 : 0) : 0;
    const left = x + shift - Math.floor((w - 1) / 2);
    for (let k = 0; k < w; k++) trunk.set(left + k, y, 1);
  }
  add("torso", "skin", 0.62, 30, "cylinder", trunk);

  // ---- neck + trapezius ----
  const neck = maskOf(plan);
  fillRectMask(neck, pose.neck.x - 1, pose.neck.y, pose.neck.x + 1, shoulderC.y);
  if (!side) {
    // Traps slope from the neck out to the shoulder line one row above it.
    fillRectMask(neck, pose.neck.x - 3, shoulderC.y - 1, pose.neck.x + 3, shoulderC.y - 1);
  }
  add("neck", "skin", 0.6, 36, "cylinder", neck);

  // ---- arms: deltoid cap → upper arm → elbow → forearm → fist ----
  for (const sideId of ["L", "R"] as const) {
    const shoulder = pose[`shoulder${sideId}`];
    const elbow = pose[`elbow${sideId}`];
    const hand = pose[`hand${sideId}`];
    const z = hand.z;
    const mask = maskOf(plan);
    // Deltoid sits ON the shoulder row, never above it (that reads as armour).
    fillEllipseMask(mask, shoulder.x, shoulder.y + 1.3, 1.6, 1.3);
    // The bicep starts a pixel under the joint so its end cap cannot rise
    // above the shoulder line and square it off.
    fillTaperedCapsuleMask(mask, lerp(shoulder, elbow, 0.2), elbow, 1.45, 1.15);
    fillTaperedCapsuleMask(mask, elbow, lerp(elbow, hand, 0.45), 1.15, 1.3); // forearm bulge
    fillTaperedCapsuleMask(mask, lerp(elbow, hand, 0.45), hand, 1.3, 0.9);
    add(`arm-${sideId}`, "skin", z < 0 ? farTone : nearTone, z < 0 ? 16 : 46, "cylinder", mask);
    const fist = maskOf(plan);
    fillRectMask(fist, hand.x - 1, hand.y, hand.x + 1, hand.y + 2);
    add(`hand-${sideId}`, "skin", z < 0 ? 0.4 : 0.56, z < 0 ? 17 : 47, "flat", fist);
  }

  // ---- head: cranium, jaw, hair mass, eyes ----
  const head = maskOf(plan);
  const top = pose.head.y - Math.floor((plan.headH - 1) / 2);
  // Widest at the eye line, jaw narrowing to a square chin; profile carries the
  // face forward on the lower rows.
  const rows = side ? [5, 7, 8, 8, 8, 7, 6, 4] : [5, 7, 9, 9, 9, 8, 7, 5];
  rows.forEach((width, row) => {
    const hx = pose.head.x + (side && row >= 3 ? 1 : 0);
    fillRectMask(head, hx - Math.floor((width - 1) / 2), top + row, hx - Math.floor((width - 1) / 2) + width - 1, top + row);
  });
  add("head", "skin", 0.62, 60, "sphere", head);

  const hair = maskOf(plan);
  if (side) {
    // Swept back: covers the crown and the back two-thirds of the skull.
    for (let row = 0; row < 5; row++) {
      const w = rows[row];
      const hx = pose.head.x + (row >= 3 ? 1 : 0);
      const left = hx - Math.floor((w - 1) / 2) - (row >= 1 && row <= 3 ? 1 : 0);
      const right = row < 2 ? left + w : left + Math.ceil(w * 0.55);
      fillRectMask(hair, left, top + row, right, top + row);
    }
  } else {
    for (let row = 0; row < 4; row++) {
      const w = rows[row] + (row >= 1 && row <= 2 ? 2 : 0);
      const left = pose.head.x - Math.floor((w - 1) / 2);
      fillRectMask(hair, left, top + row, left + w - 1, top + row);
    }
    // Temples down to the eye line; the whole back of the head from behind.
    if (facing === "back") fillRectMask(hair, pose.head.x - 4, top + 4, pose.head.x + 4, top + 5);
    else { fillRectMask(hair, pose.head.x - 5, top + 3, pose.head.x - 4, top + 5); fillRectMask(hair, pose.head.x + 4, top + 3, pose.head.x + 5, top + 5); }
  }
  add("hair", "hair", 0.6, 64, "sphere", hair);

  if (facing !== "back") {
    const eyes = maskOf(plan);
    const y = top + 4;
    if (facing === "front") { eyes.set(pose.head.x - 2, y, 1); eyes.set(pose.head.x + 2, y, 1); }
    else eyes.set(pose.head.x + 3, y, 1);
    add("eyes", "ink", 0, 66, "flat", eyes);
  }

  // ---- placed definition: a few dark pixels on the part itself, never gradients ----
  const trunkShade = maskOf(plan);
  if (facing === "front") {
    const pecY = shoulderC.y + 4;
    fillRectMask(trunkShade, cx - 4, pecY, cx - 2, pecY);
    fillRectMask(trunkShade, cx + 2, pecY, cx + 4, pecY);
    trunkShade.set(cx, hipC.y - 3, 1);                      // navel
  } else if (facing === "back") {
    fillRectMask(trunkShade, cx, shoulderC.y + 3, cx, hipC.y - 3);   // spine
  }
  layers.find((l) => l.name === "torso")!.shade = trunkShade;
  for (const sideId of ["L", "R"] as const) {
    const knee = pose[`knee${sideId}`];
    const kneeShade = maskOf(plan);
    kneeShade.set(knee.x + (side ? 1 : sideId === "L" ? -1 : 1), knee.y, 1);
    layers.find((l) => l.name === `leg-${sideId}`)!.shade = kneeShade;
  }

  return layers.sort((a, b) => a.depth - b.depth);
}

function lerp(a: Point3, b: Point3, t: number): Point3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z };
}

export function midpoint(a: Point3, b: Point3): Point3 {
  return {
    x: Math.round((a.x + b.x) / 2),
    y: Math.round((a.y + b.y) / 2),
    z: Math.round((a.z + b.z) / 2),
  };
}

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
