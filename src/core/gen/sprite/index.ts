// Character sprite assembler.
//
// LPC-inspired pipeline, procedural where LPC is manual: seeded part picks
// per slot → covers-constraints (helmet suppresses hair, as data not masks)
// → role→ramp remix for palette variety (lossless index remap, no shaders)
// → z-sorted composition per pose frame → shared style pass so mismatched
// parts still read as one character.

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
import { bool, str, type GenParams, type Generator, type LayerResult } from "../types";
import { getSkeleton, SKELETONS, type Skeleton } from "./skeleton";
import { partsFor } from "./library";
import { frameAnchor, stampToBuffer, type PartDef } from "./parts";

export interface Loadout {
  /** slot id → chosen part */
  parts: Map<string, PartDef>;
  /** role → ramp-name overrides from the color remix */
  roleMap: Partial<Record<Role, string>>;
}

/** Which anchors a slot's part is stamped at (mirrored limbs get two). */
const SLOT_ANCHORS: Record<string, { anchor: string; flipX?: boolean }[]> = {
  legs: [{ anchor: "legL" }, { anchor: "legR", flipX: true }],
  arms: [{ anchor: "armL" }, { anchor: "armR", flipX: true }],
};

/** Deterministic slot fill + color remix. Exported for tests. */
export function pickLoadout(
  seed: string,
  sk: Skeleton,
  style: StyleProfile,
  remix: boolean,
): Loadout {
  const rng = new Rng(seed);
  const parts = new Map<string, PartDef>();

  for (const slot of sk.slots) {
    if (slot.chance !== undefined && !rng.sub(`chance:${slot.id}`).chance(slot.chance)) continue;
    const pool = partsFor(sk.id, slot.id);
    if (pool.length === 0) continue;
    parts.set(slot.id, rng.sub(`slot:${slot.id}`).pick(pool));
  }

  // Covers: worn items suppress whole slots (LPC hides hair under helmets
  // with magenta masks baked into art; here it's one line of metadata).
  for (const part of parts.values()) {
    for (const covered of part.covers ?? []) parts.delete(covered);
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

  const pose = sk.poses.find((p) => p.id === poseId) ?? sk.poses[0];
  const frame = pose.frames[frameIdx % pose.frames.length];

  const stamps: { z: number; buf: PixelBuffer; x: number; y: number; flipX: boolean }[] = [];
  for (const [slotId, part] of loadout.parts) {
    const slot = sk.slots.find((s) => s.id === slotId)!;
    const placements = SLOT_ANCHORS[slotId] ?? [{ anchor: slot.anchor }];
    for (const placement of placements) {
      const anchor = sk.anchors.find((a) => a.id === placement.anchor);
      if (!anchor) continue;
      const ov = frame.overrides[anchor.id] ?? {};
      if (ov.hidden) continue;
      const variant = ov.variant ?? 0;
      const buf = stampToBuffer(part, variant, idx);
      const [ax, ay] = frameAnchor(part, variant);
      stamps.push({
        z: ov.z ?? part.z ?? anchor.z,
        buf,
        x: anchor.x - ax + (ov.dx ?? 0),
        y: anchor.y - ay + (ov.dy ?? 0),
        flipX: placement.flipX ?? false,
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

export const characterSprite: Generator = {
  id: "character-sprite",
  name: "Character Sprite",
  category: "sprite",
  schema: [
    {
      key: "skeleton",
      label: "Skeleton",
      type: "enum",
      options: SKELETONS.map((s) => ({ value: s.id, label: s.name })),
      default: "humanoid-24",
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
  ],
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const sk = getSkeleton(str(params.skeleton, "humanoid-24")) ?? SKELETONS[0];
    const poseId = str(params.pose, "idle");
    const pose = sk.poses.find((p) => p.id === poseId) ?? sk.poses[0];
    const loadout = pickLoadout(seed, sk, style, bool(params.remix, true));

    const layers: LayerResult[] = pose.frames.map((_, i) => ({
      name: `frame-${i + 1}`,
      buffer: composeFrame(sk, loadout, i, pose.id, style),
    }));

    return {
      width: sk.cellW,
      height: sk.cellH,
      composed: layers[0].buffer,
      layers: layers.length > 1 ? layers : undefined,
    };
  },
};
