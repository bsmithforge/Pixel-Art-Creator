// Terrain tileset generator: a full 47-tile blob autotile set in N variants,
// plus the 16-tile Wang subset (docs/terrain-craft.md).
//
// Variants exist because a single image per mask makes large areas of terrain
// repeat identically — the tile grid announces itself as wallpaper. Variants
// re-roll the tile interior but share the 1px border ring, which is all a seam
// ever sees, so any variant of any mask still joins any other pixel-perfectly.

import { PixelBuffer } from "../../pixelbuffer";
import { paletteOf, type StyleProfile } from "../../style/profile";
import { num, str, type GenParams, type Generator, type LayerResult } from "../types";
import {
  BLOB_MASKS,
  sheetCell,
  sheetIndex,
  SHEET_COLUMNS,
  SHEET_ROWS,
  SHEET_SPACING,
  tileIndexFor,
  WANG16,
} from "./mask";
import { getMaterial, MATERIALS, type Perspective } from "./materials";
import { precompute, renderTile, variantSurface, type TileCtx } from "./render";
import { TIERS, type TierId } from "./texture";

const TILE_SIZES = [8, 16, 24, 32] as const;
const MAX_VARIANTS = 4;

export interface TilesetBuild {
  ctx: TileCtx;
  variants: number;
  /** tiles[variant][blobIndex] — blobIndex matches BLOB_MASKS. */
  tiles: PixelBuffer[][];
  sheet: PixelBuffer;
  wang: PixelBuffer;
}

/** Build every tile once; the sheet and subset are views of these. */
export function buildTileset(seed: string, params: GenParams, style: StyleProfile): TilesetBuild {
  const size = pickTileSize(num(params.tileSize, 16));
  const tier = TIERS[str(params.tier, "16bit") as TierId] ?? TIERS["16bit"];
  const perspective = (str(params.perspective, "topdown") === "side" ? "side" : "topdown") as Perspective;
  const variants = Math.max(1, Math.min(MAX_VARIANTS, Math.round(num(params.variants, 3))));
  const base = getMaterial(str(params.material, "grass"));
  const material = {
    ...base,
    cycles: Math.max(1, Math.round(base.cycles * num(params.coarseness, 1))),
    flatness: Math.min(0.92, Math.max(0.3, base.flatness + num(params.flatness, 0))),
  };

  const ctx: TileCtx = { size, tier, perspective, material, palette: paletteOf(style), style, seed };
  const pre = precompute(ctx);
  const tiles = Array.from({ length: variants }, (_, v) => {
    const surface = variantSurface(ctx, pre, v);
    return BLOB_MASKS.map((mask) => renderTile(mask, pre, ctx, surface));
  });

  return { ctx, variants, tiles, sheet: layOutSheet(tiles, size), wang: layOutWang(tiles[0], size) };
}

function pickTileSize(requested: number): number {
  return TILE_SIZES.includes(requested as (typeof TILE_SIZES)[number]) ? requested : 16;
}

/** Pixel pitch between tile origins, including the gutter. */
const pitch = (size: number): number => size + SHEET_SPACING;

/**
 * One 8 × 6 block per variant, stacked vertically, each in ascending canonical
 * mask order with a blank 48th cell — so a single block is a complete, readable
 * tileset and variant v starts on a clean block boundary.
 */
function layOutSheet(tiles: PixelBuffer[][], size: number): PixelBuffer {
  const p = pitch(size);
  const sheet = new PixelBuffer(
    SHEET_COLUMNS * p - SHEET_SPACING,
    SHEET_ROWS * tiles.length * p - SHEET_SPACING,
  );
  tiles.forEach((block, variant) => {
    block.forEach((tile, blobIndex) => {
      const { col, row } = sheetCell(sheetIndex(blobIndex, variant));
      sheet.blit(tile, col * p, row * p);
    });
  });
  return sheet;
}

/** 4 × 4 grid keyed by the conventional cardinal nibble; first variant only. */
function layOutWang(tiles: PixelBuffer[], size: number): PixelBuffer {
  const p = pitch(size);
  const sheet = new PixelBuffer(4 * p - SHEET_SPACING, 4 * p - SHEET_SPACING);
  WANG16.forEach(({ key, mask }) => {
    sheet.blit(tiles[tileIndexFor(mask)], (key % 4) * p, Math.floor(key / 4) * p);
  });
  return sheet;
}

export const terrainTileset: Generator = {
  id: "terrain-tileset",
  name: "Terrain Tileset",
  category: "terrain",
  schema: [
    {
      key: "material",
      label: "Material",
      type: "enum",
      options: MATERIALS.map((m) => ({ value: m.id, label: m.name })),
      default: "grass",
    },
    {
      key: "perspective",
      label: "Perspective",
      type: "enum",
      options: [
        { value: "topdown", label: "Top-down (Zelda-like)" },
        { value: "side", label: "Side view (platformer)" },
      ],
      default: "topdown",
    },
    {
      key: "tier",
      label: "Fidelity",
      type: "enum",
      options: [
        { value: "8bit", label: "8-bit (NES-like)" },
        { value: "16bit", label: "16-bit (SNES-like)" },
      ],
      default: "16bit",
    },
    {
      key: "tileSize",
      label: "Tile size",
      type: "enum",
      options: TILE_SIZES.map((s) => ({ value: String(s), label: `${s} × ${s}` })),
      default: "16",
    },
    { key: "variants", label: "Variants per tile", type: "int", min: 1, max: MAX_VARIANTS, default: 3 },
    { key: "coarseness", label: "Texture coarseness", type: "float", min: 0.5, max: 2, step: 0.05, default: 1 },
    { key: "flatness", label: "Extra flatness", type: "float", min: -0.2, max: 0.2, step: 0.01, default: 0 },
  ],
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const built = buildTileset(seed, params, style);
    const layers: LayerResult[] = [
      { name: "tileset", buffer: built.sheet },
      { name: "wang16", buffer: built.wang },
    ];
    return { width: built.sheet.width, height: built.sheet.height, composed: built.sheet, layers };
  },
};
