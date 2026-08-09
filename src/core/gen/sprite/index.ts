// Character sprite assembler: seeded part picks per slot (with per-slot user
// overrides: random / none / a locked part), covers-constraints, role→ramp
// color remix, z-sorted composition per pose frame per FACING, then the
// shared style pass. The same seed renders the same character in any facing.

import { PixelBuffer } from "../../pixelbuffer";
import { Rng } from "../../rng";
import {
  paletteOf,
  roleIndexer,
  inkIndex,
  type Role,
  type StyleProfile,
} from "../../style/profile";
import { autoShade, outline } from "../../style/passes";
import {
  bool,
  str,
  type GenParams,
  type Generator,
  type LayerResult,
  type ParamSpec,
} from "../types";
import { getSkeleton, SKELETONS, type Facing, type Skeleton, type SkeletonView } from "./skeleton";
import { partsFor } from "./library";
import { frameAnchor, stampToBuffer, viewOf, type PartDef } from "./parts";

export interface Loadout {
  parts: Map<string, PartDef>;
  roleMap: Partial<Record<Role, string>>;
}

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

  const roleMap: Partial<Record<Role, string>> = {};
  if (remix) {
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
  }

  return { parts, roleMap };
}

function composeFrame(
  sk: Skeleton,
  view: SkeletonView,
  facing: Facing,
  loadout: Loadout,
  frameIdx: number,
  poseId: string,
  style: StyleProfile,
): PixelBuffer {
  const palette = paletteOf(style);
  const baseIdx = roleIndexer(style, palette);
  const idx = (role: Role, shade: number): number => {
    const rampName = loadout.roleMap[role];
    return rampName ? palette.index(rampName, shade) : baseIdx(role, shade);
  };

  const pose = view.poses.find((p) => p.id === poseId) ?? view.poses[0];
  const frame = pose.frames[frameIdx % pose.frames.length];

  const stamps: { z: number; buf: PixelBuffer; x: number; y: number; flipX: boolean }[] = [];
  for (const [slotId, part] of loadout.parts) {
    const pv = viewOf(part, facing);
    if (!pv) continue;
    const slot = sk.slots.find((s) => s.id === slotId)!;
    const placements = SLOT_ANCHORS[slotId] ?? [{ anchor: slot.anchor }];
    for (const placement of placements) {
      const anchor = view.anchors.find((a) => a.id === placement.anchor);
      if (!anchor) continue;
      const ov = frame.overrides[anchor.id] ?? {};
      if (ov.hidden) continue;
      const variant = ov.variant ?? 0;
      const buf = stampToBuffer(part, pv, variant, idx);
      const [ax, ay] = frameAnchor(pv, variant);
      stamps.push({
        z: ov.z ?? pv.z ?? anchor.z,
        buf,
        x: anchor.x - ax + (ov.dx ?? 0),
        y: anchor.y - ay + (ov.dy ?? 0),
        // In profile view both limbs face the same way — no mirroring.
        flipX: (placement.mirror ?? false) && facing !== "side",
      });
    }
  }

  stamps.sort((a, b) => a.z - b.z);
  let out = new PixelBuffer(sk.cellW, sk.cellH);
  for (const s of stamps) out.blit(s.buf, s.x, s.y, { flipX: s.flipX });

  out = autoShade(out, palette, style.lightDir);
  out = outline(out, palette, style.outline, inkIndex(style, palette));
  return out;
}

const prettify = (partId: string): string => {
  const tail = partId.split("-").slice(1).join(" ") || partId;
  return tail.charAt(0).toUpperCase() + tail.slice(1);
};

const BASE_SCHEMA: ParamSpec[] = [
  {
    key: "skeleton",
    label: "Skeleton",
    type: "enum",
    options: SKELETONS.map((s) => ({ value: s.id, label: s.name })),
    default: "humanoid-24",
  },
  {
    key: "facing",
    label: "Facing",
    type: "enum",
    options: [
      { value: "front", label: "Front" },
      { value: "side", label: "Side (faces right)" },
      { value: "back", label: "Back" },
      { value: "overhead", label: "Top-down" },
    ],
    default: "front",
  },
  {
    key: "pose",
    label: "Pose",
    type: "enum",
    options: [
      { value: "idle", label: "Idle" },
      { value: "walk", label: "Walk" },
      { value: "jump", label: "Jump" },
      { value: "hop", label: "Hop" },
    ],
    default: "walk",
  },
  { key: "remix", label: "Remix colors", type: "toggle", default: true },
];

export const characterSprite: Generator = {
  id: "character-sprite",
  name: "Character Sprite",
  category: "sprite",
  // Slot pickers depend on the selected skeleton, so the schema is dynamic.
  schema: (params: GenParams): ParamSpec[] => {
    const sk = getSkeleton(str(params.skeleton, "humanoid-24")) ?? SKELETONS[0];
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
    return [...BASE_SCHEMA, ...slotSpecs];
  },
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const sk = getSkeleton(str(params.skeleton, "humanoid-24")) ?? SKELETONS[0];
    const facing = str(params.facing, "front") as Facing;
    const view = sk.views[facing] ?? sk.views.front!;
    const poseId = str(params.pose, "idle");
    const pose = view.poses.find((p) => p.id === poseId) ?? view.poses[0];
    const loadout = pickLoadout(seed, sk, style, bool(params.remix, true), facing, params);

    const layers: LayerResult[] = pose.frames.map((_, i) => ({
      name: `frame-${i + 1}`,
      buffer: composeFrame(sk, view, facing, loadout, i, pose.id, style),
    }));

    return {
      width: sk.cellW,
      height: sk.cellH,
      composed: layers[0].buffer,
      layers: layers.length > 1 ? layers : undefined,
    };
  },
};
