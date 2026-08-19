// Procedural garments and equipment fitted to the named-joint body rig.
//
// A garment is a coverage recipe over the body, not a replacement sprite.
// Sleeves are drawn along shoulder → elbow → hand; trousers and boots follow
// hip → knee → foot; hems derive from the pelvis and knees. This is the part
// of the architecture that static torso stamps could never express.

import { Rng } from "../../rng";
import type { Role } from "../../style/profile";
import { str, type GenParams, type ParamSpec } from "../types";
import {
  fillEllipseMask,
  fillLineMask,
  fillRectMask,
  fillTaperedCapsuleMask,
  fillTaperedMassMask,
  headRasterCenterY,
  maskOf,
  midpoint,
  projectedWidths,
  subtractMask,
  type BodyPlan,
  type BodyPose,
  type Point3,
  type RasterLayer,
} from "./body";
import type { RigAnimationId, RigFrame } from "./rig";
import type { Facing } from "./skeleton";
import { HELD_ITEMS, weaponLayers, type HeldItem } from "./weapon";

export const GARMENTS = ["tunic", "robe", "jerkin", "plate"] as const;
export const OUTERWEAR = ["none", "cloak"] as const;
export const HAIR_STYLES = ["none", "short", "long", "spiky"] as const;
export const HEADWEAR = ["none", "hood", "helmet"] as const;
export const HANDWEAR = ["none", "gloves"] as const;
export const FOOTWEAR = ["none", "boots"] as const;

export type Garment = (typeof GARMENTS)[number];
export type Outerwear = (typeof OUTERWEAR)[number];
export type HairStyle = (typeof HAIR_STYLES)[number];
export type Headwear = (typeof HEADWEAR)[number];
export type Handwear = (typeof HANDWEAR)[number];
export type Footwear = (typeof FOOTWEAR)[number];
export { HELD_ITEMS };
export type { HeldItem };

export interface WardrobeLoadout {
  garment: Garment;
  outerwear: Outerwear;
  hair: HairStyle;
  headwear: Headwear;
  handwear: Handwear;
  footwear: Footwear;
  item: HeldItem;
}

const pretty = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

const slot = (
  key: string,
  label: string,
  values: readonly string[],
  optional: boolean,
  randomLabel = "Random",
): ParamSpec => ({
  key: `slot:${key}`,
  label,
  type: "enum",
  options: [
    { value: "random", label: randomLabel },
    ...(optional ? [{ value: "none", label: "None" }] : []),
    ...values.filter((v) => v !== "none").map((value) => ({ value, label: pretty(value) })),
  ],
  default: "random",
});

export const WARDROBE_SCHEMA: ParamSpec[] = [
  slot("torso", "Garment", GARMENTS, false),
  slot("outerwear", "Outerwear", OUTERWEAR, true),
  slot("hair", "Hair", HAIR_STYLES, true),
  slot("headwear", "Headwear", HEADWEAR, true),
  slot("hands", "Hands", HANDWEAR, true),
  slot("feet", "Feet", FOOTWEAR, true),
  slot("item", "Item", HELD_ITEMS, true, "Auto (attack-aware)"),
];

/** Independent sub-seeds keep changing boots from rerolling the whole outfit. */
export function pickWardrobe(seed: string, params: GenParams = {}): WardrobeLoadout {
  const choose = <T extends string>(key: string, values: readonly T[], fallback: T): T => {
    const requested = str(params[`slot:${key}`], "random");
    if (requested !== "random" && values.includes(requested as T)) return requested as T;
    return values.length ? new Rng(`${seed}/wardrobe:${key}`).pick(values) : fallback;
  };

  let hair = choose("hair", HAIR_STYLES, "none");
  let headwear = choose("headwear", HEADWEAR, "none");
  const hairLocked = str(params["slot:hair"], "random") !== "random";
  if (headwear !== "none" && hair !== "none") {
    // A user-locked visible hairstyle wins even when headwear was also locked,
    // matching the legacy cover rule. Otherwise the headwear covers hair.
    if (hairLocked) headwear = "none";
    else hair = "none";
  }

  return {
    garment: choose("torso", GARMENTS, "tunic"),
    outerwear: choose("outerwear", OUTERWEAR, "none"),
    hair,
    headwear,
    handwear: choose("hands", HANDWEAR, "none"),
    footwear: choose("feet", FOOTWEAR, "none"),
    item: choose("item", HELD_ITEMS, "none"),
  };
}

/** Default equipment follows the selected action; an explicit user choice wins. */
export function equipForAnimation(
  loadout: WardrobeLoadout,
  animation: RigAnimationId,
  params: GenParams,
): WardrobeLoadout {
  if (str(params["slot:item"], "random") !== "random") return loadout;
  const item: HeldItem =
    animation === "shoot" ? "bow" : animation === "thrust" ? "spear" : animation === "slash" ? "sword" : loadout.item;
  return item === loadout.item ? loadout : { ...loadout, item };
}

export function wardrobeLayers(
  plan: BodyPlan,
  facing: Facing,
  frame: RigFrame,
  loadout: WardrobeLoadout,
): RasterLayer[] {
  const { pose } = frame;
  const layers: RasterLayer[] = [];
  if (loadout.outerwear === "cloak") layers.push(cloakLayer(plan, facing, pose));
  layers.push(...trouserLayers(plan, facing, pose));
  layers.push(...garmentLayers(plan, facing, pose, loadout.garment));
  if (loadout.handwear === "gloves") layers.push(...gloveLayers(plan, pose));
  if (loadout.footwear === "boots") layers.push(...bootLayers(plan, facing, pose));
  layers.push(...faceLayers(plan, facing, pose));
  if (loadout.hair !== "none") layers.push(hairLayer(plan, facing, pose, loadout.hair));
  if (loadout.headwear !== "none") layers.push(headwearLayer(plan, facing, pose, loadout.headwear));
  layers.push(...weaponLayers(plan, facing, frame, loadout.item));
  return layers.sort((a, b) => a.depth - b.depth);
}

function trouserLayers(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer[] {
  const legs = (["L", "R"] as const).map((side) => {
    const hip = pose[`hip${side}`];
    const knee = pose[`knee${side}`];
    const foot = pose[`foot${side}`];
    const ankle = lerpPoint(knee, foot, 0.7);
    const mask = maskOf(plan);
    const radius = (plan.legThick - 1) / 2;
    fillTaperedCapsuleMask(mask, hip, knee, radius, radius);
    fillTaperedCapsuleMask(mask, knee, ankle, radius, Math.max(1, radius - 0.35));
    return layer(`trousers-${side}`, "outfitB", 0.5, 22 + Math.round(hip.z), "cylinder", mask);
  });
  const hips = midpoint(pose.hipL, pose.hipR);
  const widths = projectedWidths(plan, facing);
  const seat = maskOf(plan);
  fillTaperedMassMask(
    seat,
    hips,
    { ...hips, y: hips.y + 2 },
    widths.hip,
    Math.max(plan.legThick * 2, widths.hip - 1),
  );
  return [layer("trouser-seat", "outfitB", 0.48, 23, "cylinder", seat), ...legs];
}

function garmentLayers(
  plan: BodyPlan,
  facing: Facing,
  pose: BodyPose,
  garment: Garment,
): RasterLayer[] {
  const layers: RasterLayer[] = [];
  const shoulders = midpoint(pose.shoulderL, pose.shoulderR);
  const hips = midpoint(pose.hipL, pose.hipR);
  const widths = projectedWidths(plan, facing);
  const torso = maskOf(plan);
  const shoulderExtra = garment === "plate" ? 2 : garment === "robe" ? 1 : 0;
  const hipExtra = garment === "tunic" || garment === "robe" ? 2 : 0;
  const hem = { ...hips, y: hips.y + (garment === "tunic" ? 2 : 0) };
  fillTaperedMassMask(torso, shoulders, hem, widths.shoulder + shoulderExtra, widths.hip + hipExtra);
  layers.push(layer(`garment-${garment}`, garment === "plate" ? "metal" : "outfitA", 0.52, 32, "cylinder", torso));

  const sleeveFraction = garment === "robe" ? 0.82 : garment === "tunic" ? 0.48 : garment === "plate" ? 0.24 : 0;
  if (sleeveFraction > 0) {
    for (const side of ["L", "R"] as const) {
      const shoulder = pose[`shoulder${side}`];
      const elbow = pose[`elbow${side}`];
      const hand = pose[`hand${side}`];
      const end = sleeveFraction <= 0.5 ? lerpPoint(shoulder, elbow, sleeveFraction * 2) : lerpPoint(elbow, hand, (sleeveFraction - 0.5) * 2);
      const mask = maskOf(plan);
      fillTaperedCapsuleMask(mask, shoulder, end, plan.armThick / 2 + 0.5, plan.armThick / 2 + 0.25);
      const role: Role = garment === "plate" ? "metal" : "outfitA";
      layers.push(layer(`sleeve-${side}`, role, 0.52, armDepth(shoulder.z) + 1, "cylinder", mask));
    }
  }

  if (garment === "robe") {
    const skirt = maskOf(plan);
    const knees = midpoint(pose.kneeL, pose.kneeR);
    const robeHem = { ...knees, y: knees.y + Math.max(1, Math.round(plan.shinH * 0.3)) };
    const strideFlare = Math.min(2, Math.abs(pose.footL.x - pose.footR.x));
    fillTaperedMassMask(skirt, hips, robeHem, widths.hip + 1, widths.hip + 5 + strideFlare);
    layers.push(layer("robe-skirt", "outfitA", 0.48, 31, "cylinder", skirt));
  }

  const belt = maskOf(plan);
  const beltY = hips.y - (garment === "robe" ? 1 : 0);
  fillRectMask(belt, hips.x - Math.floor(widths.hip / 2), beltY, hips.x + Math.floor(widths.hip / 2), beltY);
  layers.push(layer("belt", garment === "plate" ? "outfitB" : "earth", 0.38, 35, "flat", belt));

  if (garment === "jerkin" || garment === "plate") {
    const seam = maskOf(plan);
    fillLineMask(seam, { ...pose.chest, y: shoulders.y + 1 }, { ...pose.pelvis, y: hips.y - 1 });
    layers.push(layer("torso-seam", garment === "plate" ? "outfitB" : "earth", 0.72, 36, "flat", seam));
  }

  if (garment === "plate") {
    for (const side of ["L", "R"] as const) {
      const shoulder = pose[`shoulder${side}`];
      const pauldron = maskOf(plan);
      fillEllipseMask(pauldron, shoulder.x, shoulder.y, plan.armThick / 2 + 1, 1.25);
      layers.push(layer(`pauldron-${side}`, "metal", 0.58, armDepth(shoulder.z) + 3, "sphere", pauldron));
    }
  }

  // In a back view a cloak must cover the garment, not sit behind it.
  if (facing === "back") for (const item of layers) item.depth = Math.min(item.depth, 39);
  return layers;
}

function cloakLayer(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer {
  const shoulders = midpoint(pose.shoulderL, pose.shoulderR);
  const ankles = midpoint(pose.footL, pose.footR);
  const footDelta = facing === "side" ? pose.footL.x - pose.footR.x : pose.footL.y - pose.footR.y;
  const swing = Math.max(-2, Math.min(2, Math.sign(footDelta) * Math.ceil(Math.abs(footDelta) / 2)));
  const hem = { ...ankles, x: ankles.x + swing, y: ankles.y - 1 };
  const mask = maskOf(plan);
  const widths = projectedWidths(plan, facing);
  const hemWidth =
    facing === "back"
      ? widths.shoulder + 4
      : facing === "side"
        ? widths.shoulder + 2
        : facing === "overhead"
          ? widths.hip + 2
          : widths.shoulder + 2;
  fillTaperedMassMask(mask, shoulders, hem, widths.shoulder + 1, hemWidth);
  if (facing === "front") {
    // From the front, the body hides the centre of the cape. Leaving that
    // panel visible between the legs makes it read as a skirt or giant pants.
    const hidden = maskOf(plan);
    fillTaperedMassMask(
      hidden,
      shoulders,
      hem,
      Math.max(1, widths.shoulder - 4),
      Math.max(1, widths.hip),
    );
    subtractMask(mask, hidden);
  }
  const depth = facing === "back" ? 40 : 8;
  return layer("cloak", "outfitB", 0.44, depth, "cylinder", mask);
}

function gloveLayers(plan: BodyPlan, pose: BodyPose): RasterLayer[] {
  return (["L", "R"] as const).map((side) => {
    const elbow = pose[`elbow${side}`];
    const hand = pose[`hand${side}`];
    const cuff = lerpPoint(elbow, hand, 0.62);
    const mask = maskOf(plan);
    const radius = plan.armThick / 2;
    fillTaperedCapsuleMask(mask, cuff, hand, radius + 0.2, radius);
    return layer(`glove-${side}`, "earth", 0.5, armDepth(hand.z) + 2, "cylinder", mask);
  });
}

function bootLayers(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer[] {
  return (["L", "R"] as const).map((side) => {
    const knee = pose[`knee${side}`];
    const foot = pose[`foot${side}`];
    const top = lerpPoint(knee, foot, 0.52);
    const toe = { ...foot, x: foot.x + (facing === "side" ? 1 : side === "L" ? -1 : 1) };
    const mask = maskOf(plan);
    const radius = (plan.legThick - 1) / 2;
    fillTaperedCapsuleMask(mask, top, foot, radius + 0.25, radius);
    fillTaperedCapsuleMask(mask, foot, toe, radius, radius);
    return layer(`boot-${side}`, "earth", 0.43, 25 + Math.round(foot.z), "cylinder", mask);
  });
}

function faceLayers(plan: BodyPlan, facing: Facing, pose: BodyPose): RasterLayer[] {
  if (facing === "back") return [];
  const eyes = maskOf(plan);
  const eyeY = Math.round(headRasterCenterY(plan, pose) + 1);
  if (facing === "side") eyes.set(pose.head.x + Math.max(1, Math.floor(plan.headW * 0.25)), eyeY, 1);
  else {
    const gap = plan.band === "chibi" ? 2 : 1;
    eyes.set(pose.head.x - gap, eyeY, 1);
    eyes.set(pose.head.x + gap, eyeY, 1);
  }
  const result = [layer("eyes", "ink", 0, 66, "flat", eyes)];
  if (facing === "side") {
    const nose = maskOf(plan);
    fillEllipseMask(nose, pose.head.x + Math.floor(plan.headW / 2), pose.head.y + 1, 0.55, 0.55);
    result.push(layer("nose", "skin", 0.62, 62, "sphere", nose));
  }
  return result;
}

function hairLayer(plan: BodyPlan, facing: Facing, pose: BodyPose, hair: Exclude<HairStyle, "none">): RasterLayer {
  const mask = maskOf(plan);
  const head = pose.head;
  const headY = headRasterCenterY(plan, pose);
  const rx = (plan.headW - 1) / 2 + 0.5;
  const ry = (plan.headH - 1) / 2 + 0.5;
  fillEllipseMask(mask, head.x, headY - 1, rx, ry);
  const faceCut = maskOf(plan);
  const cutTop = head.y - (facing === "overhead" ? 0 : 1);
  fillRectMask(faceCut, head.x - Math.floor(plan.headW * 0.34), cutTop, head.x + Math.floor(plan.headW * 0.34), head.y + Math.ceil(plan.headH / 2));
  subtractMask(mask, faceCut);

  if (hair !== "long") {
    const shortCut = maskOf(plan);
    fillRectMask(
      shortCut,
      head.x - Math.ceil(rx) - 1,
      Math.round(headY + 2),
      head.x + Math.ceil(rx) + 1,
      Math.round(headY + ry) + 1,
    );
    subtractMask(mask, shortCut);
  }

  if (hair === "long") {
    const shoulderY = Math.max(pose.shoulderL.y, pose.shoulderR.y);
    fillTaperedCapsuleMask(mask, { ...head, x: head.x - Math.floor(plan.headW / 2) }, { x: pose.shoulderL.x, y: shoulderY + 2, z: head.z }, 1.25, 1);
    fillTaperedCapsuleMask(mask, { ...head, x: head.x + Math.floor(plan.headW / 2) }, { x: pose.shoulderR.x, y: shoulderY + 2, z: head.z }, 1.25, 1);
  } else if (hair === "spiky") {
    // A crest is jagged MASS, not bristles.
    //
    // v1 stood four isolated 1px lines two pixels above `head.y - floor(ry)`.
    // That row is not where the hair ellipse actually ends — it is centred on
    // `headY - 1` with a half-pixel pad — so the lines floated clear of the
    // skull and read as a crown of antennae rather than hair. Each spike is now
    // rooted on the hair's OWN top surface in its column and tapers from a
    // 3px base to a 1px tip, so it is welded to the hairline by construction at
    // any head size, and leans with the facing instead of standing on end.
    const lean = facing === "side" ? 1 : 0;
    const spread = Math.max(1, Math.floor(rx * 0.62));
    for (const dx of [-spread, 0, spread]) {
      const x = head.x + dx;
      let top = -1;
      for (let y = 0; y < mask.height; y++) {
        if (mask.get(x, y) !== 0) {
          top = y;
          break;
        }
      }
      if (top < 0) continue;
      for (let bx = x - 1; bx <= x + 1; bx++) mask.set(bx, top - 1, 1);
      mask.set(x + lean, top - 2, 1);
    }
  }
  return layer(`hair-${hair}`, "hair", 0.48, 70, "sphere", mask);
}

function headwearLayer(
  plan: BodyPlan,
  facing: Facing,
  pose: BodyPose,
  headwear: Exclude<Headwear, "none">,
): RasterLayer {
  const outer = maskOf(plan);
  const head = pose.head;
  const headY = headRasterCenterY(plan, pose);
  const rx = (plan.headW - 1) / 2 + 1;
  const ry = (plan.headH - 1) / 2 + 1;
  fillEllipseMask(outer, head.x, headY, rx, ry);
  const opening = maskOf(plan);
  const openingY = headY + (facing === "overhead" ? 1 : 0);
  fillEllipseMask(opening, head.x, openingY, Math.max(1, rx - 2), Math.max(1, ry - 2));
  subtractMask(outer, opening);

  if (headwear === "helmet") {
    const lowerCut = maskOf(plan);
    fillRectMask(lowerCut, head.x - rx, head.y + 2, head.x + rx, head.y + ry + 1);
    subtractMask(outer, lowerCut);
    fillRectMask(outer, head.x - Math.floor(rx), head.y, head.x - Math.floor(rx) + 1, head.y + 2);
    fillRectMask(outer, head.x + Math.floor(rx) - 1, head.y, head.x + Math.floor(rx), head.y + 2);
  }
  return layer(headwear, headwear === "helmet" ? "metal" : "outfitB", 0.5, 76, "sphere", outer);
}

function armDepth(z: number): number {
  return z < 0 ? 16 : 46;
}

function layer(
  name: string,
  role: Role,
  tone: number,
  depth: number,
  form: RasterLayer["form"],
  mask: RasterLayer["mask"],
): RasterLayer {
  return { name, role, tone, depth, form, mask };
}

function lerpPoint(a: Point3, b: Point3, t: number): Point3 {
  return {
    x: Math.round(a.x + (b.x - a.x) * t),
    y: Math.round(a.y + (b.y - a.y) * t),
    z: Math.round(a.z + (b.z - a.z) * t),
  };
}
