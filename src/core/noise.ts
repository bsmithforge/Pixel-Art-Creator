// Noise core, research-backed:
// - PCG hashing (Jarzynski & Olano, JCGT 2020) with prime-folded 2D input and
//   top-24-bit float conversion — no axis artifacts, order-independent.
// - Gradient lattice noise with the C² quintic fade (value noise's extrema sit
//   on the lattice and read as axis-aligned blobs; gradient noise oscillates
//   between nodes).
// - Periodic (seamlessly tileable) fBm via lattice wrap-around: integer base
//   cycles across the loop width, period doubling per octave, octaves
//   decorrelated by hash *salt* (domain offsets would break periodicity).
// - Ridged multifractal with amplitude modulation (detail concentrates on
//   peaks, valleys stay smooth — Red Blob) and optional domain warping (IQ).

import { hash32 } from "./rng";

const PRIME_Y = 198491317; // Eiserloh's 2D fold prime

/** PCG hash — uint32 in, uint32 out, full avalanche. */
export function pcg(v: number): number {
  const state = (Math.imul(v, 747796405) + 2891336453) >>> 0;
  const word = Math.imul((state >>> ((state >>> 28) + 4)) ^ state, 277803737) >>> 0;
  return ((word >>> 22) ^ word) >>> 0;
}

/** Independent stream seed for a named feature of a string seed. */
export function streamSeed(seedStr: string, feature = ""): number {
  return pcg(hash32(seedStr) ^ pcg(hash32(feature)));
}

/** Top 24 bits → [0,1) (low hash bits are the weakest). */
const to01 = (h: number): number => (h >>> 8) / 16777216;

const hcell = (i: number, seed: number): number => pcg((i >>> 0) ^ seed);
const hcell2 = (ix: number, iy: number, seed: number): number =>
  pcg(((ix + Math.imul(PRIME_Y, iy)) >>> 0) ^ seed);

/** Deterministic per-cell uniform — for scatter placement (stars etc.). */
export function hash01(ix: number, iy: number, seed: number): number {
  return to01(hcell2(ix, iy, seed));
}

const quintic = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const mod = (i: number, p: number): number => ((i % p) + p) % p;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// 8 unit-ish gradient directions for 2D.
const GX = [1, -1, 0, 0, 0.7071, 0.7071, -0.7071, -0.7071];
const GY = [0, 0, 1, -1, 0.7071, -0.7071, 0.7071, -0.7071];

/** 1D gradient noise, periodic with period P cells. Output [0,1]. */
function pgrad1(xr: number, P: number, seed: number): number {
  const i = Math.floor(xr);
  const f = xr - i;
  const i0 = mod(i, P);
  const i1 = (i0 + 1) % P;
  const g0 = to01(hcell(i0, seed)) * 2 - 1;
  const g1 = to01(hcell(i1, seed)) * 2 - 1;
  const u = quintic(f);
  return clamp01(0.5 + g0 * f * (1 - u) + g1 * (f - 1) * u);
}

/** 2D gradient noise, periodic in x with period Px cells, open in y. [0,1]. */
function pgrad2(xr: number, y: number, Px: number, seed: number): number {
  const ix = Math.floor(xr);
  const iy = Math.floor(y);
  const fx = xr - ix;
  const fy = y - iy;
  const x0 = mod(ix, Px);
  const x1 = (x0 + 1) % Px;
  const h00 = hcell2(x0, iy, seed) >>> 29;
  const h10 = hcell2(x1, iy, seed) >>> 29;
  const h01 = hcell2(x0, iy + 1, seed) >>> 29;
  const h11 = hcell2(x1, iy + 1, seed) >>> 29;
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

// ---- periodic fBm --------------------------------------------------------

export interface PeriodicFbm1Options {
  /** Loop width in pixels — output is exactly periodic over this. */
  loopW: number;
  /** Integer base cycles across the loop (base wavelength = loopW/cycles). */
  cycles: number;
  octaves?: number;
  /** Hurst exponent; gain = 2^-H. 1.0 matches natural terrain profiles. */
  H?: number;
  /** ridge(n) = 1 - |2n-1| per octave — sharp mountain creases. */
  ridged?: boolean;
  /** Weight octaves by accumulated height: detail on peaks, smooth valleys. */
  ampMod?: boolean;
  /** Domain warp amount as a fraction of the base wavelength (0.25–0.5). */
  warp?: number;
  /** Post-shape: >1 sharpens peaks, <1 rounds into rolling hills. */
  peakPow?: number;
}

export function makePeriodicFbm1(seedStr: string, opts: PeriodicFbm1Options): (px: number) => number {
  const { loopW, cycles, octaves = 4, H = 1, ridged = false, ampMod = false, warp = 0, peakPow = 1 } = opts;
  const gain = Math.pow(2, -H);
  const seeds = Array.from({ length: octaves }, (_, o) => streamSeed(seedStr, `o${o}`));
  const warpFn =
    warp > 0 ? makePeriodicFbm1(`${seedStr}/warp`, { loopW, cycles, octaves: 2, H }) : null;
  const baseWavelength = loopW / cycles;

  return (pxIn: number): number => {
    let px = pxIn;
    if (warpFn) px += (warpFn(pxIn) * 2 - 1) * warp * baseWavelength;
    let sum = 0;
    let max = 0;
    let a = 1;
    let P = cycles;
    for (let o = 0; o < octaves; o++) {
      let n = pgrad1((px * P) / loopW, P, seeds[o]);
      if (ridged) n = 1 - Math.abs(2 * n - 1);
      let contrib = a * n;
      if (ampMod && o > 0 && max > 0) contrib *= sum / max;
      sum += contrib;
      max += a;
      P *= 2;
      a *= gain;
    }
    let h = sum / max;
    if (peakPow !== 1) h = Math.pow(Math.max(0, h), peakPow);
    return clamp01(h);
  };
}

export interface PeriodicFbm2Options {
  loopW: number;
  /** Integer base cycles across the loop, horizontally. */
  cyclesX: number;
  /** Base vertical feature size in pixels (stretch = anisotropy). */
  wavelengthY: number;
  octaves?: number;
  H?: number;
  /** |2n-1| on octaves ≥1 — the cauliflower-top cumulus texture. */
  billow?: boolean;
}

/** 2D fBm periodic in x (a cylinder), open in y. */
export function makePeriodicFbm2(seedStr: string, opts: PeriodicFbm2Options): (px: number, py: number) => number {
  const { loopW, cyclesX, wavelengthY, octaves = 4, H = 0.85, billow = false } = opts;
  const gain = Math.pow(2, -H);
  const seeds = Array.from({ length: octaves }, (_, o) => streamSeed(seedStr, `o${o}`));

  return (px: number, py: number): number => {
    let sum = 0;
    let max = 0;
    let a = 1;
    let P = cyclesX;
    let fy = 1 / wavelengthY;
    for (let o = 0; o < octaves; o++) {
      let n = pgrad2((px * P) / loopW, py * fy, P, seeds[o]);
      if (billow && o >= 1) n = Math.abs(2 * n - 1);
      sum += a * n;
      max += a;
      P *= 2;
      fy *= 2;
      a *= gain;
    }
    return sum / max;
  };
}

// ---- non-periodic conveniences (textures, debug) -------------------------

export type Noise2 = (x: number, y: number) => number;

/** Smooth value noise in [0,1] (fine for high-frequency texture octaves). */
export function makeValueNoise2(seedStr: string): Noise2 {
  const seed = streamSeed(seedStr);
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const ux = quintic(x - ix);
    const uy = quintic(y - iy);
    const a = to01(hcell2(ix, iy, seed));
    const b = to01(hcell2(ix + 1, iy, seed));
    const c = to01(hcell2(ix, iy + 1, seed));
    const d = to01(hcell2(ix + 1, iy + 1, seed));
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
}

export interface FbmOptions {
  octaves?: number;
  lacunarity?: number;
  gain?: number;
}

/** Non-periodic fBm over value noise, octaves decorrelated by salt. */
export function makeFbm2(seedStr: string, opts: FbmOptions = {}): Noise2 {
  const { octaves = 4, lacunarity = 2, gain = 0.5 } = opts;
  const bases = Array.from({ length: octaves }, (_, o) => makeValueNoise2(`${seedStr}#o${o}`));
  let norm = 0;
  for (let o = 0, a = 1; o < octaves; o++, a *= gain) norm += a;
  return (x, y) => {
    let v = 0;
    let a = 1;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      v += a * bases[o](x * f, y * f);
      a *= gain;
      f *= lacunarity;
    }
    return v / norm;
  };
}
