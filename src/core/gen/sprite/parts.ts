// Parts: pixel stamps authored as text grids against palette ROLES, one view
// per supported facing. Recoloring is choosing which ramp a role resolves to —
// lossless by construction (vs LPC's tolerance-matched palette swap).

import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";
import { MaterialBuffer } from "./material";
import type { Facing } from "./skeleton";

export type Legend = Record<string, [Role, number]>;

export interface PartView {
  /** Point in the stamp grid that lands on the skeleton anchor. */
  anchor: [number, number];
  /** Frame variants (0 = neutral; limbs carry stride variants). */
  frames: string[][];
  /** Per-frame anchor overrides for variants of a different grid size. */
  frameAnchors?: ([number, number] | null)[];
  /** Draw-order override for this view (e.g. weapon slung on the back). */
  z?: number;
}

export interface PartDef {
  id: string;
  slot: string;
  skeleton: string;
  legend: Legend;
  /** A part is only available for facings it has a view for. */
  views: Partial<Record<Facing, PartView>>;
  tags?: string[];
  /** Slots suppressed when this part is worn (helmet covers hair). */
  covers?: string[];
}

export function viewOf(part: PartDef, facing: Facing): PartView | undefined {
  return part.views[facing];
}

export function frameAnchor(view: PartView, frame: number): [number, number] {
  const i = Math.min(frame, view.frames.length - 1);
  return view.frameAnchors?.[i] ?? view.anchor;
}

/** What a role resolves to: which ramp, and how many shades it was authored against. */
export interface RampRef {
  /** 1-based ramp id, matching the MaterialBuffer's convention. */
  id: number;
  /** Shade count of the ramp AS AUTHORED, used to normalise the legend's shade. */
  srcLen: number;
  /**
   * Per-character tone bias in normalised units, applied after the legend's
   * shade is normalised. This is how skin tone varies between seeds without
   * needing a second skin ramp in every style preset.
   */
  toneShift?: number;
}

/**
 * Render one frame of a part view into a MaterialBuffer.
 *
 * The legend's shade is an index into the ramp the part was authored against
 * (four shades, in both current presets). Storing it as a normalised tone
 * instead of a raw index is what lets the same part render at any tier: at
 * three shades or six, "shade 2 of 4" still lands two-thirds of the way up the
 * ramp rather than pointing at whatever happens to sit at index 2.
 */
export function stampToMaterial(
  part: PartDef,
  view: PartView,
  frame: number,
  resolveRole: (role: Role) => RampRef,
  meta: { depth: number; part: number; form: number },
): MaterialBuffer {
  const rows = view.frames[Math.min(frame, view.frames.length - 1)];
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const buf = new MaterialBuffer(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) throw new Error(`part ${part.id}: ragged row ${y}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      const entry = part.legend[ch];
      if (!entry) throw new Error(`part ${part.id}: unmapped glyph "${ch}"`);
      const ref = resolveRole(entry[0]);
      const tone = ref.srcLen <= 1 ? 1 : entry[1] / (ref.srcLen - 1);
      buf.set(x, y, ref.id, tone, meta.depth, meta.part, meta.form);
    }
  }
  return buf;
}

/** Render one frame of a part view via a role→index resolver. */
export function stampToBuffer(
  part: PartDef,
  view: PartView,
  frame: number,
  idx: (role: Role, shade: number) => number,
): PixelBuffer {
  const rows = view.frames[Math.min(frame, view.frames.length - 1)];
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const buf = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) throw new Error(`part ${part.id}: ragged row ${y}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      const entry = part.legend[ch];
      if (!entry) throw new Error(`part ${part.id}: unmapped glyph "${ch}"`);
      buf.set(x, y, idx(entry[0], entry[1]));
    }
  }
  return buf;
}
