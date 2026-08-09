// Parts: small pixel stamps authored as text grids against palette ROLES.
//
// Where LPC bakes colors into PNGs and recolors by tolerance-matched palette
// swap (needing a WebGL shader), our parts never contain colors at all — each
// glyph maps to (role, shade), so recoloring is choosing which ramp a role
// resolves to. Lossless by construction.

import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";

export type Legend = Record<string, [Role, number]>;

export interface PartDef {
  id: string;
  /** Slot this part fills (matches SlotSpec.id on the skeleton). */
  slot: string;
  skeleton: string;
  /** Point in the stamp grid that lands on the skeleton anchor. */
  anchor: [number, number];
  /**
   * Per-frame anchor overrides for variants whose grid size differs from
   * frame 0 (e.g. a squash frame that's wider). null/missing = use `anchor`.
   */
  frameAnchors?: ([number, number] | null)[];
  /**
   * Frame variants (index 0 = neutral). Limbs carry stride variants; most
   * parts have just one. Each frame is an array of equal-length rows; "."
   * means transparent.
   */
  frames: string[][];
  legend: Legend;
  /** Draw-order override; defaults to the anchor's z. */
  z?: number;
  tags?: string[];
  /** Slots suppressed when this part is worn (LPC's hat-masks-hair, as data). */
  covers?: string[];
}

/** Effective anchor for a frame variant (clamped like stampToBuffer). */
export function frameAnchor(part: PartDef, frame: number): [number, number] {
  const i = Math.min(frame, part.frames.length - 1);
  return part.frameAnchors?.[i] ?? part.anchor;
}

/** Render one frame of a part to an indexed buffer via a role→index resolver. */
export function stampToBuffer(
  part: PartDef,
  frame: number,
  idx: (role: Role, shade: number) => number,
): PixelBuffer {
  const rows = part.frames[Math.min(frame, part.frames.length - 1)];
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
