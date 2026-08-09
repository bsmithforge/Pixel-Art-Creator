// Parallax layers, built to docs/background-craft.md:
// - every layer horizontally periodic (seamless loop) via lattice-wrap noise
// - value count collapses with distance; far silhouettes borrow the sky ramp
//   (the indexed-color form of "lerp toward the sky color")
// - clouds shaped by a vertical density profile (flat bases, billowy tops)
//   with a self-shadow pass instead of rim shading
// - stars: Pareto brightness classes, cell-jittered, cluster-modulated
// - sky: non-uniform bands packed toward the horizon + Gaussian sun glow
//   quantized into concentric rings; dither only at band boundaries

import { PixelBuffer } from "../../pixelbuffer";
import type { Palette } from "../../palette";
import type { Rng } from "../../rng";
import { hash01, makePeriodicFbm1, makePeriodicFbm2, makeValueNoise2, streamSeed } from "../../noise";
import type { DitherMode, Role, StyleProfile } from "../../style/profile";
import { ditherPick } from "../../style/passes";

export interface LayerCtx {
  W: number;
  H: number;
  rng: Rng;
  style: StyleProfile;
  palette: Palette;
  idx: (role: Role, shade: number) => number;
  dither: DitherMode;
}

const smoothstep = (a: number, b: number, t: number): number => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function rampLen(ctx: LayerCtx, role: Role): number {
  return ctx.palette.rampLength(ctx.style.roles[role]);
}

// ---- sky -----------------------------------------------------------------

export interface CelestialSpec {
  kind: "none" | "sun" | "moon";
  sizePx: number;
  px: number;
  py: number;
}

/**
 * Gradient banding: real skies change fastest near the horizon, so band edges
 * pack toward the bottom (t^1.7). Sun glow is added *before* quantization —
 * the bands it lifts become concentric rings, the classic pixel-art halo.
 */
export function skyLayer(ctx: LayerCtx, celestial: CelestialSpec): PixelBuffer {
  const { W, H, idx, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const bands = rampLen(ctx, "sky");
  const hasGlow = celestial.kind !== "none";
  const cx = celestial.px * W;
  const cy = celestial.py * H;
  const sigma = celestial.kind === "sun" ? 0.13 * H : 0.06 * H;
  const glowA = celestial.kind === "sun" ? 0.85 : 0.35;
  const twoSigma2 = 2 * sigma * sigma;

  for (let y = 0; y < H; y++) {
    const t = H <= 1 ? 0 : y / (H - 1);
    const tp = Math.pow(t, 1.7);
    for (let x = 0; x < W; x++) {
      let v = tp;
      if (hasGlow) {
        const dx = x - cx;
        const dy = y - cy;
        v += glowA * Math.exp(-(dx * dx + dy * dy) / twoSigma2);
      }
      const p = clamp01(v) * (bands - 1);
      const base = Math.floor(p);
      const frac = p - base;
      // Dither only a strip around each band boundary; flat bands elsewhere.
      let shade: number;
      if (frac > 0.3 && frac < 0.7) {
        shade = base + ditherPick(dither, x, y, (frac - 0.3) / 0.4);
      } else {
        shade = frac >= 0.7 ? base + 1 : base;
      }
      buf.set(x, y, idx("sky", Math.min(bands - 1, shade)));
    }
  }
  return buf;
}

// ---- stars ---------------------------------------------------------------

/**
 * Brightness follows the astronomical flux power law (most stars faint, a
 * couple bright); placement is 4×4-cell jitter (no overlapping doubles)
 * modulated by an fBm cluster field and horizon extinction. The star layer is
 * the only place orphan pixels are allowed.
 */
export function starsLayer(ctx: LayerCtx, density: number): PixelBuffer {
  const { W, H, idx } = ctx;
  const buf = new PixelBuffer(W, H);
  if (density <= 0) return buf;
  const seedBase = `${ctx.rng.seed}/stars`;
  const sExist = streamSeed(seedBase, "exist");
  const sJitter = streamSeed(seedBase, "jitter");
  const sClass = streamSeed(seedBase, "class");
  const cluster = makePeriodicFbm2(`${seedBase}/cluster`, {
    loopW: W,
    cyclesX: Math.max(2, Math.round(W / 110)),
    wavelengthY: 90,
    octaves: 2,
  });

  const starLen = rampLen(ctx, "stars");
  const bright = idx("stars", starLen - 1);
  const dim = idx("stars", Math.max(0, starLen - 2));
  const warm = idx("celestial", rampLen(ctx, "celestial") - 2);

  const maxY = Math.floor(H * 0.75);
  for (let cy = 0; cy * 4 < maxY; cy++) {
    for (let cx = 0; cx * 4 < W; cx++) {
      const yFrac = (cy * 4) / maxY;
      const extinct = 1 - 0.65 * yFrac * yFrac;
      const clusterMod = Math.pow(0.5 + 0.5 * cluster(cx * 4, cy * 4), 1.8);
      if (hash01(cx, cy, sExist) >= density * 0.6 * clusterMod * extinct) continue;

      const j = hash01(cx, cy, sJitter);
      const x = cx * 4 + Math.floor((j * 16) % 4);
      const y = cy * 4 + Math.floor(j * 4) % 4;
      const r = hash01(cx, cy, sClass);
      if (r < 0.72) {
        buf.set(x, y, dim);
      } else if (r < 0.9) {
        buf.set(x, y, bright);
      } else if (r < 0.965) {
        // plus-shape "diffraction" star
        buf.set(x, y, bright);
        buf.set(x + 1, y, dim);
        buf.set(x - 1, y, dim);
        buf.set(x, y + 1, dim);
        buf.set(x, y - 1, dim);
      } else {
        buf.set(x, y, warm);
      }
    }
  }
  return buf;
}

// ---- celestial body ------------------------------------------------------

export function celestialLayer(ctx: LayerCtx, spec: CelestialSpec): PixelBuffer {
  const buf = new PixelBuffer(ctx.W, ctx.H);
  if (spec.kind === "none") return buf;
  const rng = ctx.rng.sub("celestial");
  const r = spec.sizePx / 2;
  const cx = Math.round(spec.px * ctx.W);
  const cy = Math.round(spec.py * ctx.H);
  const R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const s = d < r * 0.55 ? 3 : d < r * 0.82 ? 2 : 1;
      buf.set(cx + dx, cy + dy, ctx.idx("celestial", s));
    }
  }
  if (spec.kind === "moon") {
    const craters = rng.int(2, 4);
    for (let i = 0; i < craters; i++) {
      const a = rng.float(0, Math.PI * 2);
      const dist = rng.float(0.15, 0.6) * r;
      const cr = Math.max(1, rng.float(0.1, 0.24) * r);
      const mx = Math.round(cx + Math.cos(a) * dist);
      const my = Math.round(cy + Math.sin(a) * dist);
      const CR = Math.ceil(cr);
      for (let dy = -CR; dy <= CR; dy++) {
        for (let dx = -CR; dx <= CR; dx++) {
          if (dx * dx + dy * dy <= cr * cr) buf.set(mx + dx, my + dy, ctx.idx("celestial", 1));
        }
      }
    }
  }
  return buf;
}

// ---- clouds --------------------------------------------------------------

export type CloudStyle = "cumulus" | "stratus" | "cirrus";

/**
 * density = fBm × vertical profile, remap-thresholded. The asymmetric profile
 * (steep at the base, gentle at the top) is what makes flat bottoms and puffy
 * tops. Shading is a self-shadow pass: a pixel with no cloud a few px below is
 * the dark base; no cloud a few px above is the lit crown.
 */
export function cloudsLayer(ctx: LayerCtx, style: CloudStyle, cover: number, scale: number): PixelBuffer {
  const { W, H, idx, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  if (cover <= 0) return buf;

  const cfg = {
    cumulus: { wavelength: 100, stretch: 2.5, octaves: 4, billow: true, shades: 3 },
    stratus: { wavelength: 170, stretch: 6, octaves: 3, billow: false, shades: 2 },
    cirrus: { wavelength: 220, stretch: 10, octaves: 2, billow: false, shades: 1 },
  }[style];

  const wavelengthX = cfg.wavelength * scale;
  const fbm = makePeriodicFbm2(`${ctx.rng.seed}/clouds`, {
    loopW: W,
    cyclesX: Math.max(1, Math.round(W / wavelengthX)),
    wavelengthY: wavelengthX / cfg.stretch,
    octaves: cfg.octaves,
    billow: cfg.billow,
  });

  const y0 = Math.floor(0.04 * H);
  const y1 = Math.floor(0.6 * H);
  const bandH = y1 - y0;
  const a = 0.62 - cover * 0.27; // coverage knob
  const softness = 0.15;

  // Density field for the band (needed for the self-shadow lookups).
  const dens = new Float32Array(W * bandH);
  for (let by = 0; by < bandH; by++) {
    const hn = 1 - by / bandH; // 0 at band bottom → flat cumulus base there
    const prof =
      style === "cumulus"
        ? smoothstep(0, 0.08, hn) * (1 - smoothstep(0.75, 0.98, hn))
        : style === "stratus"
          ? smoothstep(0, 0.2, hn) * (1 - smoothstep(0.42, 0.6, hn))
          : smoothstep(0.3, 0.5, hn) * (1 - smoothstep(0.7, 0.9, hn));
    for (let x = 0; x < W; x++) {
      const n = fbm(x, y0 + by);
      dens[by * W + x] = clamp01((n * prof - a) / softness);
    }
  }

  const at = (x: number, by: number): number =>
    by < 0 || by >= bandH ? 0 : dens[by * W + ((x % W) + W) % W];

  for (let by = 0; by < bandH; by++) {
    const y = y0 + by;
    for (let x = 0; x < W; x++) {
      const d = at(x, by);
      if (d <= 0) continue;
      // Dither only the thin boundary band; interiors stay flat.
      if (d < 0.2 && ditherPick(dither, x, y, 1 - d / 0.2) === 1) continue;
      let shade: number;
      if (cfg.shades === 1) {
        shade = 2;
      } else if (cfg.shades === 2) {
        shade = at(x, by + 3) <= 0 ? 1 : 2;
      } else {
        const openBelow = at(x, by + 3) <= 0;
        const openAbove = at(x, by - 3) <= 0;
        shade = openBelow && !openAbove ? 1 : openAbove ? 3 : 2;
      }
      buf.set(x, y, idx("clouds", shade));
    }
  }
  return buf;
}

// ---- fog bands -----------------------------------------------------------

/** Flat sky-colored band with a dithered top edge, drawn in front of a ridge. */
export function fogLayer(ctx: LayerCtx, topFrac: number, name: string): PixelBuffer {
  const { W, H, idx, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const top = Math.round(topFrac * H);
  const fill = idx("sky", rampLen(ctx, "sky") - 1);
  const edge = 4;
  const wobble = makePeriodicFbm1(`${ctx.rng.seed}/${name}`, {
    loopW: W,
    cycles: Math.max(2, Math.round(W / 90)),
    octaves: 2,
  });
  for (let x = 0; x < W; x++) {
    const yTop = top + Math.round((wobble(x) - 0.5) * 6);
    for (let y = Math.max(0, yTop); y < H; y++) {
      const e = y - yTop;
      if (e < edge && ditherPick(dither, x, y, 1 - e / edge) === 1) continue;
      buf.set(x, y, fill);
    }
  }
  return buf;
}

// ---- ridges --------------------------------------------------------------

export interface RidgeSpec {
  name: string;
  role: Role;
  /** Base height fraction of canvas height. */
  heightFrac: number;
  /** Peak amplitude as fraction of canvas height. */
  amp: number;
  /** Integer noise cycles across the loop width. */
  cycles: number;
  octaves: number;
  /** Domain warp fraction of base wavelength. */
  warp: number;
  /** >1 alpine peaks, <1 rolling hills. */
  peakPow: number;
  /** 1 = flat silhouette, 2 = light/shadow split, 3 = split + texture. */
  values: 1 | 2 | 3;
  /** Fill from the sky ramp instead of the material ramp (distance haze). */
  skyHaze: boolean;
}

/** Kill 1-column spikes/notches — the jaggies that scream "generated". */
function despike(yTop: Int32Array): void {
  const n = yTop.length;
  const copy = yTop.slice();
  for (let x = 0; x < n; x++) {
    const a = copy[(x - 1 + n) % n];
    const b = copy[x];
    const c = copy[(x + 1) % n];
    // median of three
    yTop[x] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  }
}

export function ridgeLayer(ctx: LayerCtx, spec: RidgeSpec): PixelBuffer {
  const { W, H, idx } = ctx;
  const buf = new PixelBuffer(W, H);
  const heights = makePeriodicFbm1(`${ctx.rng.seed}/${spec.name}`, {
    loopW: W,
    cycles: spec.cycles,
    octaves: spec.octaves,
    H: 1,
    ridged: true,
    ampMod: true,
    warp: spec.warp,
    peakPow: spec.peakPow,
  });

  const yTop = new Int32Array(W);
  for (let x = 0; x < W; x++) {
    const hFrac = spec.heightFrac + (heights(x) - 0.5) * 2 * spec.amp;
    yTop[x] = Math.round(H * (1 - hFrac));
  }
  despike(yTop);

  // Distance haze: far silhouettes use their ramp's lightest shade (the
  // desaturated ramps are already sky-adjacent); near layers use darker,
  // richer shades — value count and contrast collapse with distance.
  const base = spec.values === 1 ? (spec.skyHaze ? 3 : 2) : spec.values === 2 ? 2 : 1;
  const fill = idx(spec.role, base);
  const crest = idx(spec.role, Math.min(3, base + 1));
  const dark = idx(spec.role, Math.max(0, base - 1));

  // Large-cluster splits only (λ ≥ 24px) — no orphan-pixel speckle.
  const split = spec.values >= 2
    ? makePeriodicFbm2(`${ctx.rng.seed}/${spec.name}-split`, {
        loopW: W,
        cyclesX: Math.max(2, Math.round(W / 44)),
        wavelengthY: 30,
        octaves: 2,
      })
    : null;
  const texture = spec.values >= 3 ? makeValueNoise2(`${ctx.rng.seed}/${spec.name}-tex`) : null;

  for (let x = 0; x < W; x++) {
    for (let y = Math.max(0, yTop[x]); y < H; y++) {
      let v = fill;
      if (spec.values >= 2 && y === yTop[x]) {
        v = crest; // 1px crest light — committed light direction, no pillowing
      } else if (split && split(x, y) > 0.58) {
        v = dark;
      } else if (texture && y > yTop[x] + 2 && y < yTop[x] + 14 && texture(x / 12, y / 9) > 0.68) {
        // implied texture: detail concentrated near the silhouette edge
        v = dark;
      }
      buf.set(x, y, v);
    }
  }
  return buf;
}
