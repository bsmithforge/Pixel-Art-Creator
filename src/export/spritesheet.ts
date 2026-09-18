// Character spritesheet export: one PNG holding EVERY animation × facing of a
// character (one row each, in a fixed order, rows padded to the longest
// animation) plus an atlas JSON with per-frame rects and an animations index.
// A character is one thing — there is no "side only" export.

import { zipSync } from "fflate";
import { PixelBuffer } from "../core/pixelbuffer";
import type { Palette } from "../core/palette";
import type { Generator, GenParams, LayerResult } from "../core/gen/types";
import type { StyleProfile } from "../core/style/profile";
import type { RigAnimationId } from "../core/gen/sprite/rig";
import { FACINGS, type Facing } from "../core/gen/sprite/facing";
import { bufferToPngBlob, downloadBlob } from "./png";

/** Fixed row order: animation-major, facing-minor. Listed here (not imported
 *  from the rig) so the sheet layout is a contract of the export, not a
 *  side effect of rig table order. */
export const SHEET_ANIMATIONS = ["idle", "walk", "run", "jump"] as const satisfies readonly RigAnimationId[];
export const SHEET_FACINGS = FACINGS;

export interface SheetRow {
  animation: string;
  facing: string;
  frames: LayerResult[];
}

export interface SheetAtlasFrame {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: string;
  animation: { id: string; key: string; label: string; ms: number; loop: boolean };
}

export interface SheetAtlas {
  image: string;
  cellWidth: number;
  cellHeight: number;
  columns: number;
  rows: number;
  frames: SheetAtlasFrame[];
  animations: { id: string; facing: string; row: number; frames: string[]; loop: boolean; ms: number[]; durationMs: number }[];
}

/** Render every animation × facing of one character, in sheet order.
 *  `params` are character params (fidelity, frames-per-cycle); facing and
 *  animation are supplied here, never by the caller. */
export function characterRows(gen: Generator, seed: string, params: GenParams, style: StyleProfile): SheetRow[] {
  const rows: SheetRow[] = [];
  for (const animation of SHEET_ANIMATIONS) {
    for (const facing of SHEET_FACINGS) {
      const res = gen.generate(seed, { ...params, facing, animation }, style);
      rows.push({ animation, facing, frames: res.layers ?? [{ name: animation, buffer: res.composed }] });
    }
  }
  return rows;
}

/** Sheet frame names are unique across rows: `walk-front-01-contact-L`. */
export function sheetFrameName(row: SheetRow, frame: LayerResult, index: number): string {
  const a = frame.animation;
  return a
    ? `${a.id}-${row.facing}-${String(index + 1).padStart(2, "0")}-${a.key}`
    : `${row.facing}-${frame.name}`;
}

/** Pure sheet packing + atlas, kept DOM-free so the layout is testable. */
export function buildSheetAtlas(rows: SheetRow[], scale = 1): { sheet: PixelBuffer; atlas: SheetAtlas } {
  const first = rows[0]?.frames[0]?.buffer;
  const cw = first?.width ?? 0;
  const ch = first?.height ?? 0;
  const columns = rows.reduce((m, r) => Math.max(m, r.frames.length), 0);
  const sheet = new PixelBuffer(cw * columns, ch * rows.length);
  const frames: SheetAtlasFrame[] = [];
  const animations: SheetAtlas["animations"] = [];
  rows.forEach((row, r) => {
    const names: string[] = [];
    const ms: number[] = [];
    row.frames.forEach((frame, i) => {
      sheet.blit(frame.buffer, i * cw, r * ch);
      const name = sheetFrameName(row, frame, i);
      names.push(name);
      const animation = frame.animation ?? { id: row.animation, key: frame.name, label: frame.name, ms: 100, loop: true };
      ms.push(animation.ms);
      frames.push({ name, x: i * cw * scale, y: r * ch * scale, w: cw * scale, h: ch * scale, facing: row.facing, animation });
    });
    animations.push({
      id: row.animation, facing: row.facing, row: r, frames: names,
      loop: row.frames[0]?.animation?.loop ?? true, ms, durationMs: ms.reduce((a, b) => a + b, 0),
    });
  });
  return {
    sheet,
    atlas: { image: "sheet.png", cellWidth: cw * scale, cellHeight: ch * scale, columns, rows: rows.length, frames, animations },
  };
}

/** Browser-only: PNG + atlas zipped together. */
export async function downloadSheetZip(baseName: string, rows: SheetRow[], palette: Palette, scale = 1): Promise<void> {
  const { sheet, atlas } = buildSheetAtlas(rows, scale);
  const pngBlob = await bufferToPngBlob(sheet, palette, scale);
  const files = {
    [`${baseName}/sheet.png`]: new Uint8Array(await pngBlob.arrayBuffer()),
    [`${baseName}/atlas.json`]: new TextEncoder().encode(JSON.stringify(atlas, null, 2)),
  };
  downloadBlob(new Blob([zipSync(files)], { type: "application/zip" }), `${baseName}-sheet.zip`);
}

export type { Facing };
