// Material texturing for tiles (docs/terrain-craft.md §2–3).
//
// Two things make this different from "sample noise, quantise, done":
//
// 1. The field is **toroidally periodic at the tile size**. Autotiling lets any
//    compatible tile sit beside any other, so a fully-interior tile must tile
//    with itself — a non-periodic field would seam. `noise.ts` gives x-periodic
//    noise (a cylinder); tiles need a torus, so the lattice wraps on both axes.
// 2. Shade bands are cut at **quantiles of the tile's own values**, not at fixed
//    thresholds. fBm's distribution shifts with octave count and warp; quantiles
//    mean "60% of this tile is flat base shade" is exactly true whatever the
//    field is doing, which is what makes the negative-space rule hold.
//
// The small lattice helpers below are deliberately local rather than exported
// from the shared `noise.ts`: this module needs both-axis wrapping, and
// `src/core/*` is shared ground with other sessions.

import { pcg, streamSeed } from "../../noise";
import { Rng } from "../../rng";

const PRIME_Y = 198491317; // Eiserloh's 2D fold prime, as in noise.ts

const hcell2 = (ix: number, iy: number, seed: number): number =>
  pcg(((ix + Math.imul(PRIME_Y, iy)) >>> 0) ^ seed);
const quintic = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (i: number, p: number): number => ((i % p) + p) % p;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const GX = [1, -1, 0, 0, 0.7071, 0.7071, -0.7071, -0.7071];
const GY = [0, 0, 1, -1, 0.7071, -0.7071, 0.7071, -0.7071];

/** Gradient noise on a torus: periodic in x AND y with period P cells. */
function torusGrad2(xr: number, yr: number, P: number, seed: number): number {
  const ix = Math.floor(xr);
  const iy = Math.floor(yr);
  const fx = xr - ix;
  const fy = yr - iy;
  const x0 = wrap(ix, P);
  const y0 = wrap(iy, P);
  const x1 = (x0 + 1) % P;
  const y1 = (y0 + 1) % P;
  const h00 = hcell2(x0, y0, seed) >>> 29;
  const h10 = hcell2(x1, y0, seed) >>> 29;
  const h01 = hcell2(x0, y1, seed) >>> 29;
  const h11 = hcell2(x1, y1, seed) >>> 29;
  const d00 = GX[h00] * fx + GY[h00] * fy;
  const d10 = GX[h10] * (fx - 1) + GY[h10] * fy;
  const d01 = GX[h01] * fx + GY[h01] * (fy - 1);
  const d11 = GX[h11] * (fx - 1) + GY[h11] * (fy - 1);
  const ux = quintic(fx);
  const uy = quintic(fy);
  const a = d00 + (d10 - d00) * ux;
  const b = d01 + (d11 - d01) * ux;
  return clamp01(0.5 + (a + (b - a) * uy) * 0.7071);
}

export interface TorusFbmOptions {
  /** Pixel period on both axes — the tile size. */
  period: number;
  /** Integer base lattice cycles across the period. */
  cycles: number;
  octaves?: number;
  /** Hurst exponent; gain = 2^-H. */
  H?: number;
}

/** fBm on a torus. Octave periods double, so periodicity survives every octave. */
export function makeTorusFbm2(
  seedStr: string,
  opts: TorusFbmOptions,
): (x: number, y: number) => number {
  const { period, cycles, octaves = 3, H = 0.9 } = opts;
  const gain = Math.pow(2, -H);
  const seeds = Array.from({ length: octaves }, (_, o) => streamSeed(seedStr, `to${o}`));
  return (x, y) => {
    let sum = 0;
    let max = 0;
    let a = 1;
    let P = cycles;
    for (let o = 0; o < octaves; o++) {
      sum += a * torusGrad2((x * P) / period, (y * P) / period, P, seeds[o]);
      max += a;
      P *= 2;
      a *= gain;
    }
    return sum / max;
  };
}

// ---- fidelity tiers --------------------------------------------------------

export type TierId = "8bit" | "16bit";

export interface Tier {
  id: TierId;
  /** Distinct shades a material may use. */
  shades: number;
  /** Field is sampled per block of this size — NES attribute-block chunk. */
  block: number;
  /** Minimum cluster edge, enforced morphologically. */
  minCluster: number;
  dither: boolean;
  /** Extra bevel row on lit faces (side view). */
  bevel: number;
  /** Accent stamps per tile. */
  accents: number;
}

export const TIERS: Record<TierId, Tier> = {
  "8bit": { id: "8bit", shades: 3, block: 2, minCluster: 2, dither: false, bevel: 0, accents: 2 },
  "16bit": { id: "16bit", shades: 4, block: 1, minCluster: 2, dither: true, bevel: 1, accents: 4 },
};

/**
 * The interior shade window: where a material's texture lives inside its ramp.
 *
 * Shade 0 is deliberately excluded — it is reserved for edging, so interiors
 * stay quiet and detail concentrates at the silhouette. The window's *width* is
 * the tier's shade budget, which is what makes 8-bit read as 8-bit: a narrower
 * window is literally fewer distinct values on the tile.
 *
 * The budget is expressed as a range over the style's existing ramp rather than
 * resampling it to new colours — the palette is fixed by the active
 * StyleProfile, and minting per-tier colours would mean touching the shared
 * palette. `Palette.index` rounds and clamps.
 */
export function shadeWindow(bodyShade01: number, tier: Tier, rampLen: number): [number, number] {
  const top = rampLen - 1;
  const centre = bodyShade01 * top;
  const half = tier.id === "16bit" ? 1 : 0.5;
  const lo = Math.min(Math.max(centre - half, 1), top);
  const hi = Math.min(Math.max(centre + half, lo), top);
  return [lo, hi];
}

/** Band index → shade index inside the material's interior window. */
export function bandToShade(band: number, tier: Tier, window: [number, number]): number {
  const [lo, hi] = window;
  if (tier.shades <= 1) return (lo + hi) / 2;
  return lo + (band / (tier.shades - 1)) * (hi - lo);
}

// ---- quantisation & cluster hygiene ---------------------------------------

/**
 * Weights per shade band, dark → light: a flat majority band plus a falloff to
 * either side. `base01` places the majority band along the ramp, `flatness` is
 * its share (docs §3.2 wants 0.55–0.65).
 */
export function bandWeights(shades: number, base01: number, flatness: number): number[] {
  if (shades === 1) return [1];
  const baseBand = Math.round(base01 * (shades - 1));
  const falloff = new Array(shades).fill(0).map((_, i) => (i === baseBand ? 0 : 1 / (1 + Math.abs(i - baseBand))));
  const falloffSum = falloff.reduce((a, b) => a + b, 0);
  return falloff.map((f, i) => (i === baseBand ? flatness : (f / falloffSum) * (1 - flatness)));
}

/**
 * Cut `values` into bands at its own quantiles, so each band gets exactly its
 * weighted share of the tile. Distribution-independent by construction.
 */
export function quantizeByQuantiles(values: Float64Array, weights: readonly number[]): Uint8Array {
  const sorted = Float64Array.from(values).sort();
  const total = weights.reduce((a, b) => a + b, 0);
  const cuts: number[] = [];
  let acc = 0;
  for (let i = 0; i < weights.length - 1; i++) {
    acc += weights[i] / total;
    const at = Math.min(sorted.length - 1, Math.max(0, Math.round(acc * sorted.length) - 1));
    cuts.push(sorted[at]);
  }
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i++) {
    let band = 0;
    while (band < cuts.length && values[i] > cuts[band]) band++;
    out[i] = band;
  }
  return out;
}

const inSet = (set: Uint8Array, w: number, x: number, y: number, h: number): number =>
  set[wrap(y, h) * w + wrap(x, w)];

/** Toroidal erode/dilate with a k×k square element (origin at the top-left). */
function morph(
  set: Uint8Array,
  w: number,
  h: number,
  k: number,
  mode: "erode" | "dilate",
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(set.length);
  const o = Math.floor((k - 1) / 2);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let hit = mode === "erode" ? 1 : 0;
      for (let dy = 0; dy < k && (mode === "erode" ? hit : !hit); dy++) {
        for (let dx = 0; dx < k && (mode === "erode" ? hit : !hit); dx++) {
          const v = inSet(set, w, x + dx - o, y + dy - o, h);
          if (mode === "erode") hit = v ? hit : 0;
          else hit = v ? 1 : 0;
        }
      }
      out[y * w + x] = hit;
    }
  }
  return out;
}

/**
 * Kill orphan pixels and thin runs by opening then closing each band's
 * super-level set. Level sets are nested and open/close are monotonic, so the
 * bands stay properly ordered — no band can leapfrog another.
 */
export function enforceClusters(bands: Uint8Array, w: number, h: number, shades: number, k: number): Uint8Array {
  if (k <= 1) return bands;
  const out = new Uint8Array(bands.length);
  for (let level = 1; level < shades; level++) {
    let set = new Uint8Array(bands.length);
    for (let i = 0; i < bands.length; i++) set[i] = bands[i] >= level ? 1 : 0;
    set = morph(morph(set, w, h, k, "erode"), w, h, k, "dilate"); // open
    set = morph(morph(set, w, h, k, "dilate"), w, h, k, "erode"); // close
    for (let i = 0; i < set.length; i++) out[i] += set[i];
  }
  return out;
}

/** The full pipeline: torus field → block chunking → quantiles → clusters. */
export function materialBands(
  seedStr: string,
  size: number,
  tier: Tier,
  opts: { cycles: number; octaves?: number; H?: number; base01: number; flatness: number },
): Uint8Array {
  const field = makeTorusFbm2(seedStr, {
    period: size,
    cycles: opts.cycles,
    octaves: opts.octaves,
    H: opts.H,
  });
  const values = new Float64Array(size * size);
  const b = tier.block;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Block chunking keeps periodicity because size % block === 0 for every
      // offered tile size (8/16/24/32).
      values[y * size + x] = field(Math.floor(x / b) * b, Math.floor(y / b) * b);
    }
  }
  const bands = quantizeByQuantiles(values, bandWeights(tier.shades, opts.base01, opts.flatness));
  return enforceClusters(bands, size, size, tier.shades, tier.minCluster);
}

/**
 * Accent positions inside a rectangle, with a minimum separation — pebbles,
 * tufts, flowers. Rejection-sampled against a fixed budget so it terminates.
 *
 * Deliberately NOT toroidal: an accent that wrapped across the tile border
 * would have to be completed by its neighbour, which may be a different
 * variant. Keeping accents wholly inside the tile is what lets any variant sit
 * beside any other.
 */
export function scatterPoints(
  rng: Rng,
  bounds: { x0: number; y0: number; x1: number; y1: number },
  count: number,
  minDist: number,
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  if (bounds.x1 < bounds.x0 || bounds.y1 < bounds.y0) return pts;
  for (let attempt = 0; attempt < count * 16 && pts.length < count; attempt++) {
    const x = rng.int(bounds.x0, bounds.x1);
    const y = rng.int(bounds.y0, bounds.y1);
    const ok = pts.every((p) => {
      const dx = p.x - x;
      const dy = p.y - y;
      return dx * dx + dy * dy >= minDist * minDist;
    });
    if (ok) pts.push({ x, y });
  }
  return pts;
}
