// Parts: pixel stamps authored as text grids against palette ROLES, one view
// per supported facing. Recoloring is choosing which ramp a role resolves to —
// lossless by construction (vs LPC's tolerance-matched palette swap).

import { PixelBuffer } from "../../pixelbuffer";
import type { Role } from "../../style/profile";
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
