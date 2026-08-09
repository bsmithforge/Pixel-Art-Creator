// Individual parallax layers. Each is generated into its own full-size buffer
// (transparent except its content) so they export separately for scrolling.

import { PixelBuffer } from "../../pixelbuffer";
import type { Palette } from "../../palette";
import type { Rng } from "../../rng";
import { makeFbm2, ridgeline } from "../../noise";
import type { DitherMode, Role, StyleProfile } from "../../style/profile";
import { autoShade, ditherPick } from "../../style/passes";

export interface LayerCtx {
  W: number;
  H: number;
  rng: Rng;
  style: StyleProfile;
  palette: Palette;
  idx: (role: Role, shade: number) => number;
  dither: DitherMode;
}

function rampLen(ctx: LayerCtx, role: Role): number {
  return ctx.palette.rampLength(ctx.style.roles[role]);
}

function fillCircle(buf: PixelBuffer, cx: number, cy: number, r: number, v: number): void {
  const R = Math.ceil(r);
  const icx = Math.round(cx);
  const icy = Math.round(cy);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy <= r * r) buf.set(icx + dx, icy + dy, v);
    }
  }
}

/** Vertical gradient through the sky ramp, dark zenith → light horizon. */
export function skyLayer(ctx: LayerCtx): PixelBuffer {
  const { W, H, idx, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  const shades = rampLen(ctx, "sky");
  for (let y = 0; y < H; y++) {
    const t = H <= 1 ? 0 : y / (H - 1);
    const p = t * (shades - 1);
    const base = Math.min(shades - 2, Math.floor(p));
    const frac = p - base;
    for (let x = 0; x < W; x++) {
      buf.set(x, y, idx("sky", base + ditherPick(dither, x, y, frac)));
    }
  }
  return buf;
}

export function starsLayer(ctx: LayerCtx, density: number): PixelBuffer {
  const buf = new PixelBuffer(ctx.W, ctx.H);
  if (density <= 0) return buf;
  const rng = ctx.rng.sub("stars");
  const count = Math.floor((density * ctx.W * ctx.H) / 300);
  const top = ctx.idx("stars", rampLen(ctx, "stars") - 1);
  const dim = ctx.palette.shift(top, -1);
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, ctx.W - 1);
    // Bias stars toward the top of the frame, thinning near the horizon.
    const y = Math.floor(Math.pow(rng.next(), 1.4) * ctx.H * 0.8);
    const bright = rng.chance(0.3);
    buf.set(x, y, bright ? top : dim);
    if (bright && rng.chance(0.25)) {
      buf.set(x + 1, y, dim);
      buf.set(x - 1, y, dim);
      buf.set(x, y + 1, dim);
      buf.set(x, y - 1, dim);
    }
  }
  return buf;
}

export function celestialLayer(
  ctx: LayerCtx,
  kind: "none" | "sun" | "moon",
  sizePx: number,
  px: number,
  py: number,
): PixelBuffer {
  const buf = new PixelBuffer(ctx.W, ctx.H);
  if (kind === "none") return buf;
  const rng = ctx.rng.sub("celestial");
  const r = sizePx / 2;
  const cx = Math.round(px * ctx.W);
  const cy = Math.round(py * ctx.H);
  const R = Math.ceil(r * 1.5);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy);
      const x = cx + dx;
      const y = cy + dy;
      if (d <= r) {
        const s = d < r * 0.55 ? 3 : d < r * 0.82 ? 2 : 1;
        buf.set(x, y, ctx.idx("celestial", s));
      } else if (kind === "sun" && d <= r * 1.4) {
        // Dithered corona fading outward.
        const t = (d - r) / (r * 0.4);
        if (ditherPick(ctx.dither, x, y, t) === 0) buf.set(x, y, ctx.idx("celestial", 0));
      }
    }
  }
  if (kind === "moon") {
    const craters = rng.int(2, 4);
    for (let i = 0; i < craters; i++) {
      const a = rng.float(0, Math.PI * 2);
      const dist = rng.float(0.15, 0.62) * r;
      const cr = Math.max(1, rng.float(0.1, 0.24) * r);
      fillCircle(buf, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, cr, ctx.idx("celestial", 1));
    }
  }
  return buf;
}

export function cloudsLayer(ctx: LayerCtx, cover: number, scale: number, stretch: number): PixelBuffer {
  const buf = new PixelBuffer(ctx.W, ctx.H);
  if (cover <= 0) return buf;
  const fbm = makeFbm2(`${ctx.rng.seed}/clouds`, { octaves: 4 });
  const y0 = 0.04 * ctx.H;
  const y1 = 0.55 * ctx.H;
  const thr = 1 - cover * 0.62;
  for (let y = Math.floor(y0); y < y1; y++) {
    // Soft vertical falloff so the altitude band has no hard cut.
    const band = Math.min((y - y0) / (0.12 * ctx.H), (y1 - y) / (0.18 * ctx.H), 1);
    if (band <= 0) continue;
    for (let x = 0; x < ctx.W; x++) {
      const raw = fbm(x / (22 * scale * stretch), y / (22 * scale));
      // fBm clusters near 0.5 — stretch contrast so thresholds bite.
      const n = Math.max(0, Math.min(1, 0.5 + (raw - 0.5) * 3)) * band;
      if (n <= thr) continue;
      const depth = (n - thr) / Math.max(1e-6, 1 - thr);
      const s = depth > 0.55 ? 3 : depth > 0.22 ? 2 : 1;
      buf.set(x, y, ctx.idx("clouds", s));
    }
  }
  // Lit tops, shadowed undersides.
  return autoShade(buf, ctx.palette, ctx.style.lightDir, { edges: "solid" });
}

export interface RidgeSpec {
  name: string;
  role: Role;
  /** Base height as a fraction of canvas height. */
  heightFrac: number;
  /** Peak amplitude as a fraction of canvas height. */
  amp: number;
  /** Noise feature width in pixels — bigger is smoother. */
  scale: number;
  /** Which shade fills the silhouette (haze: far = lighter). */
  fillShade: number;
  /** 0..1 amount of darker speckle texture below the crest. */
  texture: number;
}

export function ridgeLayer(ctx: LayerCtx, spec: RidgeSpec): PixelBuffer {
  const heights = ridgeline(`${ctx.rng.seed}/${spec.name}`, ctx.W, { scale: spec.scale, octaves: 4 });
  const buf = new PixelBuffer(ctx.W, ctx.H);
  const fillIdx = ctx.idx(spec.role, spec.fillShade);
  const darkIdx = ctx.palette.shift(fillIdx, -1);
  const tex = spec.texture > 0 ? makeFbm2(`${ctx.rng.seed}/${spec.name}-tex`, { octaves: 3 }) : null;
  for (let x = 0; x < ctx.W; x++) {
    const hFrac = spec.heightFrac + (heights[x] - 0.5) * 2 * spec.amp;
    const yTop = Math.round(ctx.H * (1 - hFrac));
    for (let y = Math.max(0, yTop); y < ctx.H; y++) {
      let v = fillIdx;
      if (tex && y > yTop + 2) {
        const t = tex(x / 9, y / 9);
        if (t > 1 - spec.texture * 0.55) v = darkIdx;
      }
      buf.set(x, y, v);
    }
  }
  // Crest highlight; solid edges so the canvas border doesn't read as lit.
  return autoShade(buf, ctx.palette, ctx.style.lightDir, { edges: "solid" });
}
