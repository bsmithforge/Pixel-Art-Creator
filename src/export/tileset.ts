// Tileset export: the sheet PNGs plus a JSON sidecar that spells out our
// layout and mask convention, so no engine has to reverse-engineer the grid.
//
// Follows the layers.json pattern from zip.ts — sortable PNGs + one versioned
// metadata file. Consumable by Tiled (Wang/terrain sets), Godot 4 ("Match
// Corners and Sides" peering bits), Unity Rule Tiles and Phaser.

import { zipSync } from "fflate";
import type { GenParams, LayerResult } from "../core/gen/types";
import type { Palette } from "../core/palette";
import type { PixelBuffer } from "../core/pixelbuffer";
import {
  BITS,
  BLOB_MASKS,
  sheetCell,
  sheetIndex,
  SHEET_COLUMNS,
  SHEET_ROWS,
  SHEET_SPACING,
  tileIndexFor,
  WANG16,
} from "../core/gen/terrain/mask";
import { bufferToPngBlob, downloadBlob, slug } from "./png";

export interface TilesetMetaInput {
  tileSize: number;
  variants: number;
  material: string;
  perspective: string;
  tier: string;
  seed: string;
}

/** The mask→tile contract, built from the same source of truth the renderer uses. */
export function tilesetMeta(input: TilesetMetaInput): object {
  const { tileSize } = input;
  return {
    v: 1,
    generator: "terrain-tileset",
    seed: input.seed,
    material: input.material,
    perspective: input.perspective,
    tier: input.tier,
    tileSize,
    variants: input.variants,
    sheet: {
      file: "tileset.png",
      columns: SHEET_COLUMNS,
      rows: SHEET_ROWS * input.variants,
      tileCount: BLOB_MASKS.length * input.variants,
      margin: 0,
      spacing: SHEET_SPACING,
    },
    /** Neighbour bit weights, clockwise from north. */
    bits: BITS,
    /**
     * A diagonal bit counts only when both adjacent cardinals are set; apply
     * this before looking a mask up in maskToIndex.
     */
    diagonalGating: "diagonal requires both adjacent cardinals",
    tiles: BLOB_MASKS.flatMap((mask, blobIndex) =>
      Array.from({ length: input.variants }, (_, variant) => {
        const index = sheetIndex(blobIndex, variant);
        const { col, row } = sheetCell(index);
        const pitch = tileSize + SHEET_SPACING;
        return { index, mask, variant, col, row, x: col * pitch, y: row * pitch };
      }),
    ),
    /**
     * Every canonical mask maps to a LIST of interchangeable tiles — pick one
     * at random per cell to stop large areas reading as wallpaper.
     */
    maskToIndices: Object.fromEntries(
      BLOB_MASKS.map((mask, blobIndex) => [
        mask,
        Array.from({ length: input.variants }, (_, v) => sheetIndex(blobIndex, v)),
      ]),
    ),
    wang16: {
      file: "wang16.png",
      columns: 4,
      rows: 4,
      spacing: SHEET_SPACING,
      /** key = N|E<<1|S<<2|W<<3; blobIndex points back into the 47-set. */
      tiles: WANG16.map(({ key, mask }) => ({
        key,
        mask,
        blobIndex: tileIndexFor(mask),
        col: key % 4,
        row: Math.floor(key / 4),
      })),
    },
  };
}

async function pngBytes(buf: PixelBuffer, palette: Palette, scale: number): Promise<Uint8Array> {
  const blob = await bufferToPngBlob(buf, palette, scale);
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Exports the layers the generator already produced rather than re-running it,
 * so the zip is guaranteed to be exactly what the preview showed.
 */
export async function downloadTilesetZip(
  baseName: string,
  layers: LayerResult[],
  seed: string,
  params: GenParams,
  palette: Palette,
  scale = 1,
): Promise<void> {
  const layer = (name: string): PixelBuffer | undefined => layers.find((l) => l.name === name)?.buffer;
  const tileset = layer("tileset");
  const wang16 = layer("wang16");
  if (!tileset || !wang16) return;

  const meta: TilesetMetaInput = {
    seed,
    tileSize: Number(params.tileSize) || 16,
    variants: Number(params.variants) || 1,
    material: String(params.material ?? "grass"),
    perspective: String(params.perspective ?? "topdown"),
    tier: String(params.tier ?? "16bit"),
  };

  const dir = slug(baseName);
  const files: Record<string, Uint8Array> = {
    [`${dir}/tileset.png`]: await pngBytes(tileset, palette, scale),
    [`${dir}/wang16.png`]: await pngBytes(wang16, palette, scale),
    // Coordinates in the JSON describe the PNGs as exported, so an engine can
    // import them without knowing about our 1×/2×/4× option.
    [`${dir}/tileset.json`]: new TextEncoder().encode(
      JSON.stringify(
        { ...tilesetMeta({ ...meta, tileSize: meta.tileSize * scale }), scale, sourceTileSize: meta.tileSize },
        null,
        2,
      ),
    ),
  };
  downloadBlob(new Blob([zipSync(files)], { type: "application/zip" }), `${dir}-tileset.zip`);
}
