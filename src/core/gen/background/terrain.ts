// Heightfield terrain engine. Silhouette generators (ridges, dunes, canopy,
// building skylines, cave ceilings) all produce per-column heights over the
// loop width; one fill renderer lights them by slope against the scene's
// light direction — light faces lighten, lee faces darken, interiors stay
// flat. That single rule replaces v2's blob-noise "camo" shading.

import { PixelBuffer } from "../../pixelbuffer";
import { hash01, makePeriodicFbm1, makePeriodicFbm2, makeValueNoise2, streamSeed } from "../../noise";
import { ditherPick } from "../../style/passes";
import { skyBandAt } from "./atmosphere";
import type { BgCtx } from "./context";

/** Kill 1-column spikes/notches — the jaggies that scream "generated". */
export function despike(yTop: Int32Array): void {
  const n = yTop.length;
  const copy = yTop.slice();
  for (let x = 0; x < n; x++) {
    const a = copy[(x - 1 + n) % n];
    const b = copy[x];
    const c = copy[(x + 1) % n];
    yTop[x] = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
  }
}

/** 8-bit chunk: heights step in 2×2 blocks. */
export function quantizeHeights(yTop: Int32Array, q: number): void {
  if (q === 1) return;
  for (let x = 0; x < yTop.length; x += q) {
    const v = yTop[x] & ~1;
    for (let o = 0; o < q && x + o < yTop.length; o++) yTop[x + o] = v;
  }
}

// ---- heightfields ----------------------------------------------------------

export interface RidgeOpts {
  heightFrac: number;
  amp: number;
  cycles: number;
  octaves?: number;
  warp?: number;
  peakPow?: number;
  ridged?: boolean;
}

export function ridgeHeights(ctx: BgCtx, name: string, o: RidgeOpts): Int32Array {
  const { W, H } = ctx;
  const heights = makePeriodicFbm1(`${ctx.rng.seed}/${name}`, {
    loopW: W,
    cycles: o.cycles,
    octaves: o.octaves ?? 4,
    H: 1,
    ridged: o.ridged ?? true,
    ampMod: true,
    warp: o.warp ?? 0.2,
    peakPow: o.peakPow ?? 1,
  });
  const yTop = new Int32Array(W);
  for (let x = 0; x < W; x++) {
    const hFrac = o.heightFrac + (heights(x) - 0.5) * 2 * o.amp;
    yTop[x] = Math.round(H * (1 - hFrac));
  }
  despike(yTop);
  quantizeHeights(yTop, ctx.era.quantum);
  return yTop;
}

/**
 * Dunes. A dune is not a noisy hill — it is an ASYMMETRIC landform: a long
 * gentle windward slope, a sharp crest, and a short steep slip face. Skewing
 * a noise field (`max(here, back)`, the first attempt) just flattens the tops
 * into plateaus with square notches, which is what made the desert read as a
 * brick wall. So construct the crests and draw each dune's two faces.
 *
 * The sharp crest is the whole point: it is what gives `fillSilhouette` a
 * slope sign change to light, producing a lit windward face and a shadowed
 * slip face for free.
 */
export function duneHeights(ctx: BgCtx, name: string, o: RidgeOpts): Int32Array {
  const { W, H } = ctx;
  // Crest positions and heights come from a periodic hash over cells, so the
  // field stays loop-safe on X.
  const cells = Math.max(2, o.cycles);
  const cellW = W / cells;
  const seed = streamSeed(`${ctx.rng.seed}/${name}`, "dune");
  // Slip face on the lee side of the light, so crests catch the light.
  const dir = ctx.lightX >= 0 ? 1 : -1;

  const base = makePeriodicFbm1(`${ctx.rng.seed}/${name}-base`, {
    loopW: W,
    cycles: Math.max(1, Math.round(cells / 2)),
    octaves: 2,
    H: 1,
  });

  const elev = new Float32Array(W);
  for (let c = 0; c < cells; c++) {
    const cx = (c + 0.25 + 0.5 * hash01(c, 0, seed)) * cellW;
    const h = o.amp * (0.55 + 0.75 * hash01(c, 1, seed));
    const long = cellW * (0.75 + 0.5 * hash01(c, 2, seed));
    const short = cellW * (0.22 + 0.16 * hash01(c, 3, seed));
    const from = Math.floor(cx - (dir > 0 ? long : short)) - 1;
    const to = Math.ceil(cx + (dir > 0 ? short : long)) + 1;
    for (let x = from; x <= to; x++) {
      const d = (x - cx) * dir;
      let e: number;
      if (d <= 0) {
        const t = 1 + d / long; // 0 at the foot … 1 at the crest
        e = t <= 0 ? 0 : h * Math.pow(t, 1.25); // gentle windward rise
      } else {
        const t = d / short;
        e = t >= 1 ? 0 : h * Math.pow(1 - t, 0.65); // steep slip face
      }
      const xi = ((x % W) + W) % W;
      if (e > elev[xi]) elev[xi] = e;
    }
  }

  const yTop = new Int32Array(W);
  for (let x = 0; x < W; x++) {
    // A slow swell under the dune field keeps the crest line from marching.
    const hFrac = o.heightFrac + elev[x] + (base(x) - 0.5) * o.amp * 0.5;
    yTop[x] = Math.round(H * (1 - hFrac));
  }
  despike(yTop);
  quantizeHeights(yTop, ctx.era.quantum);
  return yTop;
}

/** Treeline: gentle fbm base + per-cell circular canopy clumps. */
export function canopyHeights(
  ctx: BgCtx,
  name: string,
  o: RidgeOpts & { clumpW: number },
): Int32Array {
  const { W, H } = ctx;
  const base = makePeriodicFbm1(`${ctx.rng.seed}/${name}`, {
    loopW: W,
    cycles: o.cycles,
    octaves: 2,
    H: 1,
  });
  const seed = streamSeed(`${ctx.rng.seed}/${name}`, "clump");
  const cells = Math.max(3, Math.round(W / o.clumpW));
  const cellW = W / cells;
  const yTop = new Int32Array(W);
  for (let x = 0; x < W; x++) {
    let hFrac = o.heightFrac + (base(x) - 0.5) * 2 * o.amp;
    // the two clumps whose caps can cover x
    for (let c = Math.floor(x / cellW) - 1; c <= Math.floor(x / cellW) + 1; c++) {
      const ci = ((c % cells) + cells) % cells;
      const jx = hash01(ci, 0, seed);
      const jr = hash01(ci, 1, seed);
      const cx = (c + 0.2 + 0.6 * jx) * cellW;
      const r = (0.45 + 0.45 * jr) * cellW;
      const dx = x - cx;
      if (Math.abs(dx) < r) {
        const cap = Math.sqrt(r * r - dx * dx) * (0.55 / H) * 2;
        hFrac = Math.max(hFrac, o.heightFrac - o.amp * 0.4 + cap);
      }
    }
    yTop[x] = Math.round(H * (1 - hFrac));
  }
  despike(yTop);
  quantizeHeights(yTop, ctx.era.quantum);
  return yTop;
}

export interface Building {
  x0: number;
  w: number;
  /** Roof y. */
  top: number;
}

export interface Skyline {
  yTop: Int32Array;
  buildings: Building[];
}

/**
 * Building walk: constant-height segments with vertical jumps, loop-periodic
 * because the segments exactly partition the loop width. `density` < 1 leaves
 * gaps where the skyline drops to a low baseline (streets, low blocks).
 */
export function skylineHeights(
  ctx: BgCtx,
  name: string,
  o: { baseFrac: number; tallFrac: number; minW: number; maxW: number; density: number },
): Skyline {
  const { W, H } = ctx;
  const rng = ctx.rng.sub(`${name}-skyline`);
  const yTop = new Int32Array(W).fill(H - 1);
  const buildings: Building[] = [];
  const q = ctx.era.quantum;
  let x = 0;
  while (x < W) {
    const w = Math.min(W - x, rng.int(o.minW, o.maxW) & ~(q - 1));
    if (w < o.minW && buildings.length > 0) {
      // absorb the sliver into the previous building so the loop seam is clean
      const prev = buildings[buildings.length - 1];
      prev.w += w;
      for (let i = x; i < x + w; i++) yTop[i] = prev.top;
      x += w;
      continue;
    }
    const isGap = rng.float(0, 1) > o.density;
    const hFrac = isGap
      ? o.baseFrac * rng.float(0.3, 0.5)
      : o.baseFrac + (o.tallFrac - o.baseFrac) * Math.pow(rng.float(0, 1), 1.4);
    let top = Math.round(H * (1 - hFrac));
    if (q === 2) top &= ~1;
    for (let i = x; i < x + w; i++) yTop[i] = top;
    if (!isGap) buildings.push({ x0: x, w, top });
    x += w;
  }
  return { yTop, buildings };
}

/** Cave ceiling: heights hang DOWN from y=0. Returns bottom edge per column. */
export function ceilingHeights(ctx: BgCtx, name: string, o: RidgeOpts): Int32Array {
  const { W, H } = ctx;
  const heights = makePeriodicFbm1(`${ctx.rng.seed}/${name}`, {
    loopW: W,
    cycles: o.cycles,
    octaves: o.octaves ?? 3,
    H: 1,
    ridged: true,
    peakPow: o.peakPow ?? 1.4,
  });
  const yBot = new Int32Array(W);
  for (let x = 0; x < W; x++) {
    yBot[x] = Math.round(H * (o.heightFrac + (heights(x) - 0.5) * 2 * o.amp));
  }
  despike(yBot);
  quantizeHeights(yBot, ctx.era.quantum);
  return yBot;
}

// ---- fill renderer ---------------------------------------------------------

export interface FillSpec {
  name: string;
  heights: Int32Array;
  ramp: string;
  /** Interior shade. */
  baseShade: number;
  /** 1 flat silhouette · 2 +slope light/shadow · 3 +edge texture. */
  values: 1 | 2 | 3;
  /** Far-plane haze: fill from the sky ramp (distinct from fog's band). */
  skyHaze?: boolean;
  /** Optional texture hook: shade delta (or null) at (x, y, depthBelowTop). */
  texture?: (x: number, y: number, depth: number) => number | null;
  /** Absolute palette-index hook (emissive veins etc.) — wins over texture. */
  overlay?: (x: number, y: number, depth: number) => number | null;
  /** 1px lit crest along light-facing tops (16-bit detail). */
  crestLight?: boolean;
  /**
   * How deep the slope light/shadow reaches, in px. Defaults to a narrow edge
   * band (texture at the edges, flat interiors — the craft-spec rule). Big
   * smooth forms like dunes want it deep, or their faces never read.
   */
  formDepth?: number;
  /** Fill upward from heights instead of down (cave ceilings). */
  fromTop?: boolean;
}

export function fillSilhouette(ctx: BgCtx, spec: FillSpec): PixelBuffer {
  const { W, H, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const y = spec.heights;
  const ramp = spec.skyHaze ? "sky" : spec.ramp;
  // Distance haze: a far ridge borrows the SKY ramp (that is the hue-shift
  // toward sky the craft spec asks for) — but one step DARKER than the sky
  // sitting behind its crest, never a fixed shade. A fixed shade lands lighter
  // than the sky wherever the horizon is bright, and the silhouette disappears.
  let base = spec.baseShade;
  if (spec.skyHaze) {
    let sum = 0;
    for (let x = 0; x < W; x++) sum += y[x];
    base = Math.max(0, skyBandAt(ctx, sum / W) - 1);
  }
  const top = ctx.top(ramp);
  const q = ctx.era.quantum;

  const bandDepth = spec.formDepth ?? 5 * q;

  // Signed slope per column (wrapped) — the lighting driver.
  const raw = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    raw[x] = (y[(x + q) % W] - y[(x - q + W) % W]) / (2 * q);
  }
  // Light follows the FORM, not the pixel-level derivative. Un-smoothed, a
  // rough silhouette flips sign column to column and the fill comes out as
  // vertical stripes — the deeper the shading band, the longer the stripes.
  // The window scales with that band: an edge highlight tracks small bumps, a
  // deep dune face tracks only the dune.
  const win = Math.max(1, Math.min(24, Math.round(bandDepth / 3)));
  const slope = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let d = -win; d <= win; d++) sum += raw[((x + d) % W + W) % W];
    slope[x] = sum / (2 * win + 1);
  }
  for (let x = 0; x < W; x++) {
    // A ceiling's surface faces DOWN, so its slope lights with the opposite
    // sign. Forcing it flat (the old behaviour) left cave ceilings as a solid
    // slab with no form at all.
    const facing = (spec.fromTop ? slope[x] : -slope[x]) * ctx.lightX;
    const yStart = spec.fromTop ? 0 : Math.max(0, y[x]);
    const yEnd = spec.fromTop ? Math.min(H, y[x]) : H;
    for (let py = yStart; py < yEnd; py++) {
      const depth = spec.fromTop ? y[x] - 1 - py : py - y[x];
      if (spec.overlay) {
        const v = spec.overlay(x, py, depth);
        if (v !== null) {
          buf.set(x, py, v);
          continue;
        }
      }
      let shade = base;
      if (spec.values >= 2 && !spec.skyHaze) {
        const steep = Math.abs(facing);
        if (spec.crestLight && q === 1 && depth === 0 && facing > -0.2) {
          shade = Math.min(top, base + 1);
        } else if (steep > 0.3) {
          // How deep a face's light reaches scales with how steep that face
          // is, and dissolves through a dither strip at its foot. Cutting off
          // at one fixed depth turns a steep lee face into a dark RECTANGLE
          // hanging off the crest, with vertical sides the terrain never had.
          //
          // The reach must also ramp from ZERO at the threshold. Starting it
          // at some fraction of the band puts a full-depth step at whichever
          // column first crosses 0.3 — which is the vertical side of that same
          // rectangle, just moved.
          const reach = bandDepth * Math.min(1, (steep - 0.3) / 0.5);
          const fade = Math.max(2, reach * 0.4);
          const step = facing > 0 ? Math.min(top, base + 1) : Math.max(0, base - 1);
          if (depth < reach - fade) shade = step;
          else if (depth < reach && ditherPick(dither, x, py, (reach - depth) / fade) === 1) {
            shade = step;
          }
        }
      }
      if (spec.values >= 3 && spec.texture && depth >= 0) {
        const d = spec.texture(x, py, depth);
        if (d !== null) shade = Math.max(0, Math.min(top, shade + d));
      }
      buf.set(x, py, ctx.ix(ramp, shade));
    }
  }
  return buf;
}

// ---- texture hooks (values=3 planes) --------------------------------------

/** Rock strata: slanted dark bands, edge-concentrated. */
export function strataTexture(ctx: BgCtx, name: string): FillSpec["texture"] {
  const tex = makeValueNoise2(`${ctx.rng.seed}/${name}-strata`);
  return (x, y, depth) => {
    if (depth < 2 || depth > 16) return null;
    return tex((x + y * 0.6) / 14, y / 5) > 0.66 ? -1 : null;
  };
}

/** Grass: sparse 1px vertical streaks near the silhouette edge. */
export function grassTexture(ctx: BgCtx, name: string): FillSpec["texture"] {
  const seed = streamSeed(`${ctx.rng.seed}/${name}`, "grass");
  return (x, y, depth) => {
    if (depth < 1 || depth > 12) return null;
    const h = hash01(x, Math.floor(y / 3), seed);
    if (h > 0.82 && depth < 4 + h * 6) return 1;
    if (h < 0.1 && depth > 3) return -1;
    return null;
  };
}

/** Sand: sparse wispy "s/c" strokes (Slynyrd's desert vocabulary). */
export function sandTexture(ctx: BgCtx, name: string): FillSpec["texture"] {
  const tex = makeValueNoise2(`${ctx.rng.seed}/${name}-sand`);
  return (x, y, depth) => {
    if (depth < 3 || depth > 20) return null;
    const n = tex(x / 9, y / 3.5);
    return n > 0.78 && n < 0.84 ? 1 : null;
  };
}

/** Leafy canopy: clustered dark leaf clumps + lit crowns. */
export function leafTexture(ctx: BgCtx, name: string, maxDepth = 24): FillSpec["texture"] {
  const tex = makePeriodicFbm2(`${ctx.rng.seed}/${name}-leaf`, {
    loopW: ctx.W,
    cyclesX: Math.max(4, Math.round(ctx.W / 26)),
    wavelengthY: 9,
    octaves: 2,
    billow: true,
  });
  return (x, y, depth) => {
    if (depth > maxDepth) return null;
    const n = tex(x, y);
    if (n > 0.72) return -1;
    if (n < 0.3 && depth < 6) return 1;
    return null;
  };
}

/** Snowline: everything above the snow elevation lightens to the ramp top. */
export function snowcapTexture(ctx: BgCtx, snowFrac: number): FillSpec["texture"] {
  const { H } = ctx;
  const snowY = Math.round(H * (1 - snowFrac));
  const tex = makeValueNoise2(`${ctx.rng.seed}/snowcap`);
  return (x, y) => {
    const edge = tex(x / 7, y / 7) * 6 - 3;
    if (y < snowY + edge) return 3; // clamps to ramp top
    return null;
  };
}

// ---- water -----------------------------------------------------------------

export interface WaterSpec {
  /** Water surface top as height fraction (ruler-straight horizon). */
  horizonFrac: number;
  /** Celestial x (0..1) for the reflection column; null = none. */
  reflectX: number | null;
  reflectRamp?: string;
  /** How agitated the surface is (wave dash density). */
  chop: number;
}

/**
 * Side-view water: the horizon is the only ruler-straight line in the whole
 * generator. Value bands stack from light (sky-reflecting, at the horizon)
 * to dark (near the viewer); wave rows are broken light dashes whose spacing
 * widens toward the viewer (perspective); the celestial reflection is a
 * broken dither column directly below the body.
 */
export function waterLayer(ctx: BgCtx, spec: WaterSpec): PixelBuffer {
  const { W, H, ix } = ctx;
  const buf = new PixelBuffer(W, H);
  const yH = Math.round(spec.horizonFrac * H);
  const len = ctx.len("water");
  const q = ctx.era.quantum;
  const span = H - yH;
  if (span <= 0) return buf;

  // value bands: light at horizon → dark near viewer
  for (let py = yH; py < H; py++) {
    const t = (py - yH) / span;
    const band = Math.min(len - 1, Math.floor(Math.pow(t, 0.75) * len));
    const shade = len - 1 - band;
    for (let x = 0; x < W; x++) buf.set(x, py, ix("water", shade));
  }
  // 1px horizon light line
  for (let x = 0; x < W; x++) buf.set(x, yH, ix("water", len - 1));

  // wave dash rows, perspective-spaced
  const sDash = streamSeed(`${ctx.rng.seed}/waves`, "dash");
  const rows = Math.max(3, Math.round((span / 14) * (0.5 + spec.chop)));
  for (let r = 1; r < rows; r++) {
    const t = Math.pow(r / rows, 1.55);
    const py = qz2(yH + 1 + Math.round(t * (span - 2)), q);
    const wave = makePeriodicFbm1(`${ctx.rng.seed}/waverow${r}`, {
      loopW: W,
      cycles: Math.max(2, Math.round(W / 60)),
      octaves: 2,
    });
    for (let x = 0; x < W; x++) {
      if (wave(x) < 0.5 + 0.32 * (1 - spec.chop)) continue;
      if (hash01(x >> 3, r, sDash) > 0.75) continue; // break dashes into runs
      const under = buf.get(x, py);
      const slot = ctx.pal.palette.slot(under);
      if (!slot) continue;
      buf.set(x, py, ctx.pal.palette.shift(under, 1));
      if (q === 1 && t > 0.4) buf.set(x, py + 1, ctx.pal.palette.shift(under, -1));
    }
  }

  // celestial reflection column: broken vertical dashes under the body
  if (spec.reflectX !== null) {
    const rampName = spec.reflectRamp ?? "sun";
    const cx = Math.round(spec.reflectX * W);
    const sR = streamSeed(`${ctx.rng.seed}/reflect`, "r");
    for (let py = yH + 1; py < H; py++) {
      const t = (py - yH) / span;
      const halfW = Math.max(1, Math.round((1.5 + t * 4) * q));
      for (let dx = -halfW; dx <= halfW; dx++) {
        const x = cx + dx;
        if (x < 0 || x >= W) continue;
        const gate = hash01(x, py >> (q === 2 ? 2 : 1), sR);
        if (gate > 0.3 - t * 0.12) continue;
        buf.set(qz2(x, q), qz2(py, q), ix(rampName, ctx.top(rampName) - (t > 0.5 ? 1 : 0)));
      }
    }
  }
  return buf;
}

const qz2 = (v: number, q: number): number => (q === 1 ? v : v & ~1);
