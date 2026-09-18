import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";
import type { Facing } from "./facing";
import type { Form } from "./material";
import type { Face, HairStyle } from "./character";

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
  /** 0 slouch … 1 proud; applied as head/chest offsets by the rig. */
  posture?: number;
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

export const MIN_FIGURE_HEIGHT = 34;
export const MAX_FIGURE_HEIGHT = 44;

/**
 * Derive a proportionally sound vertical rig while preserving the 32×48 cell,
 * ground line, and horizontal build. Height is deliberately integer-valued:
 * fractional pixel stature would only make adjacent slider values alias.
 */
export function bodyPlanForHeight(value: number): BodyPlan {
  return bodyPlanFor({ height: value });
}

/**
 * The ratios a character can vary. All are multipliers on the reference
 * 40px figure so the pose tables, authored against that reference, re-target
 * by scaling (see `solvePose`).
 */
export interface BodyRatios {
  height: number;
  /** Legs' share of the height, ×0.85–1.15; the trunk absorbs the difference. */
  legLength?: number;
  /** Both arm segments, ×0.85–1.15. */
  armLength?: number;
  /** Shoulder span, ×0.85–1.15. */
  shoulderWidth?: number;
  /** Head height, ×0.9–1.3; width follows and stays odd so the eyes centre. */
  headSize?: number;
  /** 0 slouch (head forward and down, chest back) … 1 proud (chest out, head back). */
  posture?: number;
}

export function bodyPlanFor(ratios: BodyRatios): BodyPlan {
  const requested = Number.isFinite(ratios.height) ? Math.round(ratios.height) : BODY_PLAN.figureH;
  const figureH = Math.max(MIN_FIGURE_HEIGHT, Math.min(MAX_FIGURE_HEIGHT, requested));
  const headH = Math.max(6, Math.round(figureH / 5 * (ratios.headSize ?? 1)));
  const headW = 2 * Math.floor((headH + 1) / 2) + 1;
  const neckH = 2;
  // A bigger head is paid for by the trunk AND the legs (60/40), so a big
  // head never leaves a stubby trunk on full-length legs.
  const headExtra = headH - Math.round(figureH / 5);
  const legH = Math.round(figureH * 0.4 * (ratios.legLength ?? 1)) - Math.round(headExtra * 0.4);
  const trunkH = Math.max(10, figureH - headH - neckH - legH);
  const legSegments = figureH - headH - neckH - trunkH - 2;
  const thighH = Math.floor(legSegments / 2);
  const shinH = legSegments - thighH;
  const armTotal = Math.round(trunkH * (ratios.armLength ?? 1));
  const upperArmH = Math.floor(armTotal / 2);
  const forearmH = armTotal - upperArmH;
  const shoulderW = 2 * Math.round(BODY_PLAN.shoulderW * (ratios.shoulderWidth ?? 1) / 2);
  return {
    ...BODY_PLAN,
    figureH,
    top: BODY_PLAN.soleY - figureH + 1,
    headH,
    headW,
    neckH,
    trunkH,
    legH: thighH + shinH + 2,
    upperArmH,
    forearmH,
    thighH,
    shinH,
    shoulderW: Math.max(BODY_PLAN.headW + 2, Math.min(20, shoulderW)),
    posture: ratios.posture ?? 0.6,
  };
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
  /** Strength of the authored definition marks (0 hides them, 1 is full). */
  shadeStrength?: number;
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
export interface BodyLook {
  muscleSize?: number;
  muscleDefinition?: number;
  femaleBody?: boolean;
  chestSize?: number;
  gutSize?: number;
  buttSize?: number;
  hairStyle?: HairStyle;
  face?: Face;
}

export function bodyLayers(
  plan: BodyPlan,
  facing: Facing,
  pose: BodyPose,
  look: BodyLook = {},
): RasterLayer[] {
  const layers: RasterLayer[] = [];
  const side = facing === "side";
  const cx = plan.centerX;
  const muscle = clamp01(look.muscleSize ?? 0.6);
  const definition = clamp01(look.muscleDefinition ?? 0.6);
  const femaleBody = look.femaleBody ?? false;
  const chestSize = clamp01(look.chestSize ?? 0.55);
  const gutSize = clamp01(look.gutSize ?? 0.3);
  const buttSize = clamp01(look.buttSize ?? 0.45);
  const hairStyle: HairStyle = look.hairStyle ?? "short";
  const face: Face = look.face ?? { eyes: "dot", brow: "none", mouth: "none", jaw: "square" };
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
    const thighRadius = 1.85 + 0.9 * muscle;
    const kneeRadius = 1.4 + 0.5 * muscle;
    const calfRadius = 1.55 + 0.75 * muscle;
    const ankleRadius = 1.05 + 0.25 * muscle;
    fillTaperedCapsuleMask(mask, hip, knee, thighRadius, kneeRadius);
    const calf = lerp(knee, ankle, 0.4);
    fillTaperedCapsuleMask(mask, knee, calf, kneeRadius, calfRadius);
    fillTaperedCapsuleMask(mask, calf, ankle, calfRadius, ankleRadius);
    add(`leg-${sideId}`, "skin", z < 0 ? farTone : 0.6, 20 + z, "cylinder", mask);

    const boot = maskOf(plan);
    const attitude = pose.feet[sideId];
    const grounded = !["lift", "sole"].includes(attitude);
    // A planted foot sits on the sole row; a forward foot lowered a row (the
    // 3/4-view "closer to camera" cheat) dips below it rather than shrinking.
    const top = grounded ? Math.max(plan.soleY - 2, ankle.y) : ankle.y;
    const bottom = top + 2;
    if (side) {
      // Profile feet taper from the ankle through the instep to a distinct
      // heel/toe sole. Each attitude authors its contact edge instead of
      // carving two pixels out of the same rectangular clog.
      fillRectMask(boot, ankle.x - 1, top, ankle.x + 1, top);
      if (attitude === "heel") {
        fillRectMask(boot, ankle.x - 2, top + 1, ankle.x + 2, top + 1);
        fillRectMask(boot, ankle.x - 2, bottom, ankle.x - 1, bottom);
      } else if (attitude === "toe") {
        fillRectMask(boot, ankle.x - 1, top + 1, ankle.x + 3, top + 1);
        fillRectMask(boot, ankle.x + 1, bottom, ankle.x + 3, bottom);
      } else if (attitude === "lift" || attitude === "sole") {
        fillRectMask(boot, ankle.x - 1, top + 1, ankle.x + 2, top + 1);
        fillRectMask(boot, ankle.x, bottom, ankle.x + 2, bottom);
      } else {
        fillRectMask(boot, ankle.x - 2, top + 1, ankle.x + 2, top + 1);
        fillRectMask(boot, ankle.x - 2, bottom, ankle.x + 3, bottom);
      }
    } else {
      const outward = sideId === "L" ? -1 : 1;
      // Front/back: a narrow ankle opens toward the outside edge, then settles
      // into a five-pixel sole. Airborne feet keep the bottom row shorter so a
      // visible sole still reads as a foot rather than another block.
      fillRectMask(boot, ankle.x - 1, top, ankle.x + 1, top);
      fillRectMask(boot, ankle.x - 1 + Math.min(0, outward), top + 1,
        ankle.x + 1 + Math.max(0, outward), top + 1);
      if (grounded) fillRectMask(boot, ankle.x - 2, bottom, ankle.x + 2, bottom);
      else fillRectMask(boot, ankle.x - 1 + Math.min(0, outward), bottom,
        ankle.x + 1 + Math.max(0, outward), bottom);
    }
    add(`foot-${sideId}`, "skin", attitude === "sole" ? 0.3 : z < 0 ? 0.4 : 0.5, 21 + z, "flat", boot);
  }

  // ---- trunk: explicit row widths from shoulders to pelvis ----
  const shoulderC = midpoint(pose.shoulderL, pose.shoulderR);
  const hipC = midpoint(pose.hipL, pose.hipR);
  const trunk = maskOf(plan);
  const rowsN = hipC.y - shoulderC.y + 1;
  // The bust apex sits low in the chest mass. In profile the preceding and
  // following rows form the breast curve; centering the widest row made it
  // read as a pointed shelf instead of weight carried below the upper chest.
  const bustRow = Math.round((rowsN - 1) * 0.30);
  // Landmarks as fractions of trunk height: chest to 0.3, waist at 0.65, pelvis at 1.
  const upperTrunkW = 9 + Math.round(2 * muscle);
  // Chest: 11–15 wide; gut: waist from four under the chest (hollow) to a
  // pixel past it; butt: pelvis 9–12 plus the female frame's extra pixel.
  const baseChestW = 11 + Math.round(2 * muscle + 2 * chestSize);
  const maleChestW = baseChestW - 1;
  const waistW = Math.max(6, Math.round(maleChestW - 4 + 5 * gutSize));
  const pelvisW = 9 + Math.round(muscle + 2 * buttSize) + (femaleBody ? 1 : 0);
  const frontWidths = (t: number, row: number): number => {
    if (t < 0.08) return upperTrunkW;                  // under the trapezius; deltoids widen it
    if (!femaleBody && t < 0.32) return maleChestW;    // flatter, straighter ribcage
    if (femaleBody && (row === bustRow || row === bustRow + 1)) return baseChestW;
    if (femaleBody && t < 0.14) return baseChestW - 1; // upper chest stays restrained
    const underBustW = femaleBody ? baseChestW - 1 : maleChestW;
    if (femaleBody && t < 0.39) return underBustW;     // taper before the waist
    const taperStart = femaleBody ? 0.39 : 0.32;
    if (t < 0.65) return Math.round(underBustW - (t - taperStart) / (0.65 - taperStart) * (underBustW - waistW));
    return Math.round(waistW + (t - 0.65) / 0.35 * (pelvisW - waistW));
  };
  // Profile trunk as an artist draws it: a back line and a front line off the
  // spine. Back: straight from the shoulders to the small of the back, then
  // the seat swells behind (two pixels on a female frame, one on a male) and
  // tucks back in at the hip. Front: chest carried forward, the bust a pixel
  // further over its rows, then the belly — forward for a gut, hollowed for
  // a deep V — and the pelvis plumb again.
  const seatDepth = Math.round(buttSize * 2 + (femaleBody ? 0.6 : 0));    // 0–3
  const seatBack = (t: number): number => {
    if (seatDepth === 0 || t < 0.62) return 0;
    if (t < 0.72) return Math.min(1, seatDepth);
    if (t < 0.92) return seatDepth;
    return Math.max(1, seatDepth - 1);
  };
  const chestOut = Math.round(chestSize * 2);                                // 0–2
  const bellyOut = gutSize < 0.25 ? -1 : gutSize < 0.6 ? 0 : gutSize < 0.85 ? 1 : 2;
  const frontLine = (t: number): number => {
    let f = 0;
    if (t >= 0.08 && t < 0.42) f += chestOut;                   // chest
    if (femaleBody && t >= 0.24 && t < 0.42 && chestSize >= 0.35) f += 1; // bust
    if (t >= 0.45 && t < 0.7) f += bellyOut;                    // hollow … gut
    if (t >= 0.7 && t < 0.85) f += Math.max(0, bellyOut - 1);   // gut eases into the pelvis
    // The pelvis tucks into the thigh: a belly never shelves out over the leg.
    if (t >= 0.85) f -= 1;
    return f;
  };
  const sideBackHalf = 3 + Math.round(muscle);
  const sideFrontHalf = 3 + Math.round(muscle);
  for (let i = 0; i < rowsN; i++) {
    const t = rowsN === 1 ? 0 : i / (rowsN - 1);
    const y = shoulderC.y + i;
    const x = Math.round(shoulderC.x + (hipC.x - shoulderC.x) * t);
    let left: number;
    let right: number;
    if (side) {
      const trapNarrow = t < 0.08 ? 1 : 0;
      left = x - sideBackHalf + trapNarrow - seatBack(t);
      right = x + sideFrontHalf - trapNarrow + frontLine(t);
    } else {
      const w = frontWidths(t, i);
      left = x - Math.floor((w - 1) / 2);
      right = left + w - 1;
    }
    for (let px = left; px <= right; px++) trunk.set(px, y, 1);
  }
  if (!side) {
    // The clavicle row belongs to the torso, not either arm. Bridging the two
    // shoulder joints here gives every pose and every muscle size a real
    // overlap with both deltoid caps instead of relying on diagonal contact.
    fillRectMask(trunk, pose.shoulderL.x, shoulderC.y, pose.shoulderR.x, shoulderC.y);
  }
  add("torso", "skin", 0.62, 30, "cylinder", trunk);

  // ---- head geometry (needed by the neck below) ----
  const head = maskOf(plan);
  const top = pose.head.y - Math.floor((plan.headH - 1) / 2);
  // Widest at the eye line; the jaw either stays square to a broad chin or
  // narrows two pixels earlier. Profile carries the face forward low down.
  const baseRows = side
    ? face.jaw === "narrow" ? [5, 7, 8, 9, 9, 7, 5, 3] : [5, 7, 8, 9, 9, 8, 6, 4]
    : face.jaw === "narrow" ? [5, 7, 9, 9, 9, 7, 5, 3] : [5, 7, 9, 9, 9, 8, 7, 5];
  // Profile: a rounded back and a FLAT face-front. Rows 1–4 sit a pixel
  // behind the centre (the cranium), the face rows keep the same front edge,
  // and the chin tucks under — never a beak jutting forward.
  const baseShift = [0, -1, -1, -1, -1, 0, 0, 0];
  const rowIndex = (row: number): number => Math.round(row * (baseRows.length - 1) / Math.max(1, plan.headH - 1));
  const rows = Array.from({ length: plan.headH }, (_, row) => baseRows[rowIndex(row)]);
  const rowLeft = (row: number): number => {
    const hx = pose.head.x + (side ? baseShift[rowIndex(row)] : 0);
    return hx - Math.floor((rows[row] - 1) / 2);
  };

  // ---- neck + trapezius: derived from what it joins ----
  //
  // The neck is not a shape of its own. Its top is the chin's span one row
  // inside the jaw (so the head overlaps it) and its bottom is the trunk's
  // top row minus the deltoids; every row between is a straight interpolation
  // of those two spans. It therefore cannot poke out behind the nape or in
  // front of the throat — it is pinned to the head above and the body below.
  const neck = maskOf(plan);
  const chinRow = plan.headH - 1;
  const chinLeft = rowLeft(chinRow);
  const chinRight = chinLeft + rows[chinRow] - 1;
  // Neck ≈ ½–⅔ of the head width (Slynyrd 17): one pixel inside the chin
  // each side, never narrower than three.
  const minNeckW = Math.max(3, Math.round(plan.headW * (side ? 0.45 : 0.55) + 0.8 * muscle));
  const spanOf = (left: number, right: number, minW: number, inset: number): [number, number] => {
    // Inset from the host span, but never narrower than the anatomical minimum
    // (centred on the host); a bruiser's neck may run a pixel past the chin.
    const hostW = right - left + 1;
    const w = Math.min(hostW + 2 * Math.round(muscle), Math.max(hostW - 2 * inset, minW));
    const centre = (left + right) / 2;
    const l = Math.round(centre - (w - 1) / 2);
    return [l, l + w - 1];
  };
  // The neck rises from under the MIDDLE of the skull (the chin overhangs its
  // front), so in profile it is a column, not a stalk off the chin.
  const skullMid = Math.round(plan.headH * 0.45);
  const midCentre = rowLeft(skullMid) + (rows[skullMid] - 1) / 2;
  const chinCentre = (chinLeft + chinRight) / 2;
  const neckCentre = side ? Math.round((midCentre + chinCentre) / 2) : chinCentre;
  // Top width: the anatomical minimum, allowed one pixel past the chin each side.
  const neckTopW = Math.min(rows[chinRow] + 2, Math.max(3, minNeckW));
  const neckTopLeft = Math.round(neckCentre - (neckTopW - 1) / 2);
  const neckTopRight = neckTopLeft + neckTopW - 1;
  const trunkTopXs = Array.from({ length: plan.cellW }, (_, x) => x).filter((x) => trunk.get(x, shoulderC.y));
  const [neckBottomLeft, neckBottomRight] = spanOf(Math.min(...trunkTopXs), Math.max(...trunkTopXs), minNeckW, 1);
  const neckTop = top + chinRow;               // overlaps the chin row
  const neckBottom = shoulderC.y;              // overlaps the trunk's top row
  const span = Math.max(1, neckBottom - neckTop);
  for (let y = neckTop; y <= neckBottom; y++) {
    const t = (y - neckTop) / span;
    const left = Math.round(neckTopLeft + (neckBottomLeft - neckTopLeft) * t);
    const right = Math.round(neckTopRight + (neckBottomRight - neckTopRight) * t);
    fillRectMask(neck, left, y, right, y);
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
    // Its slightly wider, lower cap overlaps both chest and upper arm so there
    // is no detached-looking shoulder seam.
    const deltoidRadiusX = 1.25 + 0.75 * muscle;
    const deltoidRadiusY = 1.15 + 0.5 * muscle;
    const upperArmRadius = 1.15 + 0.5 * muscle;
    const bicepRadius = 1.25 + 0.7 * muscle;
    const elbowRadius = 0.9 + 0.25 * muscle;
    const forearmRadius = 1.1 + 0.5 * muscle;
    const wristRadius = 0.75 + 0.18 * muscle;
    fillEllipseMask(mask, shoulder.x, shoulder.y + 1.4, deltoidRadiusX, deltoidRadiusY);
    // Deltoid → bicep → elbow → forearm: changing radii make the silhouette
    // carry muscle landmarks even when definition shading is set to zero.
    fillTaperedCapsuleMask(mask, lerp(shoulder, elbow, 0.12), lerp(shoulder, elbow, 0.58), upperArmRadius, bicepRadius);
    fillTaperedCapsuleMask(mask, lerp(shoulder, elbow, 0.58), elbow, bicepRadius, elbowRadius);
    fillTaperedCapsuleMask(mask, elbow, lerp(elbow, hand, 0.48), elbowRadius, forearmRadius);
    fillTaperedCapsuleMask(mask, lerp(elbow, hand, 0.48), hand, forearmRadius, wristRadius);
    add(`arm-${sideId}`, "skin", z < 0 ? farTone : nearTone, z < 0 ? 16 : 46, "cylinder", mask);
    const armShade = maskOf(plan);
    // A short inner-elbow crease and a single bicep turn are enough at 32px;
    // longer bands make the arm look striped instead of defined.
    const inward = side ? -1 : sideId === "L" ? 1 : -1;
    armShade.set(elbow.x + inward, elbow.y, 1);
    const bicep = lerp(shoulder, elbow, 0.58);
    armShade.set(Math.round(bicep.x - inward), Math.round(bicep.y), 1);
    const armLayer = layers.find((layer) => layer.name === `arm-${sideId}`)!;
    armLayer.shade = armShade;
    armLayer.shadeStrength = definition;
    const fist = maskOf(plan);
    fillRectMask(fist, hand.x - 1, hand.y, hand.x + 1, hand.y + 2);
    add(`hand-${sideId}`, "skin", z < 0 ? 0.4 : 0.56, z < 0 ? 17 : 47, "flat", fist);
  }

  rows.forEach((width, row) => fillRectMask(head, rowLeft(row), top + row, rowLeft(row) + width - 1, top + row));
  add("head", "skin", 0.62, 60, "sphere", head);

  // Hair is a silhouette decision, drawn per style and per facing: what the
  // crown does, whether it drops past the jaw, and what hangs off the back.
  const hair = maskOf(plan);
  const hx = pose.head.x;
  const eyeRow = top + Math.round(plan.headH * 0.5);
  const cap = (extra: number, rowsDown: number): void => {
    for (let row = 0; row < rowsDown; row++) {
      const w = rows[row] + (row >= 1 && row < rowsDown ? extra : 0);
      const left = rowLeft(row) - (Math.floor((w - 1) / 2) - Math.floor((rows[row] - 1) / 2));
      fillRectMask(hair, left, top + row, left + w - 1, top + row);
    }
  };
  const temples = (down: number): void => {
    if (side) fillRectMask(hair, rowLeft(3) - 1, top + 3, rowLeft(3) + 1, top + down);
    else if (facing === "back") fillRectMask(hair, hx - 4, top + 3, hx + 4, top + down);
    else { fillRectMask(hair, hx - 5, top + 3, hx - 4, top + down); fillRectMask(hair, hx + 4, top + 3, hx + 5, top + down); }
  };
  switch (hairStyle) {
    case "bald":
      break;
    case "short":
      cap(0, 3);
      if (facing === "back") fillRectMask(hair, hx - 4, top + 3, hx + 4, top + 4);
      break;
    case "swept":
      cap(2, 4);
      temples(4);
      if (side) fillRectMask(hair, rowLeft(2) - 2, top + 1, rowLeft(2), top + 5);   // volume swept behind
      break;
    case "spiky":
      cap(2, 3);
      {
        // Spikes root on the cap's own top row (every other column of it) so
        // none can float; the tallest stands on the middle spike.
        const capLeft = (side ? hx : hx) - Math.floor((rows[0] - 1) / 2);
        const cols: number[] = [];
        for (let x = capLeft; x <= capLeft + rows[0] - 1; x += 2) { hair.set(x, top - 1, 1); cols.push(x); }
        hair.set(cols[Math.floor(cols.length / 2)], top - 2, 1);
      }
      break;
    case "long":
      cap(2, 4);
      temples(eyeRow - top + 2);
      // Falls to the shoulders: down the sides in front, the whole back from behind.
      if (facing === "back") fillRectMask(hair, hx - 4, top + 3, hx + 4, top + plan.headH + 3);
      else if (side) fillRectMask(hair, rowLeft(3) - 2, top + 3, rowLeft(3) + 1, top + plan.headH + 3);
      else { fillRectMask(hair, hx - 5, top + 3, hx - 4, top + plan.headH + 2); fillRectMask(hair, hx + 4, top + 3, hx + 5, top + plan.headH + 2); }
      break;
    case "ponytail":
      cap(0, 3);
      if (facing === "back") { fillRectMask(hair, hx - 4, top + 3, hx + 4, top + 4); fillRectMask(hair, hx - 1, top + 5, hx + 1, top + plan.headH + 4); }
      else if (side) fillRectMask(hair, rowLeft(2) - 2, top + 2, rowLeft(2) - 1, top + plan.headH + 3);
      break;
    case "mohawk":
      // A three-wide crest standing two pixels proud of the crown; from the
      // side it runs front to back.
      if (side) fillRectMask(hair, rowLeft(0) - 1, top - 2, rowLeft(0) + rows[0], top + 1);
      else fillRectMask(hair, hx - 1, top - 2, hx + 1, top + 1);
      break;
  }
  add("hair", "hair", 0.6, 64, "sphere", hair);

  if (facing !== "back") {
    const ink = maskOf(plan);
    const y = eyeRow;
    // Eye line at half the head height, the same on every head — identity
    // comes from hair and colour, not from moving the eyes (Maglione's 8×8
    // sets keep every eye in the same place). Marks are ink; the "lit" eye's
    // top row is skin-light, painted by the highlight layer below.
    const lit = maskOf(plan);
    const eye = (x: number): void => {
      switch (face.eyes) {
        case "dot": ink.set(x, y, 1); break;
        case "stacked": ink.set(x, y - 1, 1); ink.set(x, y, 1); break;
        case "lit": ink.set(x, y, 1); ink.set(x + 1, y, 1); lit.set(x, y - 1, 1); lit.set(x + 1, y - 1, 1); break;
        case "line": ink.set(x, y, 1); ink.set(x + 1, y, 1); break;
      }
    };
    // Brow: dark pixels directly on top of the eye (Maglione: "black one top
    // pixel" of the 2×2 eye) — adjacent, never floating a row above.
    const browY = face.eyes === "stacked" || face.eyes === "lit" ? y - 2 : y - 1;
    if (facing === "front") {
      eye(hx - 3); eye(hx + 2);
      if (face.brow === "flat") { ink.set(hx - 3, browY, 1); ink.set(hx - 2, browY, 1); ink.set(hx + 2, browY, 1); ink.set(hx + 3, browY, 1); }
      // Mouth: a straight two-pixel line two rows under the eye line, never a curve.
      if (face.mouth === "line") fillRectMask(ink, hx - 1, y + 2, hx, y + 2);
    } else {
      eye(hx + 2);
      if (face.brow === "flat") { ink.set(hx + 2, browY, 1); ink.set(hx + 3, browY, 1); }
      if (face.mouth === "line") ink.set(hx + 3, y + 2, 1);
    }
    if ([...lit.data].some(Boolean)) add("face-light", "skin", 0.95, 65, "flat", lit);
    add("face", "ink", 0, 66, "flat", ink);
  }

  // ---- placed definition: a few dark pixels on the part itself, never gradients ----
  const trunkShade = maskOf(plan);
  if (facing === "front") {
    const pecY = femaleBody ? shoulderC.y + bustRow : shoulderC.y + 4;
    if (femaleBody) {
      // Two stepped undersides suggest a curve without turning definition into
      // a heavy horizontal stripe across the chest.
      trunkShade.set(cx - 3, pecY, 1);
      trunkShade.set(cx - 2, pecY + 1, 1);
      trunkShade.set(cx + 3, pecY, 1);
      trunkShade.set(cx + 2, pecY + 1, 1);
    } else {
      fillRectMask(trunkShade, cx - 4, pecY, cx - 2, pecY);
      fillRectMask(trunkShade, cx + 2, pecY, cx + 4, pecY);
    }
    trunkShade.set(cx, hipC.y - 3, 1);                      // navel
  } else if (facing === "back") {
    fillRectMask(trunkShade, cx, shoulderC.y + 3, cx, hipC.y - 3);   // spine
  }
  layers.find((l) => l.name === "torso")!.shade = trunkShade;
  layers.find((l) => l.name === "torso")!.shadeStrength = definition;
  for (const sideId of ["L", "R"] as const) {
    const knee = pose[`knee${sideId}`];
    const kneeShade = maskOf(plan);
    kneeShade.set(knee.x + (side ? 1 : sideId === "L" ? -1 : 1), knee.y, 1);
    const legLayer = layers.find((l) => l.name === `leg-${sideId}`)!;
    legLayer.shade = kneeShade;
    legLayer.shadeStrength = definition;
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
