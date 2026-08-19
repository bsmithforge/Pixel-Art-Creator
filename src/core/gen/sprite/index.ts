// Character sprite assembler: seeded part picks per slot (with per-slot user
// overrides: random / none / a locked part), covers-constraints, role→ramp
// color remix, z-sorted composition per pose frame per FACING, then the
// shared style pass. The same seed renders the same character in any facing.

import { PixelBuffer } from "../../pixelbuffer";
import type { Palette } from "../../palette";
import { Rng } from "../../rng";
import { type Role, type StyleProfile } from "../../style/profile";
import {
  bool,
  str,
  type GenParams,
  type Generator,
  type LayerResult,
  type ParamSpec,
} from "../types";
import { BODY_PLANS, type BodyPlanId } from "./body";
import { FORM_IDS, MaterialBuffer, SLOT_FORM } from "./material";
import { rigAnimation, RIG_ANIMATION_IDS, type RigAnimationId } from "./rig";
import { renderRiggedFrame } from "./rigged";
import {
  aaPass,
  contactShade,
  formShade,
  outlinePass,
  resolve,
  spriteLight,
  type Light,
} from "./shade";
import { tierOf, tierPalette, type TierSpec } from "./tier";
import {
  FACINGS,
  getSkeleton,
  SKELETONS,
  type Facing,
  type Pose,
  type Skeleton,
  type SkeletonView,
} from "./skeleton";
import { partsFor } from "./library";
import { frameAnchor, stampToMaterial, viewOf, type PartDef, type RampRef } from "./parts";
import { equipForAnimation, pickWardrobe, WARDROBE_SCHEMA } from "./wardrobe";

export interface Loadout {
  parts: Map<string, PartDef>;
  roleMap: Partial<Record<Role, string>>;
}

const RIGGED_SKELETONS = [
  { id: "rigged-chibi-24", name: "Rigged Chibi 24×32", plan: "chibi-24" },
  { id: "rigged-heroic-32", name: "Rigged Heroic 32×48", plan: "heroic-32" },
] as const satisfies readonly { id: string; name: string; plan: BodyPlanId }[];

const SKELETON_OPTIONS = [
  ...SKELETONS.map((s) => ({ value: s.id, label: s.name })),
  ...RIGGED_SKELETONS.map((s) => ({ value: s.id, label: s.name })),
];

const RIG_ANIMATION_LABEL: Record<RigAnimationId, string> = {
  idle: "Idle",
  walk: "Walk",
  run: "Run",
  jump: "Jump",
  climb: "Climb",
  spellcast: "Spellcast",
  thrust: "Thrust",
  slash: "Slash",
  shoot: "Shoot",
  hurt: "Hurt",
};

const riggedSkeleton = (id: string): (typeof RIGGED_SKELETONS)[number] | undefined =>
  RIGGED_SKELETONS.find((s) => s.id === id);

/** Mirrored limb slots are stamped at both anchors (R flipped except in profile). */
const SLOT_ANCHORS: Record<string, { anchor: string; mirror?: boolean }[]> = {
  legs: [{ anchor: "legL" }, { anchor: "legR", mirror: true }],
  arms: [{ anchor: "armL" }, { anchor: "armR", mirror: true }],
};

/**
 * Deterministic slot fill + color remix. Slot overrides come from params
 * (`slot:<id>` = "random" | "none" | a part id). Loadout is facing-independent
 * as long as parts support every facing (enforced by tests). Exported for tests.
 */
export function pickLoadout(
  seed: string,
  sk: Skeleton,
  style: StyleProfile,
  remix: boolean,
  facing: Facing,
  overrides: GenParams = {},
): Loadout {
  const rng = new Rng(seed);
  const parts = new Map<string, PartDef>();

  for (const slot of sk.slots) {
    const pool = partsFor(sk.id, slot.id).filter((p) => viewOf(p, facing));
    if (pool.length === 0) continue;
    const ov = str(overrides[`slot:${slot.id}`], "random");
    if (ov === "none") {
      if (slot.chance !== undefined) continue; // required slots ignore "none"
    } else if (ov !== "random") {
      const locked = pool.find((p) => p.id === ov);
      if (locked) {
        parts.set(slot.id, locked);
        continue;
      }
    }
    if (slot.chance !== undefined && !rng.sub(`chance:${slot.id}`).chance(slot.chance)) continue;
    parts.set(slot.id, rng.sub(`slot:${slot.id}`).pick(pool));
  }

  // Covers-constraints (helmet suppresses hair) — but never a user-locked slot.
  for (const [slotId, part] of parts) {
    for (const covered of part.covers ?? []) {
      const coveredOv = str(overrides[`slot:${covered}`], "random");
      if (coveredOv === "random" || coveredOv === "none") parts.delete(covered);
      else parts.delete(slotId); // user locked the covered part; the coverer yields
    }
  }

  return { parts, roleMap: pickRoleMap(seed, style, remix) };
}

/** Facing-independent color choices shared by stamp and rigged renderers. */
export function pickRoleMap(
  seed: string,
  style: StyleProfile,
  remix: boolean,
): Partial<Record<Role, string>> {
  const roleMap: Partial<Record<Role, string>> = {};
  if (!remix) return roleMap;

  const has = new Set(style.ramps.map((r) => r.name));
  const pickRamp = (label: string, candidates: string[], not?: string): string | undefined => {
    const pool = candidates.filter((c) => has.has(c) && c !== not);
    return pool.length ? new Rng(`${seed}/color:${label}`).pick(pool) : undefined;
  };
  const hair = pickRamp("hair", ["hair", "accentA", "accentB", "earth", "celestial"]);
  const outfitA = pickRamp("outfitA", ["accentA", "accentB", "foliage"]);
  const outfitB = pickRamp("outfitB", ["accentA", "accentB", "stone", "earth"], outfitA);
  if (hair) roleMap.hair = hair;
  if (outfitA) roleMap.outfitA = outfitA;
  if (outfitB) roleMap.outfitB = outfitB;
  return roleMap;
}

/** Rigged boots/belts use earth, so trousers must not resolve to that ramp. */
export function pickRiggedRoleMap(
  seed: string,
  style: StyleProfile,
  remix: boolean,
): Partial<Record<Role, string>> {
  const roleMap = pickRoleMap(seed, style, remix);
  if (!remix || roleMap.outfitB !== "earth") return roleMap;
  const has = new Set(style.ramps.map((r) => r.name));
  const alternatives = ["accentA", "accentB", "stone"].filter(
    (name) => has.has(name) && name !== roleMap.outfitA,
  );
  if (alternatives.length) roleMap.outfitB = new Rng(`${seed}/color:outfitB-rigged`).pick(alternatives);
  return roleMap;
}

/** Views are declared per facing; every skeleton is required to have `front`. */
export function viewFor(sk: Skeleton, facing: Facing): SkeletonView {
  return sk.views[facing] ?? sk.views.front!;
}

function composeFrame(
  sk: Skeleton,
  view: SkeletonView,
  facing: Facing,
  loadout: Loadout,
  frameIdx: number,
  pose: Pose,
  style: StyleProfile,
  ctx: RenderContext,
): PixelBuffer {
  const { palette, tier, light, rampNames, rampIndex } = ctx;
  // A role resolves to a ramp id plus the shade count the part was AUTHORED
  // against, which is the style's own ramp length — not the tier's. That split
  // is what lets one hand-authored stamp render at three shades or six.
  const refFor = (role: Role): RampRef => {
    const name = loadout.roleMap[role] ?? style.roles[role];
    return { id: rampIndex.get(name)!, srcLen: srcLenOf(style, name) };
  };

  const frame = pose.frames[frameIdx];

  const stamps: { z: number; buf: MaterialBuffer; x: number; y: number }[] = [];
  let partId = 0;
  for (const [slotId, part] of loadout.parts) {
    const pv = viewOf(part, facing);
    if (!pv) continue;
    const slot = sk.slots.find((s) => s.id === slotId)!;
    const placements = SLOT_ANCHORS[slotId] ?? [{ anchor: slot.anchor }];
    const form = FORM_IDS[SLOT_FORM[slotId] ?? "flat"];
    for (const placement of placements) {
      const anchor = view.anchors.find((a) => a.id === placement.anchor);
      if (!anchor) continue;
      const ov = frame.overrides[anchor.id] ?? {};
      if (ov.hidden) continue;
      const variant = ov.variant ?? 0;
      const z = ov.z ?? pv.z ?? anchor.z;
      // Each placement is its own part instance, so a mirrored limb pair still
      // separates from itself and from the torso under the contact pass.
      partId++;
      let buf = stampToMaterial(part, pv, variant, refFor, { depth: z, part: partId, form });
      // In profile view both limbs face the same way — no mirroring. Mirror
      // BEFORE shading so the flipped limb is still lit from the left.
      if ((placement.mirror ?? false) && facing !== "side") buf = buf.flippedX();
      formShade(buf, tier, light, form);
      const [ax, ay] = frameAnchor(pv, variant);
      stamps.push({
        z,
        buf,
        x: anchor.x - ax + (ov.dx ?? 0),
        y: anchor.y - ay + (ov.dy ?? 0),
      });
    }
  }

  stamps.sort((a, b) => a.z - b.z);
  const mat = new MaterialBuffer(sk.cellW, sk.cellH);
  for (const s of stamps) mat.blit(s.buf, s.x, s.y);

  contactShade(mat, tier);
  outlinePass(mat, tier, light, rampIndex.get(style.roles.ink)!);
  aaPass(mat, tier);
  return resolve(mat, palette, rampNames);
}

/** Per-render constants, built once instead of per frame. */
interface RenderContext {
  palette: Palette;
  tier: TierSpec;
  light: Light;
  rampNames: string[];
  rampIndex: Map<string, number>;
}

function renderContext(style: StyleProfile, tier: TierSpec): RenderContext {
  const rampNames = style.ramps.map((r) => r.name);
  return {
    palette: tierPalette(style, tier),
    tier,
    light: spriteLight(style),
    rampNames,
    rampIndex: new Map(rampNames.map((n, i) => [n, i + 1])),
  };
}

const srcLenOf = (style: StyleProfile, name: string): number =>
  style.ramps.find((r) => r.name === name)?.colors.length ?? 1;

const prettify = (partId: string): string => {
  const tail = partId.split("-").slice(1).join(" ") || partId;
  return tail.charAt(0).toUpperCase() + tail.slice(1);
};

/** Default pose, preferring "walk" when the view actually has one. */
const defaultPose = (view: SkeletonView): string =>
  view.poses.some((p) => p.id === "walk") ? "walk" : view.poses[0].id;

/**
 * The pose list is a property of the selected skeleton AND facing — a blob has
 * no walk, and the top-down view has no jump. v2 hardcoded idle/walk/jump/hop
 * for everything and silently fell back to the first pose, so picking "Hop" on a
 * humanoid quietly rendered Idle. Offer only what the view can actually render.
 */
const baseSchema = (sk: Skeleton, view: SkeletonView): ParamSpec[] => [
  {
    key: "skeleton",
    label: "Skeleton",
    type: "enum",
    options: SKELETON_OPTIONS,
    default: "humanoid-24",
  },
  {
    key: "facing",
    label: "Facing",
    type: "enum",
    options: FACINGS.filter((f) => sk.views[f]).map((f) => ({ value: f, label: FACING_LABEL[f] })),
    default: "front",
  },
  {
    key: "pose",
    label: "Pose",
    type: "enum",
    options: view.poses.map((p) => ({ value: p.id, label: p.name })),
    default: defaultPose(view),
  },
  {
    key: "tier",
    label: "Fidelity",
    type: "enum",
    options: [
      { value: "16bit", label: "16-bit (5 shades)" },
      { value: "8bit", label: "8-bit (3 shades)" },
    ],
    default: "16bit",
  },
  { key: "remix", label: "Remix colors", type: "toggle", default: true },
];

const riggedSchema = (): ParamSpec[] => [
  {
    key: "skeleton",
    label: "Skeleton",
    type: "enum",
    options: SKELETON_OPTIONS,
    default: "humanoid-24",
  },
  {
    key: "facing",
    label: "Facing",
    type: "enum",
    options: FACINGS.map((facing) => ({ value: facing, label: FACING_LABEL[facing] })),
    default: "front",
  },
  {
    key: "pose",
    label: "Animation",
    type: "enum",
    options: RIG_ANIMATION_IDS.map((id) => ({ value: id, label: RIG_ANIMATION_LABEL[id] })),
    default: "walk",
  },
  {
    key: "tier",
    label: "Fidelity",
    type: "enum",
    options: [
      { value: "16bit", label: "16-bit (5 shades)" },
      { value: "8bit", label: "8-bit (3 shades)" },
    ],
    default: "16bit",
  },
  { key: "remix", label: "Remix colors", type: "toggle", default: true },
  ...WARDROBE_SCHEMA,
];

const FACING_LABEL: Record<Facing, string> = {
  front: "Front",
  side: "Side (faces right)",
  back: "Back",
  overhead: "Top-down",
};

export const characterSprite: Generator = {
  id: "character-sprite",
  name: "Character Sprite",
  category: "sprite",
  // Slot pickers depend on the selected skeleton, so the schema is dynamic.
  schema: (params: GenParams): ParamSpec[] => {
    const skeletonId = str(params.skeleton, "humanoid-24");
    if (riggedSkeleton(skeletonId)) return riggedSchema();
    const sk = getSkeleton(skeletonId) ?? SKELETONS[0];
    const view = viewFor(sk, str(params.facing, "front") as Facing);
    const slotSpecs: ParamSpec[] = sk.slots.map((slot) => ({
      key: `slot:${slot.id}`,
      label: `${slot.id.charAt(0).toUpperCase()}${slot.id.slice(1)}`,
      type: "enum",
      options: [
        { value: "random", label: "Random" },
        ...(slot.chance !== undefined ? [{ value: "none", label: "None" }] : []),
        ...partsFor(sk.id, slot.id).map((p) => ({ value: p.id, label: prettify(p.id) })),
      ],
      default: "random",
    }));
    return [...baseSchema(sk, view), ...slotSpecs];
  },
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const skeletonId = str(params.skeleton, "humanoid-24");
    const rigged = riggedSkeleton(skeletonId);
    if (rigged) {
      const plan = BODY_PLANS[rigged.plan];
      const requestedFacing = str(params.facing, "front") as Facing;
      const facing = FACINGS.includes(requestedFacing) ? requestedFacing : "front";
      const requestedAnimation = str(params.pose, "walk") as RigAnimationId;
      const animationId = RIG_ANIMATION_IDS.includes(requestedAnimation) ? requestedAnimation : "walk";
      const animation = rigAnimation(plan, facing, animationId);
      const tier = tierOf(str(params.tier, "16bit"));
      const wardrobe = equipForAnimation(pickWardrobe(seed, params), animationId, params);
      const roleMap = pickRiggedRoleMap(seed, style, bool(params.remix, true));
      const rendered = animation.frames.map((frame) =>
        renderRiggedFrame(plan, facing, frame, wardrobe, style, tier, roleMap),
      );
      const layers: LayerResult[] = rendered.map((frame, index) => ({
        name: `frame-${index + 1}-${animation.frames[index].key}`,
        buffer: frame.buffer,
        animation: {
          phase: animation.frames[index].key,
          hold: animation.frames[index].hold,
          ...(animation.frames[index].event ? { event: animation.frames[index].event } : {}),
          ...(animation.frames[index].weaponUse ? { weaponUse: animation.frames[index].weaponUse } : {}),
        },
      }));
      return {
        width: plan.cellW,
        height: plan.cellH,
        composed: layers[0].buffer,
        palette: rendered[0].palette,
        layers,
      };
    }

    const sk = getSkeleton(skeletonId) ?? SKELETONS[0];
    const facing = str(params.facing, "front") as Facing;
    const view = viewFor(sk, facing);
    // A stale param (switching skeleton keeps the old pose id) still has to
    // render something, so the fallback stays — but the schema no longer offers
    // poses the view cannot render, so it should never be reached from the UI.
    const poseId = str(params.pose, defaultPose(view));
    const pose = view.poses.find((p) => p.id === poseId) ?? view.poses[0];
    const loadout = pickLoadout(seed, sk, style, bool(params.remix, true), facing, params);
    const ctx = renderContext(style, tierOf(str(params.tier, "16bit")));

    const layers: LayerResult[] = pose.frames.map((_, i) => ({
      name: `frame-${i + 1}`,
      buffer: composeFrame(sk, view, facing, loadout, i, pose, style, ctx),
    }));

    return {
      width: sk.cellW,
      height: sk.cellH,
      composed: layers[0].buffer,
      // The tier palette differs from the style's own (ramps are resampled to
      // the tier's shade count), so consumers must be handed the one the
      // buffers were resolved against.
      palette: ctx.palette,
      // Always present, even for a one-frame pose: the frame chips and the
      // sheet export key off `layers`, and a generator whose output shape
      // changes with the pose is a trap for every consumer downstream.
      layers,
    };
  },
};
