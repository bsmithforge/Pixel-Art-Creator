// Deterministic lattice value noise + fBm. Seeded by strings so generators can
// hand out stable sub-seeds ("<seed>/clouds") the same way Rng.sub does.

import { hash32 } from "./rng";

function hashLattice(ix: number, iy: number, seed: number): number {
  let h = (seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

export type Noise2 = (x: number, y: number) => number;

/** Smooth value noise in [0,1]. */
export function makeValueNoise2(seedStr: string): Noise2 {
  const seed = hash32(seedStr) | 0;
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const ux = smooth(x - ix);
    const uy = smooth(y - iy);
    const a = hashLattice(ix, iy, seed);
    const b = hashLattice(ix + 1, iy, seed);
    const c = hashLattice(ix, iy + 1, seed);
    const d = hashLattice(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
}

export interface FbmOptions {
  octaves?: number;
  lacunarity?: number;
  gain?: number;
}

/** Fractal (octaved) value noise, normalized back into [0,1]. */
export function makeFbm2(seedStr: string, opts: FbmOptions = {}): Noise2 {
  const { octaves = 4, lacunarity = 2, gain = 0.5 } = opts;
  const base = makeValueNoise2(seedStr);
  let norm = 0;
  for (let o = 0, a = 1; o < octaves; o++, a *= gain) norm += a;
  return (x, y) => {
    let v = 0;
    let a = 1;
    let f = 1;
    for (let o = 0; o < octaves; o++) {
      v += a * base(x * f + o * 17.17, y * f - o * 9.73);
      a *= gain;
      f *= lacunarity;
    }
    return v / norm;
  };
}

/**
 * 1D silhouette heights in [0,1], one per column — mountains, hills, skylines.
 * `scale` is roughly "pixels per noise feature": bigger = smoother.
 */
export function ridgeline(seedStr: string, width: number, opts: { scale?: number } & FbmOptions = {}): Float32Array {
  const { scale = 80, ...fbmOpts } = opts;
  const fbm = makeFbm2(seedStr, fbmOpts);
  const out = new Float32Array(width);
  for (let x = 0; x < width; x++) out[x] = fbm(x / scale, 0.5);
  return out;
}
