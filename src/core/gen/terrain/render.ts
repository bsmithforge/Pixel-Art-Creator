// Tile rendering: interior texture + mask-driven edge decoration.
//
// The invariant that makes autotiling work (docs/terrain-craft.md §1): the
// interior is computed ONCE, mask-independently, on a torus. Per-tile work is
// only ever decoration of the sides a mask leaves open, confined to a bounded
// band. Two compatible tiles therefore meet on identical field samples, so any
// arrangement joins pixel-perfectly — asserted in the tests, not hoped for.
//
// The art rule that makes it look like terrain rather than noise: interiors
// live in a narrow shade window (see `shadeWindow`) and the darkest shade is
// spent only on edges. Quiet interiors are also what stop a repeated tile from
// announcing the grid.

import { PixelBuffer } from "../../pixelbuffer";
import type { Palette } from "../../palette";
import { Rng } from "../../rng";
import { ditherPick } from "../../style/passes";
import type { Role, StyleProfile } from "../../style/profile";
import { cornerKind, NE, NW, openSides, SE, SW } from "./mask";
import { ACCENT_SHAPES, lookOf, type AccentSpec, type Look, type MaterialDef, type Perspective } from "./materials";
import { bandToShade, makeTorusFbm2, materialBands, scatterPoints, shadeWindow, type Tier } from "./texture";

export interface TileCtx {
  size: number;
  tier: Tier;
  perspective: Perspective;
  material: MaterialDef;
  palette: Palette;
  style: StyleProfile;
  seed: string;
}

export interface Accent {
  x: number;
  y: number;
  index: number;
  shape: AccentSpec["shape"];
}

/** Everything that depends on neither the neighbour mask nor the variant. */
export interface TilePrecompute {
  look: Look;
  /** Body colour index per pixel, size × size. */
  body: Int32Array;
  /** Lip depth per column, periodic in x. Empty when the look has no lip. */
  lipDepth: number[];
  /** How deep from any edge decoration may reach — the core starts inside this. */
  inset: number;
  /** Interior shade window, shared by every variant. */
  window: [number, number];
}

const rampFor = (ctx: TileCtx, role: Role): string => ctx.style.roles[role];

export function precompute(ctx: TileCtx): TilePrecompute {
  const { size, tier, material, palette, seed } = ctx;
  const look = lookOf(material, ctx.perspective);

  const bodyRamp = rampFor(ctx, look.bodyRole);
  const window = shadeWindow(look.bodyShade01, tier, palette.rampLength(bodyRamp));
  const bands = materialBands(`${seed}/body/${material.id}/${ctx.perspective}`, size, tier, {
    cycles: material.cycles,
    octaves: material.octaves,
    base01: 0.5,
    flatness: material.flatness,
  });
  const body = new Int32Array(size * size);
  for (let i = 0; i < body.length; i++) {
    body[i] = palette.index(bodyRamp, bandToShade(bands[i], tier, window));
  }

  // The lip boundary must be periodic in x or lipped neighbours would step at
  // the seam. One row of the torus field is exactly that, and reusing the 2D
  // field keeps a single periodicity guarantee instead of two.
  const lipDepth: number[] = [];
  if (ctx.perspective === "side" && look.lipFrac > 0) {
    const base = Math.max(3, Math.round(look.lipFrac * size));
    const row = makeTorusFbm2(`${seed}/lip/${material.id}`, {
      period: size,
      cycles: Math.max(2, Math.round(size / 6)),
      octaves: 2,
      H: 1,
    });
    const swing = tier.id === "8bit" ? 2 : 3.2;
    for (let x = 0; x < size; x++) {
      lipDepth.push(Math.max(2, base + Math.round((row(x, 0) - 0.5) * swing)));
    }
  }

  // +1 because hanging blades reach one pixel below the deepest lip column.
  const lipMax = lipDepth.length ? Math.max(...lipDepth) + 1 : 0;
  return { look, body, lipDepth, window, inset: Math.max(1 + tier.bevel, lipMax) };
}

/**
 * One variant's surface: its own interior texture plus its own accents.
 *
 * A seam only ever sees the outermost 1px ring, so variants are free to differ
 * anywhere inside it. Variant 0 is the shared field verbatim; later variants
 * re-roll the interior and have the shared ring stamped back over the border.
 * That is what keeps any variant interchangeable with any other while still
 * breaking up the repeated-tile lattice — including for busy materials like
 * stone, where varying accents alone was not enough.
 */
export function variantSurface(
  ctx: TileCtx,
  pre: TilePrecompute,
  variant: number,
): { body: Int32Array; accents: Accent[] } {
  return { body: variantBody(ctx, pre, variant), accents: variantAccents(ctx, pre, variant) };
}

function variantBody(ctx: TileCtx, pre: TilePrecompute, variant: number): Int32Array {
  const { size, tier, material, palette } = ctx;
  if (variant === 0) return pre.body;

  const bodyRamp = rampFor(ctx, pre.look.bodyRole);
  const bands = materialBands(
    `${ctx.seed}/body/${material.id}/${ctx.perspective}/v${variant}`,
    size,
    tier,
    { cycles: material.cycles, octaves: material.octaves, base01: 0.5, flatness: material.flatness },
  );
  const body = new Int32Array(size * size);
  for (let i = 0; i < body.length; i++) {
    body[i] = palette.index(bodyRamp, bandToShade(bands[i], tier, pre.window));
  }
  // Stamp the shared ring back over the border — the seam contract.
  for (let i = 0; i < size; i++) {
    for (const j of [0, size - 1]) {
      body[j * size + i] = pre.body[j * size + i];
      body[i * size + j] = pre.body[i * size + j];
    }
  }
  return body;
}

function variantAccents(ctx: TileCtx, pre: TilePrecompute, variant: number): Accent[] {
  const { size, tier, material, palette, seed } = ctx;
  const spec = pre.look.accent;
  if (!spec) return [];

  const accentRamp = rampFor(ctx, spec.role ?? pre.look.bodyRole);
  const index = palette.index(accentRamp, pre.window[1] + spec.offset);
  const shape = ACCENT_SHAPES[spec.shape];
  const w = Math.max(...shape.map(([dx]) => dx)) + 1;
  const h = Math.max(...shape.map(([, dy]) => dy)) + 1;
  const count = tier.id === "8bit" ? Math.min(1, spec.count) : spec.count;

  const rng = new Rng(`${seed}/accent/${material.id}/${ctx.perspective}/v${variant}`);
  const bounds = { x0: 1, y0: 1, x1: size - 1 - w, y1: size - 1 - h };
  return scatterPoints(rng, bounds, count, Math.max(4, Math.floor(size / 2))).map((p) => ({
    x: p.x,
    y: p.y,
    index,
    shape: spec.shape,
  }));
}

/** Render one tile for a canonical neighbour mask and a variant's accents. */
export function renderTile(
  mask: number,
  pre: TilePrecompute,
  ctx: TileCtx,
  surface: { body: Int32Array; accents: readonly Accent[] } = { body: pre.body, accents: [] },
): PixelBuffer {
  const { size } = ctx;
  const buf = new PixelBuffer(size, size);
  const { body, accents } = surface;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) buf.set(x, y, body[y * size + x]);
  }

  // Accents are pre-bounded to sit wholly inside the tile — no wrapping.
  for (const a of accents) {
    for (const [dx, dy] of ACCENT_SHAPES[a.shape]) buf.set(a.x + dx, a.y + dy, a.index);
  }

  const open = openSides(mask);
  if (ctx.perspective === "side") decorateSide(buf, open, pre, ctx);
  else decorateTopDown(buf, mask, open, pre, ctx);

  return buf;
}

function decorateTopDown(
  buf: PixelBuffer,
  mask: number,
  open: ReturnType<typeof openSides>,
  pre: TilePrecompute,
  ctx: TileCtx,
): void {
  const { size, tier, palette } = ctx;
  const edgeRamp = rampFor(ctx, pre.look.edgeRole ?? pre.look.bodyRole);
  const edge = palette.index(edgeRamp, 0);
  const lit = palette.index(edgeRamp, Math.min(palette.rampLength(edgeRamp) - 1, 3));

  // A single dark pixel on every open side — an edge, not an outline. A second
  // darkened row inward was tried and read as a heavy frame around each blob;
  // one pixel defines the silhouette and lets the material stay the subject.
  for (let i = 0; i < size; i++) {
    if (open.n) buf.set(i, 0, edge);
    if (open.s) buf.set(i, size - 1, edge);
    if (open.w) buf.set(0, i, edge);
    if (open.e) buf.set(size - 1, i, edge);
  }

  // 16-bit spends one lit row just under a northern edge — the sunlit lip that
  // stops top-down grass reading as a flat cutout.
  if (tier.id === "16bit" && open.n) {
    for (let x = open.w ? 1 : 0; x < (open.e ? size - 1 : size); x++) buf.set(x, 1, lit);
  }

  const corners: [number, number, number][] = [
    [NW, 0, 0],
    [NE, size - 1, 0],
    [SE, size - 1, size - 1],
    [SW, 0, size - 1],
  ];
  for (const [diag, cx, cy] of corners) {
    const kind = cornerKind(mask, diag);
    // Round convex corners off so blobs don't read as squares; notch concave
    // ones — that notch is what makes 47 tiles worth more than 16.
    if (kind === "outer") {
      buf.set(cx, cy, 0);
    } else if (kind === "inner") {
      buf.set(cx, cy, edge);
    }
  }
}

function decorateSide(
  buf: PixelBuffer,
  open: ReturnType<typeof openSides>,
  pre: TilePrecompute,
  ctx: TileCtx,
): void {
  const { size, tier, palette, style } = ctx;
  const look = pre.look;
  const bodyRamp = rampFor(ctx, look.bodyRole);
  const dark = palette.index(bodyRamp, 0);

  // Grass lip: only where the surface is actually exposed, so a run of ground
  // grows its lip and stops exactly where the run stops.
  if (open.n && pre.lipDepth.length) {
    const capRamp = rampFor(ctx, look.capRole ?? look.bodyRole);
    const capLen = palette.rampLength(capRamp);
    const capLight = palette.index(capRamp, capLen - 1);
    const capMid = palette.index(capRamp, Math.max(1, capLen - 2));
    const capDark = palette.index(capRamp, Math.max(0, capLen - 3));
    const capRoot = palette.index(capRamp, 0);
    for (let x = 0; x < size; x++) {
      const depth = pre.lipDepth[x];
      for (let y = 0; y < depth; y++) {
        let c = capMid;
        if (y === 0) c = capLight; // 1px lit cap along the very top
        else if (y === 1) c = capMid;
        else if (y >= depth - 2) {
          // Two-row root band into the body: dithered in 16-bit, hard in 8-bit,
          // so the grass "sits into" the soil instead of floating on it.
          c = tier.dither && ditherPick(style.dither, x, y, 0.5) === 1 ? capRoot : capDark;
        } else c = capDark;
        buf.set(x, y, c);
      }
      // A blade hanging one pixel below the root, on a periodic subset of
      // columns — breaks the ruler-straight boundary the first pass had.
      if ((x + (pre.lipDepth[x] % 2)) % 3 === 0) buf.set(x, depth, capRoot);
    }
  } else if (open.n) {
    const light = palette.index(bodyRamp, palette.rampLength(bodyRamp) - 1);
    for (let x = 0; x < size; x++) buf.set(x, 0, light);
  }

  // Symmetric overhead light (docs §3.4) so tiles mirror safely: both vertical
  // faces get the same rim, and an exposed base reads as solid mass.
  for (let y = 0; y < size; y++) {
    if (open.w) buf.set(0, y, dark);
    if (open.e) buf.set(size - 1, y, dark);
  }
  if (open.s) for (let x = 0; x < size; x++) buf.set(x, size - 1, dark);

  if (tier.bevel > 0) {
    const bevel = palette.index(bodyRamp, palette.rampLength(bodyRamp) - 1);
    const from = open.n && pre.lipDepth.length ? Math.max(...pre.lipDepth) + 1 : 1;
    for (let y = from; y < size - 1; y++) {
      if (open.w) buf.set(1, y, bevel);
      if (open.e) buf.set(size - 2, y, bevel);
    }
  }

  // Chamfer the exposed top corners of a ledge — square tops read as blocks.
  if (open.n && open.w) buf.set(0, 0, 0);
  if (open.n && open.e) buf.set(size - 1, 0, 0);
}
