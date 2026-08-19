// Sky-side layers: gradient sky, stars, sun/moon, clouds, fog, nebula,
// particle weather. All horizontally loop-safe; all era- and time-aware.

import { PixelBuffer } from "../../pixelbuffer";
import { hash01, makePeriodicFbm1, makePeriodicFbm2, makeValueNoise2, streamSeed } from "../../noise";
import { ditherPick } from "../../style/passes";
import type { BgCtx } from "./context";
import type { CelestialKind, MoonPhase } from "./spec";

export interface CelestialSpec {
  kind: CelestialKind;
  sizePx: number;
  px: number;
  py: number;
  phase: MoonPhase;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a: number, b: number, t: number): number => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

/** Quantize a coordinate to the era's detail quantum (chunky 8-bit blocks). */
const qz = (v: number, q: number): number => (q === 1 ? v : v & ~1);

/**
 * How hard the sky's bands pack toward the horizon. Real skies change fastest
 * near the horizon, and sunset fastest of all.
 */
const SKY_PACK: Record<string, number> = { day: 1.7, sunset: 2.4, dawn: 2.0, night: 1.3 };

/**
 * Which sky band lands on row `y`, ignoring the celestial glow.
 *
 * Haze and fog are only convincing when they are defined RELATIVE to the sky
 * actually behind them. Picking a fixed shade instead is what made v2's far
 * ridge land lighter than the sky it sat against (so it vanished) and its fog
 * land at full horizon white (so it read as a wall).
 */
export function skyBandAt(ctx: BgCtx, y: number): number {
  const bands = ctx.len("sky");
  const t = ctx.H <= 1 ? 0 : clamp01(y / (ctx.H - 1));
  return Math.round(clamp01(Math.pow(t, SKY_PACK[ctx.tod] ?? 1.7)) * (bands - 1));
}

// ---- sky -------------------------------------------------------------------

/**
 * Banded gradient, zenith→horizon along the derived "sky" ramp. Band edges
 * pack toward the horizon (harder at sunset — real skies change fastest
 * there); the celestial glow lifts bands into concentric rings. Dither only
 * in an era-width strip at each boundary; 8-bit gets clean hard bands.
 */
export function skyLayer(ctx: BgCtx, celestial: CelestialSpec | null): PixelBuffer {
  const { W, H, ix, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const bands = ctx.len("sky");
  const pack = SKY_PACK[ctx.tod] ?? 1.7;
  const dw = ctx.era.ditherWidth;

  const hasGlow = celestial !== null && celestial.kind !== "none";
  const cx = hasGlow ? celestial.px * W : 0;
  const cy = hasGlow ? celestial.py * H : 0;
  let sigma = 0;
  let glowA = 0;
  // Horizontal stretch of the glow. A low sun spreads its light ALONG the
  // horizon; a circular falloff at that scale is what draws a bullseye.
  let aspect = 1;
  if (hasGlow) {
    if (celestial.kind === "sun") {
      // A quantized halo does band, and one or two bands of it is the classic
      // look — but only one or two. A low sun genuinely floods the sky; a noon
      // sun does not, so the day halo stays tight.
      const low = ctx.tod === "sunset" || ctx.tod === "dawn";
      sigma = (low ? 0.26 : 0.075) * H;
      aspect = low ? 0.45 : 1;
      // Express the glow as HOW MANY BANDS it lifts the sky, not as a raw
      // amplitude. At amplitude 1.0 the falloff crosses the whole ramp and
      // quantizes into four concentric rings — the v2 bullseye, rebuilt.
      glowA = (low ? 1.3 : 1.6) / Math.max(1, bands - 1);
      // A 3-band sky cannot hold a halo at all: quantized hard, the falloff
      // becomes one fat blob welded to the horizon band — a lightbulb, not a
      // sun. The 8-bit grammar simply has no halo, as the hardware era did.
      if (bands <= 3) glowA = 0;
    } else {
      // The moon must NOT: a wide bump crossing several bands is exactly the
      // bullseye v2 drew. Keep it tight and under one band's worth.
      sigma = 0.035 * H;
      glowA = 0.7 / Math.max(2, ctx.len("sky") - 1);
    }
  }
  const twoSigma2 = 2 * sigma * sigma;

  for (let y = 0; y < H; y++) {
    const t = H <= 1 ? 0 : y / (H - 1);
    const tp = Math.pow(t, pack);
    for (let x = 0; x < W; x++) {
      let v = tp;
      if (hasGlow) {
        const dx = (x - cx) * aspect;
        const dy = y - cy;
        v += glowA * Math.exp(-(dx * dx + dy * dy) / twoSigma2);
      }
      const p = clamp01(v) * (bands - 1);
      const base = Math.floor(p);
      const frac = p - base;
      let shade: number;
      if (dw > 0 && frac > 0.5 - dw / 2 && frac < 0.5 + dw / 2) {
        shade = base + ditherPick(dither, x, y, (frac - (0.5 - dw / 2)) / dw);
      } else {
        shade = frac >= 0.5 ? base + 1 : base;
      }
      buf.set(x, y, ix("sky", Math.min(bands - 1, shade)));
    }
  }
  return buf;
}

// ---- stars -----------------------------------------------------------------

/**
 * Pareto-ish brightness classes, cell-jittered, cluster-modulated, horizon-
 * extinct. Time of day gates visibility (space themes pass force). The one
 * layer where orphan pixels are allowed.
 */
export function starsLayer(
  ctx: BgCtx,
  density: number,
  opts: { force?: boolean; maxYFrac?: number } = {},
): PixelBuffer {
  const { W, H, ix } = ctx;
  const buf = new PixelBuffer(W, H);
  const gate = opts.force ? 1 : { day: 0, sunset: 0.3, dawn: 0.3, night: 1 }[ctx.tod];
  const d = density * gate;
  if (d <= 0) return buf;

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

  const bright = ix("stars", 2);
  const dim = ix("stars", 1);
  const faint = ix("stars", 0);
  const warm = ix("sun", ctx.top("sun") - 1);
  const q = ctx.era.quantum;
  const cell = 4 * q;

  const maxY = Math.floor(H * (opts.maxYFrac ?? 0.75));
  for (let cy = 0; cy * cell < maxY; cy++) {
    for (let cx = 0; cx * cell < W; cx++) {
      const yFrac = (cy * cell) / maxY;
      const extinct = 1 - 0.65 * yFrac * yFrac;
      const clusterMod = Math.pow(0.5 + 0.5 * cluster(cx * cell, cy * cell), 1.8);
      if (hash01(cx, cy, sExist) >= d * 0.6 * clusterMod * extinct) continue;

      const j = hash01(cx, cy, sJitter);
      const x = cx * cell + qz(Math.floor((j * 16) % 4) * q, q);
      const y = cy * cell + qz((Math.floor(j * 4) % 4) * q, q);
      const r = hash01(cx, cy, sClass);
      const put = (px: number, py: number, v: number): void => {
        for (let oy = 0; oy < q; oy++) for (let ox = 0; ox < q; ox++) buf.set(px + ox, py + oy, v);
      };
      if (r < 0.55) {
        put(x, y, faint);
      } else if (r < 0.82) {
        put(x, y, dim);
      } else if (r < 0.94 || q === 2) {
        put(x, y, bright);
      } else if (r < 0.975) {
        // plus-shape "diffraction" star (1px era only)
        put(x, y, bright);
        put(x + 1, y, dim);
        put(x - 1, y, dim);
        put(x, y + 1, dim);
        put(x, y - 1, dim);
      } else {
        put(x, y, warm);
      }
    }
  }
  return buf;
}

// ---- celestial body --------------------------------------------------------

/**
 * Phase construction. Two different rules, because two different shapes:
 *
 * - gibbous/half use the terminator's true projection. The day/night boundary
 *   is a great circle; seen face-on it projects to an ellipse, so lit is
 *   `along > k·sqrt(1 - perp²)`. k = -0.5 gibbous, k = 0 straight-edged half.
 * - crescent uses the classic icon construction: a disc minus a second disc,
 *   slightly smaller and offset toward the dark side. Its inner edge is a
 *   CIRCULAR arc, which is what gives the crescent its horns. The terminator
 *   ellipse at crescent thinness is much flatter and reads as a comma.
 */
const GIBBOUS_K = -0.5;

/** Inner (subtracted) disc radius as a fraction of the moon's, for crescents. */
const CRESCENT_INNER = 0.92;

/**
 * A pixel-art celestial body is an ICON, not a rendered sphere: one flat fill,
 * a hard silhouette, a couple of darker marks. There is deliberately no limb
 * darkening, no soft terminator and no gradient — each of those stacks another
 * value onto a shape a few pixels across and muddies it. Two values total:
 * the body, and craters/maria one step down.
 */
export function celestialLayer(ctx: BgCtx, spec: CelestialSpec): PixelBuffer {
  const buf = new PixelBuffer(ctx.W, ctx.H);
  if (spec.kind === "none") return buf;
  const q = ctx.era.quantum;

  // Rasterize as a D-wide box sampled at block centres, so even diameters are
  // actually even (a -R..R loop always yields an odd 2R+1 and puts a single
  // pixel at the poles).
  const D = Math.max(3, Math.round(spec.sizePx / q) * q);
  const rr = D / 2;
  const x0 = qz(Math.round(spec.px * ctx.W) - Math.floor(D / 2), q);
  const y0 = qz(Math.round(spec.py * ctx.H) - Math.floor(D / 2), q);

  // Light axis (unit): from the scene's light side, slightly from above.
  const lm = Math.hypot(0.85, 0.53);
  const ux = (ctx.lightX * 0.85) / lm;
  const uy = -0.53 / lm;

  const ramp = spec.kind === "sun" ? "sun" : "moon";
  const top = ctx.top(ramp);
  const phase = spec.kind === "moon" ? spec.phase : "full";

  // Crescent geometry: thickness at the widest point, then the offset that
  // achieves it. Never thinner than a few detail units or it stops reading.
  const thick = Math.max(2.5 * q, 0.34 * rr);
  const innerR = CRESCENT_INNER * rr;
  const offset = thick - rr + innerR;

  const isLit = (sx: number, sy: number): boolean => {
    if (phase === "full") return true;
    if (phase === "crescent") {
      return Math.hypot(sx + ux * offset, sy + uy * offset) > innerR;
    }
    const nx = sx / rr;
    const ny = sy / rr;
    const along = nx * ux + ny * uy;
    const perp = -nx * uy + ny * ux;
    const k = phase === "half" ? 0 : GIBBOUS_K;
    return along >= k * Math.sqrt(Math.max(0, 1 - perp * perp));
  };

  // Maria read as seas only when there is room for a shape; smaller than this
  // they are indistinguishable from damage to the silhouette.
  const maria = makeValueNoise2(`${ctx.rng.seed}/maria`);
  const mScale = 3.4 / Math.max(6, D);
  const hasMaria = spec.kind === "moon" && D >= 28 && phase !== "crescent";

  for (let j = 0; j < D; j += q) {
    for (let i = 0; i < D; i += q) {
      const sx = i + q / 2 - rr;
      const sy = j + q / 2 - rr;
      if (sx * sx + sy * sy > rr * rr) continue;
      let shade = top;
      if (spec.kind === "sun") {
        const along = (sx * ux + sy * uy) / rr;
        if (D >= 20 && sx * sx + sy * sy > rr * rr * 0.7 && along < -0.2) shade = top - 1;
      } else {
        if (!isLit(sx, sy)) continue; // night side: nothing drawn at all
        if (hasMaria && sx * sx + sy * sy < rr * rr * 0.64 && maria(sx * mScale + 8, sy * mScale + 8) > 0.63) {
          shade = top - 1;
        }
      }
      const v = ctx.ix(ramp, shade);
      for (let oy = 0; oy < q; oy++) for (let ox = 0; ox < q; ox++) buf.set(x0 + i + ox, y0 + j + oy, v);
    }
  }

  // Craters decorate; they must never eat the silhouette. Below ~16px there is
  // no room for one, and a crescent's body is too narrow to hold any.
  if (spec.kind === "moon" && D >= 16 && phase !== "crescent") {
    const rng = ctx.rng.sub("craters");
    const want = Math.max(2, Math.min(6, Math.round(D / 10)));
    const placed: [number, number, number][] = [];
    for (let attempt = 0; attempt < want * 8 && placed.length < want; attempt++) {
      // Radius in detail units (px at 16-bit, 2px blocks at 8-bit). A 16-bit
      // crater must be ≥2 units: radius 1 rasterizes to a 5-pixel plus glyph.
      const minU = q === 1 ? 2 : 1;
      const fitU = Math.min(q === 1 ? 3 : 2, Math.floor((rr * 0.2) / q));
      if (fitU < minU) break;
      const u = Math.min(fitU, minU + Math.floor(Math.pow(rng.float(0, 1), 2) * 2.2));
      const cr = u * q;
      const a = rng.float(0, Math.PI * 2);
      const dist = Math.sqrt(rng.float(0, 1)) * (rr - cr - 1);
      const mx = Math.cos(a) * dist;
      const my = Math.sin(a) * dist;
      // The whole crater must sit inside the lit region and clear of the limb.
      if (Math.hypot(mx, my) + cr > rr - 1) continue;
      if (!isLit(mx + ux * cr * 1.4, my + uy * cr * 1.4)) continue;
      if (!isLit(mx - ux * cr * 1.4, my - uy * cr * 1.4)) continue;
      // Generous spacing — craters that touch merge into one amoeba blob.
      if (placed.some(([px, py, pr]) => Math.hypot(px - mx, py - my) < pr + cr + 3 * q)) continue;
      placed.push([mx, my, cr]);

      for (let jj = -u; jj <= u; jj++) {
        for (let ii = -u; ii <= u; ii++) {
          // 16-bit rasterizes a disc; at the 8-bit quantum a disc this small
          // degenerates into a ✕ of axis blocks, so use a corner-clipped
          // square — chunky, and round enough at 2px granularity.
          const inside =
            q === 1 ? ii * ii + jj * jj <= u * u : u < 2 || Math.abs(ii) + Math.abs(jj) <= u + 1;
          if (!inside) continue;
          const px = qz(Math.round(mx + rr) + ii * q, q) + x0;
          const py = qz(Math.round(my + rr) + jj * q, q) + y0;
          const slot = ctx.pal.palette.slot(buf.get(px, py));
          if (!slot || slot.ramp.name !== "moon") continue;
          // Flat mark, one step down — no lit rim. A rim highlight would put a
          // third value on a shape only a few pixels across.
          const v = ctx.ix("moon", top - 1);
          for (let oy = 0; oy < q; oy++) for (let ox = 0; ox < q; ox++) buf.set(px + ox, py + oy, v);
        }
      }
    }
  }
  return buf;
}

// ---- clouds ----------------------------------------------------------------

export type CloudStyle = "cumulus" | "stratus" | "cirrus";

interface CloudRow {
  yFrac: number;
  h: number;
  wavelength: number;
  billow: boolean;
}

/**
 * Discrete cloud rows instead of one tall field: each row is its own periodic
 * fBm strip with a flat-base/puffy-top profile — stacked cumulus, thin long
 * stratus sheets, wispy cirrus streaks. Self-shadow shading: open sky below a
 * pixel ⇒ dark base, open above ⇒ lit crown.
 */
export function cloudsLayer(ctx: BgCtx, style: CloudStyle, cover: number, scale: number): PixelBuffer {
  const { W, H, ix, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  if (cover <= 0) return buf;
  const q = ctx.era.quantum;

  const rows: CloudRow[] =
    style === "cumulus"
      ? [
          { yFrac: 0.08, h: 0.14 * H, wavelength: 90, billow: true },
          { yFrac: 0.24, h: 0.12 * H, wavelength: 110, billow: true },
          { yFrac: 0.4, h: 0.1 * H, wavelength: 130, billow: true },
        ]
      : style === "stratus"
        ? [
            { yFrac: 0.12, h: 0.05 * H, wavelength: 200, billow: false },
            { yFrac: 0.26, h: 0.06 * H, wavelength: 170, billow: false },
            { yFrac: 0.42, h: 0.05 * H, wavelength: 220, billow: false },
          ]
        : [
            { yFrac: 0.1, h: 0.03 * H, wavelength: 260, billow: false },
            { yFrac: 0.22, h: 0.025 * H, wavelength: 300, billow: false },
            { yFrac: 0.34, h: 0.03 * H, wavelength: 240, billow: false },
          ];

  const a = style === "cirrus" ? 0.66 - cover * 0.3 : 0.6 - cover * 0.34;
  const softness = 0.2;
  const shades = ctx.era.cloudShades;
  const topShade = ctx.top("clouds");

  rows.forEach((row, ri) => {
    const y0 = Math.round(row.yFrac * H);
    const bandH = Math.max(4, Math.round(row.h));
    const wl = row.wavelength * scale;
    const fbm = makePeriodicFbm2(`${ctx.rng.seed}/clouds${ri}`, {
      loopW: W,
      cyclesX: Math.max(1, Math.round(W / wl)),
      wavelengthY: Math.max(8, wl / 5),
      octaves: row.billow ? 4 : 3,
      billow: row.billow,
    });

    const dens = new Float32Array(W * bandH);
    for (let by = 0; by < bandH; by++) {
      const hn = 1 - by / bandH; // 1 at strip top, 0 at flat base
      const prof =
        style === "cumulus"
          ? smoothstep(0, 0.12, 1 - hn) * (1 - smoothstep(0.72, 1, hn)) + smoothstep(0.85, 1, 1 - hn) * -1
          : style === "stratus"
            ? Math.sin(Math.PI * (1 - hn)) ** 0.6
            : Math.sin(Math.PI * (1 - hn)) ** 0.4;
      const profile = style === "cumulus" ? smoothstep(0, 0.55, hn) * (1 - smoothstep(0.9, 1, hn)) + 0.35 : prof;
      for (let x = 0; x < W; x++) {
        const n = fbm(qz(x, q), qz(y0 + by, q));
        dens[by * W + x] = clamp01((n * profile - a) / softness);
      }
    }
    // Flat cumulus base: kill densities in the bottom 15% unless the column
    // is solid right above — bases resolve to a shared line, tops stay puffy.
    if (style === "cumulus") {
      const baseRows = Math.max(1, Math.round(bandH * 0.15));
      for (let by = bandH - baseRows; by < bandH; by++)
        for (let x = 0; x < W; x++)
          if (dens[(bandH - baseRows - 1) * W + x] <= 0) dens[by * W + x] = 0;
    }

    const at = (x: number, by: number): number =>
      by < 0 || by >= bandH ? 0 : dens[by * W + (((x % W) + W) % W)];

    for (let by = 0; by < bandH; by++) {
      const y = y0 + by;
      for (let x = 0; x < W; x++) {
        const d = at(x, by);
        if (d <= 0) continue;
        if (q === 1 && d < 0.2 && ditherPick(dither, x, y, 1 - d / 0.2) === 1) continue;
        let shade: number;
        if (shades <= 1 || style === "cirrus") {
          shade = topShade;
        } else if (shades === 2) {
          shade = at(x, by + 3) <= 0 ? topShade - 1 : topShade;
        } else {
          const openBelow = at(x, by + 3 * q) <= 0;
          const openAbove = at(x, by - 3 * q) <= 0;
          shade = openBelow && !openAbove ? topShade - 2 : openAbove ? topShade : topShade - 1;
        }
        buf.set(x, y, ix("clouds", Math.max(1, shade)));
      }
    }
  });
  return buf;
}

// ---- fog bands -------------------------------------------------------------

/**
 * A band of air between two planes — NOT a curtain over everything below one.
 *
 * v2 (and the first v3 pass) filled from the fog line to the canvas bottom in
 * the horizon's lightest shade. Wherever the next plane's ridge dipped, that
 * fill showed through as a flat near-white slab, which is the "fog wall" the
 * craft spec calls out. So: a bounded band, one step lighter than the sky
 * behind it, with a dithered top edge and a dithered tail that thins to
 * nothing. Bounded and dithered, it reads as distance; solid, it reads as a
 * wall.
 */
export function fogLayer(ctx: BgCtx, topFrac: number, name: string, heightFrac = 0.075): PixelBuffer {
  const { W, H, ix, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const top = Math.round(topFrac * H);
  // Relative to the sky at this height: mist is the air lit slightly brighter
  // than what is behind it, never the brightest color in the palette — and it
  // comes from the desaturated `haze` ramp, not from `sky` (see derive.ts).
  const fill = ix("haze", Math.min(ctx.top("haze"), skyBandAt(ctx, top) + 1));
  const solid = Math.max(3, Math.round(heightFrac * H));
  const tail = Math.max(4, Math.round(solid * 1.4));
  const edge = 4;
  const wobble = makePeriodicFbm1(`${ctx.rng.seed}/${name}`, {
    loopW: W,
    cycles: Math.max(2, Math.round(W / 90)),
    octaves: 2,
  });
  for (let x = 0; x < W; x++) {
    const yTop = top + Math.round((wobble(x) - 0.5) * 6);
    const yEnd = Math.min(H, yTop + solid + tail);
    for (let y = Math.max(0, yTop); y < yEnd; y++) {
      const e = y - yTop;
      // Dithered in at the top edge…
      if (e < edge && ditherPick(dither, x, y, e / edge) === 0) continue;
      // …and dithered out over the tail, so the band has no hard bottom.
      if (e >= solid && ditherPick(dither, x, y, 1 - (e - solid) / tail) === 0) continue;
      buf.set(x, y, fill);
    }
  }
  return buf;
}

// ---- nebula (space) --------------------------------------------------------

/** Two overlapping fBm gas fields in the accent hues, thresholded to blobs. */
export function nebulaLayer(ctx: BgCtx, cover: number): PixelBuffer {
  const { W, H, ix, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  if (cover <= 0) return buf;
  const q = ctx.era.quantum;
  const fields: [string, number][] = [
    ["accentA", 0],
    ["accentB", 0.35],
  ];
  const a = 0.68 - cover * 0.22;
  fields.forEach(([rampName, yShift], fi) => {
    const fbm = makePeriodicFbm2(`${ctx.rng.seed}/nebula${fi}`, {
      loopW: W,
      cyclesX: Math.max(2, Math.round(W / 150)),
      wavelengthY: 70,
      octaves: 4,
      billow: fi === 1,
    });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const n = fbm(qz(x, q), qz(y + yShift * H, q));
        const v = (n - a) / 0.25;
        if (v <= 0) continue;
        if (q === 1 && v < 0.5 && ditherPick(dither, x, y, 1 - v / 0.5) === 1) continue;
        const shade = v > 1.1 ? 2 : v > 0.55 ? 1 : 0;
        buf.set(x, y, ix(rampName, shade));
      }
    }
  });
  return buf;
}

// ---- particle weather ------------------------------------------------------

export type PrecipKind = "snow" | "embers" | "fireflies";

/** Deterministic cell-scatter particles between two height fractions. */
export function precipLayer(
  ctx: BgCtx,
  kind: PrecipKind,
  amount: number,
  y0Frac = 0,
  y1Frac = 1,
): PixelBuffer {
  const { W, H, ix } = ctx;
  const buf = new PixelBuffer(W, H);
  if (amount <= 0) return buf;
  const q = ctx.era.quantum;
  const cell = kind === "fireflies" ? 12 : 6 * q;
  const sExist = streamSeed(`${ctx.rng.seed}/${kind}`, "exist");
  const sPos = streamSeed(`${ctx.rng.seed}/${kind}`, "pos");
  const chance = { snow: 0.5, embers: 0.22, fireflies: 0.3 }[kind] * amount;
  const y0 = Math.floor(y0Frac * H);
  const y1 = Math.floor(y1Frac * H);

  for (let cy = Math.floor(y0 / cell); cy * cell < y1; cy++) {
    for (let cx = 0; cx * cell < W; cx++) {
      if (hash01(cx, cy, sExist) >= chance) continue;
      const j = hash01(cx, cy, sPos);
      const x = qz(cx * cell + Math.floor(j * cell) % cell, q);
      const y = qz(cy * cell + Math.floor(j * 7919) % cell, q);
      if (y < y0 || y >= y1) continue;
      const v =
        kind === "snow" ? ix("stars", 2) : kind === "embers" ? ix("lava", ctx.top("lava")) : ix("glow", 2);
      for (let oy = 0; oy < q; oy++) for (let ox = 0; ox < q; ox++) buf.set(x + ox, y + oy, v);
      if (kind === "fireflies" && q === 1) {
        buf.set(x + 1, y, ix("glow", 0));
        buf.set(x - 1, y, ix("glow", 0));
      }
    }
  }
  return buf;
}
