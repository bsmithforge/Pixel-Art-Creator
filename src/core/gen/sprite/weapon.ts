// Weapon construction for the joint-driven sprite path.
//
// Equipment is geometry attached to a grip, not a rotated raster stamp. Each
// weapon owns its proportions and compatible actions; the rig supplies the
// hand and attack vector. Handles render behind the gripping hand, blades keep
// their angle when fitted to the fixed export cell, and bows use both hands.

import type { Role } from "../../style/profile";
import {
  fillEllipseMask,
  fillLineMask,
  fillTaperedCapsuleMask,
  maskOf,
  type BodyPlan,
  type Point3,
  type RasterLayer,
} from "./body";
import type { RigFrame, WeaponVector } from "./rig";
import type { Facing } from "./skeleton";

export const HELD_ITEMS = ["none", "sword", "spear", "staff", "bow"] as const;
export type HeldItem = (typeof HELD_ITEMS)[number];
export type WeaponId = Exclude<HeldItem, "none">;

type WeaponAction = NonNullable<RigFrame["weaponUse"]>;

export interface WeaponDimensions {
  restLength: number;
  buttLength: number;
  guardHalf: number;
  headLength: number;
  thickness: number;
  bowHalfSpan: number;
  bowCurve: number;
}

export interface WeaponSpec {
  id: WeaponId;
  actions: readonly WeaponAction[];
  chibi: WeaponDimensions;
  heroic: WeaponDimensions;
}

const dims = (
  restLength: number,
  buttLength: number,
  guardHalf: number,
  headLength: number,
  thickness: number,
  bowHalfSpan = 0,
  bowCurve = 0,
): WeaponDimensions => ({ restLength, buttLength, guardHalf, headLength, thickness, bowHalfSpan, bowCurve });

/** Whole-pixel construction budgets for the two body bands. */
export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  sword: {
    id: "sword",
    actions: ["thrust", "slash"],
    chibi: dims(8, 2, 2, 6, 2),
    heroic: dims(12, 3, 3, 9, 2.4),
  },
  spear: {
    id: "spear",
    actions: ["thrust"],
    chibi: dims(11, 4, 0, 2, 1.4),
    heroic: dims(16, 6, 0, 3, 1.6),
  },
  staff: {
    id: "staff",
    actions: ["thrust", "slash"],
    chibi: dims(10, 4, 0, 2, 1.5),
    heroic: dims(15, 6, 0, 2, 1.7),
  },
  bow: {
    id: "bow",
    actions: ["shoot"],
    chibi: dims(8, 0, 0, 1, 1, 4, 1),
    heroic: dims(12, 0, 0, 1, 1, 6, 2),
  },
};

export function weaponLayers(
  plan: BodyPlan,
  facing: Facing,
  frame: RigFrame,
  item: HeldItem,
): RasterLayer[] {
  if (item === "none") return [];
  const spec = WEAPON_SPECS[item];
  const dimensions = spec[plan.band];
  const usesAction = Boolean(
    frame.weapon && frame.weaponUse && spec.actions.includes(frame.weaponUse),
  );
  const actionMargin = frame.smear
    ? Math.ceil(frame.smear.width / 2) + 1
    : item === "staff" || item === "bow"
      ? 2
      : 1;
  const vector = usesAction
    ? fitWeaponVector(plan, frame.weapon!, actionMargin)
    : carriedVector(plan, facing, frame.pose.handR, frame.pose.shoulderR, frame.pose.hipL, dimensions);
  const depth = weaponDepth(facing, vector, usesAction);

  if (item === "bow") return bowLayers(plan, frame, vector, dimensions, depth, usesAction);

  const layers: RasterLayer[] = [];
  if (usesAction && frame.smear) {
    const role: Role = item === "staff" ? "celestial" : "metal";
    layers.push(...smearLayers(plan, vector.grip, frame.smear.from, frame.smear.to, frame.smear.width, role, depth));
  }
  if (item === "sword") layers.push(...swordLayers(plan, vector, dimensions, depth));
  else if (item === "spear") layers.push(...spearLayers(plan, vector, dimensions, depth));
  else layers.push(...staffLayers(plan, vector, dimensions, depth));
  return layers;
}

/**
 * Fit a vector into the cell by shortening it along its original direction.
 * Independent X/Y clamping bends diagonals and visibly changes an attack arc.
 */
export function fitWeaponVector(
  plan: BodyPlan,
  vector: WeaponVector,
  margin = 1,
): WeaponVector {
  const minX = Math.min(margin, plan.cellW - 1);
  const minY = Math.min(margin, plan.cellH - 1);
  const maxX = Math.max(minX, plan.cellW - 1 - margin);
  const maxY = Math.max(minY, plan.cellH - 1 - margin);
  const dx = vector.tip.x - vector.grip.x;
  const dy = vector.tip.y - vector.grip.y;
  let scale = 1;
  if (dx > 0) scale = Math.min(scale, (maxX - vector.grip.x) / dx);
  else if (dx < 0) scale = Math.min(scale, (minX - vector.grip.x) / dx);
  if (dy > 0) scale = Math.min(scale, (maxY - vector.grip.y) / dy);
  else if (dy < 0) scale = Math.min(scale, (minY - vector.grip.y) / dy);
  scale = Math.max(0, Math.min(1, scale));
  return {
    grip: roundPoint(vector.grip),
    tip: {
      x: Math.round(vector.grip.x + dx * scale),
      y: Math.round(vector.grip.y + dy * scale),
      z: Math.round(vector.tip.z),
    },
  };
}

function swordLayers(
  plan: BodyPlan,
  vector: WeaponVector,
  dimensions: WeaponDimensions,
  depth: number,
): RasterLayer[] {
  const [ux, uy, px, py] = axes(vector);
  const guard = along(vector.grip, ux, uy, 1);
  const pommel = fitPoint(plan, vector.grip, along(vector.grip, ux, uy, -dimensions.buttLength), 1);
  const blade = maskOf(plan);
  fillTaperedCapsuleMask(blade, guard, vector.tip, dimensions.thickness / 2, 0.35);
  const handle = maskOf(plan);
  fillTaperedCapsuleMask(handle, pommel, guard, 0.7, 0.7);
  const crossguard = maskOf(plan);
  fillLineMask(
    crossguard,
    along(guard, px, py, dimensions.guardHalf),
    along(guard, px, py, -dimensions.guardHalf),
  );
  const highlight = maskOf(plan);
  const highlightFrom = mix(guard, vector.tip, 0.28);
  const highlightTo = mix(guard, vector.tip, 0.78);
  fillLineMask(highlight, along(highlightFrom, px, py, -0.5), along(highlightTo, px, py, -0.5));
  const pommelMask = maskOf(plan);
  fillEllipseMask(pommelMask, pommel.x, pommel.y, 0.75, 0.75);
  return [
    layer("sword-handle", "earth", 0.38, depth - 1, "cylinder", handle),
    layer("sword-pommel", "metal", 0.5, depth, "sphere", pommelMask),
    layer("sword-blade", "metal", 0.58, depth, "flat", blade),
    layer("sword-highlight", "metal", 1, depth + 1, "flat", highlight),
    layer("sword-guard", "earth", 0.64, depth + 1, "flat", crossguard),
  ];
}

function spearLayers(
  plan: BodyPlan,
  vector: WeaponVector,
  dimensions: WeaponDimensions,
  depth: number,
): RasterLayer[] {
  const [ux, uy] = axes(vector);
  const butt = fitPoint(plan, vector.grip, along(vector.grip, ux, uy, -dimensions.buttLength), 1);
  const headBase = along(vector.tip, ux, uy, -dimensions.headLength);
  const shaft = maskOf(plan);
  fillTaperedCapsuleMask(shaft, butt, headBase, dimensions.thickness / 2, dimensions.thickness / 2);
  const head = maskOf(plan);
  fillTaperedCapsuleMask(head, headBase, vector.tip, 1.35, 0.25);
  const wrap = maskOf(plan);
  fillTaperedCapsuleMask(wrap, along(vector.grip, ux, uy, -1), along(vector.grip, ux, uy, 1), 0.8, 0.8);
  return [
    layer("spear-shaft", "earth", 0.46, depth, "cylinder", shaft),
    layer("spear-grip-wrap", "outfitB", 0.54, depth + 1, "flat", wrap),
    layer("spear-head", "metal", 0.72, depth + 1, "flat", head),
  ];
}

function staffLayers(
  plan: BodyPlan,
  vector: WeaponVector,
  dimensions: WeaponDimensions,
  depth: number,
): RasterLayer[] {
  const [ux, uy] = axes(vector);
  const butt = fitPoint(plan, vector.grip, along(vector.grip, ux, uy, -dimensions.buttLength), 2);
  const shaft = maskOf(plan);
  fillTaperedCapsuleMask(shaft, butt, vector.tip, dimensions.thickness / 2, dimensions.thickness / 2);
  const collar = maskOf(plan);
  const collarCenter = along(vector.tip, ux, uy, -2);
  fillEllipseMask(collar, collarCenter.x, collarCenter.y, 1, 1);
  const focus = maskOf(plan);
  fillEllipseMask(focus, vector.tip.x, vector.tip.y, 1.35, 1.35);
  return [
    layer("staff-shaft", "earth", 0.48, depth, "cylinder", shaft),
    layer("staff-collar", "metal", 0.56, depth + 1, "sphere", collar),
    layer("staff-focus", "celestial", 0.82, depth + 2, "sphere", focus),
  ];
}

function bowLayers(
  plan: BodyPlan,
  frame: RigFrame,
  vector: WeaponVector,
  dimensions: WeaponDimensions,
  depth: number,
  usesAction: boolean,
): RasterLayer[] {
  const [ux, uy, px, py] = axes(vector);
  const drawing = usesAction && frame.event !== "release" && frame.key !== "recovery";
  const nock = drawing ? frame.pose.handR : vector.grip;
  const drawDistance = drawing ? Math.hypot(nock.x - vector.grip.x, nock.y - vector.grip.y) : 0;
  const bend = Math.min(dimensions.bowCurve, Math.round(drawDistance / (plan.band === "chibi" ? 3 : 4)));
  const upperRoot = along(vector.grip, px, py, dimensions.bowHalfSpan);
  const lowerRoot = along(vector.grip, px, py, -dimensions.bowHalfSpan);
  const upper = fitPoint(plan, vector.grip, along(upperRoot, ux, uy, -bend), 1);
  const lower = fitPoint(plan, vector.grip, along(lowerRoot, ux, uy, -bend), 1);
  const curve = Math.max(0, dimensions.bowCurve - Math.round(bend / 2));
  const upperBend = fitPoint(
    plan,
    vector.grip,
    along(mix(vector.grip, upper, 0.55), ux, uy, curve),
    1,
  );
  const lowerBend = fitPoint(
    plan,
    vector.grip,
    along(mix(vector.grip, lower, 0.55), ux, uy, curve),
    1,
  );
  const bow = maskOf(plan);
  fillTaperedCapsuleMask(bow, upper, upperBend, 0.6, 0.7);
  fillTaperedCapsuleMask(bow, upperBend, vector.grip, 0.7, 0.8);
  fillTaperedCapsuleMask(bow, vector.grip, lowerBend, 0.8, 0.7);
  fillTaperedCapsuleMask(bow, lowerBend, lower, 0.7, 0.6);
  const string = maskOf(plan);
  fillLineMask(string, upper, nock);
  fillLineMask(string, nock, lower);
  const layers = [
    layer("bow-limbs", "earth", 0.54, depth, "cylinder", bow),
    layer("bow-string", "outfitB", 0.3, depth + 1, "flat", string),
  ];

  // The release event belongs to the engine/projectile boundary. Keeping the
  // arrow attached after release produces a floating island inside this cell.
  if (drawing) {
    const arrow = maskOf(plan);
    fillLineMask(arrow, nock, vector.tip);
    const arrowhead = maskOf(plan);
    fillTaperedCapsuleMask(arrowhead, mix(nock, vector.tip, 0.88), vector.tip, 0.9, 0.2);
    layers.push(layer("arrow-shaft", "earth", 0.62, depth + 1, "flat", arrow));
    layers.push(layer("arrow-head", "metal", 0.76, depth + 2, "flat", arrowhead));
  }
  return layers;
}

function smearLayers(
  plan: BodyPlan,
  grip: Point3,
  rawFrom: Point3,
  rawTo: Point3,
  width: number,
  role: Role,
  depth: number,
): RasterLayer[] {
  const margin = Math.ceil(width / 2) + 1;
  const from = fitPoint(plan, grip, rawFrom, margin);
  const to = fitPoint(plan, grip, rawTo, margin);
  const via = arcMidpoint(grip, from, to);
  const outer = maskOf(plan);
  fillTaperedCapsuleMask(outer, from, via, width / 2, Math.max(0.8, width * 0.42));
  fillTaperedCapsuleMask(outer, via, to, Math.max(0.8, width * 0.42), 0.7);
  const core = maskOf(plan);
  fillLineMask(core, from, via);
  fillLineMask(core, via, to);
  return [
    layer("weapon-smear-outer", role, 0.64, depth - 2, "flat", outer),
    layer("weapon-smear-core", role, 1, depth - 1, "flat", core),
  ];
}

function carriedVector(
  plan: BodyPlan,
  facing: Facing,
  hand: Point3,
  shoulder: Point3,
  oppositeHip: Point3,
  dimensions: WeaponDimensions,
): WeaponVector {
  if (facing === "back") {
    return fitWeaponVector(
      plan,
      {
        grip: roundPoint(shoulder),
        tip: roundPoint({ x: oppositeHip.x, y: oppositeHip.y + Math.round(dimensions.restLength * 0.45), z: shoulder.z }),
      },
      2,
    );
  }
  // Which way is "away from the body" for the gripping hand.
  const outward = Math.sign(hand.x - (plan.cellW - 1) / 2) || 1;
  // Seen from above, a carried weapon reads as extending outward from the fist
  // and only slightly up the screen; head-on it stands.
  const lean =
    facing === "side"
      ? { x: 0.3, y: 0.94 }
      : facing === "overhead"
        ? { x: outward * 0.72, y: 0.5 }
        : { x: outward * 0.16, y: 0.97 };
  const tip = {
    // A front-view carry stands near-vertical beside the body, tilting AWAY
    // from it. v1 aimed the tip at -0.62 of the weapon's length horizontally,
    // which laid a spear diagonally across the chest — it read as a bandolier
    // strap or a stray line through the belly rather than something held.
    x: hand.x + Math.round(dimensions.restLength * lean.x),
    y: hand.y - Math.round(dimensions.restLength * lean.y),
    z: hand.z,
  };
  return fitWeaponVector(plan, { grip: roundPoint(hand), tip }, 2);
}

function weaponDepth(facing: Facing, vector: WeaponVector, usesAction: boolean): number {
  if (facing === "back" && !usesAction) return 10;
  // The hand layers sit at 16/46 (gloves at 18/48). Keeping equipment two or
  // three steps below that makes fingers/gloves visibly wrap the grip.
  return vector.grip.z < 0 ? 13 : 43;
}

function axes(vector: WeaponVector): [number, number, number, number] {
  const dx = vector.tip.x - vector.grip.x;
  const dy = vector.tip.y - vector.grip.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  return [ux, uy, -uy, ux];
}

function arcMidpoint(grip: Point3, from: Point3, to: Point3): Point3 {
  const ax = from.x - grip.x;
  const ay = from.y - grip.y;
  const bx = to.x - grip.x;
  const by = to.y - grip.y;
  const radius = (Math.hypot(ax, ay) + Math.hypot(bx, by)) / 2;
  const sx = ax + bx;
  const sy = ay + by;
  const length = Math.hypot(sx, sy) || 1;
  return { x: Math.round(grip.x + (sx / length) * radius), y: Math.round(grip.y + (sy / length) * radius), z: grip.z };
}

function fitPoint(plan: BodyPlan, origin: Point3, point: Point3, margin: number): Point3 {
  return fitWeaponVector(plan, { grip: origin, tip: point }, margin).tip;
}

function along(point: Point3, ux: number, uy: number, distance: number): Point3 {
  return { x: Math.round(point.x + ux * distance), y: Math.round(point.y + uy * distance), z: point.z };
}

function mix(a: Point3, b: Point3, t: number): Point3 {
  return { x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t), z: Math.round(a.z + (b.z - a.z) * t) };
}

function roundPoint(point: Point3): Point3 {
  return { x: Math.round(point.x), y: Math.round(point.y), z: Math.round(point.z) };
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
