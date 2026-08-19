// 47-blob autotile mask math (docs/terrain-craft.md §1).
//
// Eight neighbour bits, clockwise from north. A diagonal only counts when both
// of its adjacent cardinals are set — "the NE corner only matters if N and E
// are both filled" — which collapses the 256 raw neighbourhoods onto exactly 47
// distinct tiles. Nothing here is hardcoded to 47: the set is derived, and the
// test suite asserts the count so a convention change can't silently pass.

export const N = 1;
export const NE = 2;
export const E = 4;
export const SE = 8;
export const S = 16;
export const SW = 32;
export const W = 64;
export const NW = 128;

/** Bit weights, in the order engines usually document them. */
export const BITS = { N, NE, E, SE, S, SW, W, NW } as const;

export const CARDINALS = [N, E, S, W] as const;

/** Diagonal bit → the two cardinals that gate it. */
const GATES: readonly [number, number, number][] = [
  [NE, N, E],
  [SE, S, E],
  [SW, S, W],
  [NW, N, W],
];

/** Drop diagonals whose adjacent cardinals aren't both present. Idempotent. */
export function canonical(mask: number): number {
  let m = mask & 255;
  for (const [diag, a, b] of GATES) {
    if (!(m & a) || !(m & b)) m &= ~diag;
  }
  return m & 255;
}

/** Set every diagonal implied by its cardinals — the Wang-16 reading. */
export function fillDiagonals(mask: number): number {
  let m = mask & 255;
  for (const [diag, a, b] of GATES) {
    if (m & a && m & b) m |= diag;
  }
  return m & 255;
}

/** The 47 canonical masks, ascending — the tileset's layout order. */
export const BLOB_MASKS: readonly number[] = (() => {
  const set = new Set<number>();
  for (let m = 0; m < 256; m++) set.add(canonical(m));
  return Object.freeze([...set].sort((a, b) => a - b));
})();

/** Standard sheet shape: 47 tiles + 1 deliberately blank cell. */
export const SHEET_COLUMNS = 8;
export const SHEET_ROWS = 6;

/**
 * Transparent gutter between tiles. Without it a sheet of same-material tiles
 * is unreadable — the tiles merge and the edging reads as a maze rather than as
 * 47 separate cells. Tiled and Godot both import spacing natively, and the
 * value is declared in tileset.json, so this costs nothing downstream.
 */
export const SHEET_SPACING = 1;

/** Cells per variant block, blank 48th included. */
export const TILES_PER_BLOCK = SHEET_COLUMNS * SHEET_ROWS;

/**
 * Position of a tile on the sheet. Variant blocks are padded to a whole 8 × 6
 * block so every variant starts on a block boundary and each block reads as a
 * complete tileset on its own.
 */
export function sheetIndex(blobIndex: number, variant = 0): number {
  return variant * TILES_PER_BLOCK + blobIndex;
}

const INDEX_BY_MASK = new Map<number, number>(BLOB_MASKS.map((m, i) => [m, i]));

/** Tile index for any raw neighbourhood; canonicalises first. */
export function tileIndexFor(mask: number): number {
  const idx = INDEX_BY_MASK.get(canonical(mask));
  // Unreachable by construction — BLOB_MASKS is the image of canonical().
  if (idx === undefined) throw new Error(`no tile for mask ${mask}`);
  return idx;
}

export function sheetCell(index: number): { col: number; row: number } {
  return { col: index % SHEET_COLUMNS, row: Math.floor(index / SHEET_COLUMNS) };
}

/**
 * The 16-tile Wang subset: cardinal-only neighbourhoods with their implied
 * diagonals filled in. Ordered by the conventional 4-bit key (N=1,E=2,S=4,W=8)
 * so engines expecting a 4×4 edge-matched sheet can index it directly.
 */
export const WANG16: readonly { key: number; mask: number }[] = Object.freeze(
  Array.from({ length: 16 }, (_, key) => {
    const cardinals =
      (key & 1 ? N : 0) | (key & 2 ? E : 0) | (key & 4 ? S : 0) | (key & 8 ? W : 0);
    return { key, mask: fillDiagonals(cardinals) };
  }),
);

/** Which sides a tile must decorate: the cardinals the mask leaves open. */
export function openSides(mask: number): { n: boolean; e: boolean; s: boolean; w: boolean } {
  return { n: !(mask & N), e: !(mask & E), s: !(mask & S), w: !(mask & W) };
}

/**
 * Corner classification, the reason the 47-set beats the 16-set:
 * "outer" — both adjacent cardinals open, so the blob rounds off here;
 * "inner" — both cardinals closed but the diagonal is open, so the corner
 * needs a notch; "flat" — everything else.
 */
export type CornerKind = "outer" | "inner" | "flat";

export function cornerKind(mask: number, diag: number): CornerKind {
  const gate = GATES.find(([d]) => d === diag);
  if (!gate) throw new Error(`not a diagonal bit: ${diag}`);
  const [, a, b] = gate;
  const hasA = (mask & a) !== 0;
  const hasB = (mask & b) !== 0;
  if (!hasA && !hasB) return "outer";
  if (hasA && hasB && !(mask & diag)) return "inner";
  return "flat";
}

/** Neighbour offsets per bit, for building masks from a grid. */
export const NEIGHBOUR_OFFSETS: readonly { bit: number; dx: number; dy: number }[] = [
  { bit: N, dx: 0, dy: -1 },
  { bit: NE, dx: 1, dy: -1 },
  { bit: E, dx: 1, dy: 0 },
  { bit: SE, dx: 1, dy: 1 },
  { bit: S, dx: 0, dy: 1 },
  { bit: SW, dx: -1, dy: 1 },
  { bit: W, dx: -1, dy: 0 },
  { bit: NW, dx: -1, dy: -1 },
];

/** Build the canonical mask for a cell from a solidity predicate. */
export function maskAt(x: number, y: number, solid: (x: number, y: number) => boolean): number {
  let m = 0;
  for (const { bit, dx, dy } of NEIGHBOUR_OFFSETS) {
    if (solid(x + dx, y + dy)) m |= bit;
  }
  return canonical(m);
}
