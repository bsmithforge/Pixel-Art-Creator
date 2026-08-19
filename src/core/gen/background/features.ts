// Structural content: the things that make a theme read as a place rather
// than recolored ridges — buildings with lit windows, trees, cacti,
// stalactites, reeds, crystals, smoke plumes, planets. Everything is drawn
// from deterministic cell scatter over the loop width, so layers stay
// seamlessly tileable and recipes reproducible.

import { PixelBuffer } from "../../pixelbuffer";
import { hash01, makePeriodicFbm1, streamSeed } from "../../noise";
import type { BgCtx } from "./context";
import type { Building } from "./terrain";

const qz = (v: number, q: number): number => (q === 1 ? v : v & ~1);

// ---- windows & rooftops ----------------------------------------------------

export interface WindowOpts {
  /** Chance a window is lit (night city ≈ 0.5–0.7, day ≈ 0.06). */
  litChance: number;
  /** Unlit windows drop this many shades from the wall fill. */
  wallRamp: string;
  wallShade: number;
  /** Grid pitch multiplier (near buildings get larger windows). */
  pitch?: number;
}

/** Stamp a window grid into an already-filled skyline buffer. */
export function drawWindows(
  ctx: BgCtx,
  buf: PixelBuffer,
  buildings: Building[],
  opts: WindowOpts,
): void {
  const { H } = ctx;
  const q = ctx.era.quantum;
  const pitch = Math.max(1, Math.round((opts.pitch ?? 1) * q));
  const sx = 3 * pitch;
  const sy = 4 * pitch;
  const sLit = streamSeed(`${ctx.rng.seed}/windows`, "lit");
  const dark = ctx.ix(opts.wallRamp, Math.max(0, opts.wallShade - 1));
  const litLen = ctx.len("window");

  for (const b of buildings) {
    const margin = 2 * q;
    const cols = Math.floor((b.w - margin * 2) / sx);
    if (cols < 1) continue;
    const yStop = Math.min(H - 2, H * 0.97);
    for (let row = 0; b.top + margin + row * sy + pitch < yStop; row++) {
      for (let col = 0; col < cols; col++) {
        const wx = b.x0 + margin + col * sx;
        const wy = b.top + margin + row * sy;
        const h = hash01(b.x0 * 31 + col, row, sLit);
        const lit = h < opts.litChance;
        const v = lit ? ctx.ix("window", Math.min(litLen - 1, Math.floor(h * 47) % litLen)) : dark;
        for (let oy = 0; oy < pitch; oy++)
          for (let ox = 0; ox < pitch; ox++) buf.set(wx + ox, wy + oy, v);
      }
    }
  }
}

/** Antennas and water towers on near-plane roofs. */
export function drawRooftops(ctx: BgCtx, buf: PixelBuffer, buildings: Building[], fill: number): void {
  const q = ctx.era.quantum;
  if (q === 2) return; // too small for the 8-bit quantum
  const s = streamSeed(`${ctx.rng.seed}/rooftops`, "kind");
  for (const b of buildings) {
    if (b.w < 14) continue;
    const h = hash01(b.x0, b.w, s);
    if (h < 0.35) {
      // antenna: mast + tip
      const x = b.x0 + 3 + Math.floor(h * 20) % Math.max(1, b.w - 6);
      const len = 3 + Math.floor(h * 40) % 4;
      for (let i = 1; i <= len; i++) buf.set(x, b.top - i, fill);
    } else if (h < 0.55 && b.w >= 20) {
      // water tower: box on legs
      const x = b.x0 + Math.floor(h * 100) % (b.w - 8) + 2;
      for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 4; dx++) buf.set(x + dx, b.top - 2 - dy, fill);
      buf.set(x, b.top - 1, fill);
      buf.set(x + 3, b.top - 1, fill);
    }
  }
}

// ---- trees -----------------------------------------------------------------

/** Near-plane trunks under a canopy line: verticals with a branch hint. */
export function trunksLayer(
  ctx: BgCtx,
  canopyBottomFrac: number,
  density: number,
  o: { cell?: number; minW?: number; label?: string } = {},
): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/trunks${o.label ?? ""}`, "at");
  // Few and thick. A near-plane trunk is a major silhouette element; at 2px
  // wide and evenly spaced they read as telephone poles, not a forest.
  const cell = o.cell ?? 44;
  const cells = Math.max(2, Math.round(W / cell));
  const cw = W / cells;
  const yTop = Math.round(canopyBottomFrac * H);
  const dark = ctx.ix("earth", 0);
  const mid = ctx.ix("earth", 1);
  const minW = o.minW ?? 4;

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > 0.25 + density * 0.55) continue;
    const jx = hash01(c, 1, s);
    const x = qz(Math.round((c + 0.15 + jx * 0.7) * cw), q);
    const w = qz(Math.max(minW, Math.round(minW + jx * 3)), q) || minW;
    const lean = q === 1 ? Math.round((hash01(c, 2, s) - 0.5) * 3) : 0;
    for (let y = yTop; y < H; y++) {
      const t = (y - yTop) / Math.max(1, H - yTop);
      const ox = Math.round(lean * t);
      // Root flare: a trunk widens where it meets the ground. Without it the
      // trunk ends in a butt joint and the whole thing reads as a post.
      const flare = t > 0.88 ? Math.round(((t - 0.88) / 0.12) * 2) : 0;
      for (let i = -flare; i < w + flare; i++) {
        const px = ((x + ox + i) % W + W) % W;
        // Bark: the lit edge takes one step up. One column only — a gradient
        // across a 5px trunk is pillow shading.
        buf.set(px, y, i === (ctx.lightX > 0 ? 0 : w - 1) ? mid : dark);
      }
    }
    // Branches: two or three stubs angling up at varied heights. This is what
    // separates a tree from a pole, and it costs a dozen pixels.
    if (q === 1) {
      const branches = 2 + (Math.floor(hash01(c, 3, s) * 3) % 2);
      for (let b = 0; b < branches; b++) {
        const bt = 0.06 + 0.34 * hash01(c, 10 + b, s);
        const by = yTop + Math.round(bt * (H - yTop));
        const dir = hash01(c, 20 + b, s) > 0.5 ? 1 : -1;
        const reach = 4 + Math.floor(hash01(c, 30 + b, s) * 6);
        const bx = dir > 0 ? x + w - 1 : x;
        for (let i = 1; i <= reach; i++) {
          // Angle up as it goes out, so branches read as growth, not spokes.
          const ry = by - Math.round(i * 0.55);
          buf.set(((bx + i * dir) % W + W) % W, ry, dark);
          if (i < reach - 1) buf.set(((bx + i * dir) % W + W) % W, ry + 1, dark);
        }
      }
    }
  }
  return buf;
}

/** A band of conifer silhouettes (triangle stacks), optionally snow-dusted. */
export function coniferBand(
  ctx: BgCtx,
  o: { baseFrac: number; sizePx: number; density: number; shade: number; snow?: boolean },
): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/conifer${o.baseFrac}`, "at");
  const cell = Math.max(10, Math.round(o.sizePx * 0.9));
  const cells = Math.max(2, Math.round(W / cell));
  const cw = W / cells;
  const baseY = Math.round(o.baseFrac * H);
  const fill = ctx.ix("foliage", o.shade);
  const snowIx = ctx.ix("clouds", ctx.top("clouds"));

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > o.density) continue;
    const jx = hash01(c, 1, s);
    const size = Math.round(o.sizePx * (0.7 + 0.6 * hash01(c, 2, s)));
    const cx = qz(Math.round((c + 0.2 + jx * 0.6) * cw), q);
    const by = baseY + Math.round((hash01(c, 3, s) - 0.3) * 4);
    for (let dy = 0; dy < size; dy++) {
      const t = dy / size; // 0 at tip
      const half = Math.max(q - 1, Math.round(((t * 0.8 + 0.08) * size) / 2));
      const y = by - size + dy;
      for (let dx = -half; dx <= half; dx++) {
        const x = ((cx + dx) % W + W) % W;
        const snowy = o.snow && (dx - dy) * ctx.lightX < -half * 0.6 && dy % 3 !== 2;
        buf.set(x, y, snowy ? snowIx : fill);
      }
    }
  }
  return buf;
}

/** Saguaro cacti: trunk + up-bent arms, sparse. */
export function cactiBand(ctx: BgCtx, baseFrac: number, density: number): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/cacti`, "at");
  const cells = Math.max(2, Math.round(W / 46));
  const cw = W / cells;
  const baseY = Math.round(baseFrac * H);
  const fill = ctx.ix("foliage", 0);

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > density * 0.75) continue;
    const x = qz(Math.round((c + 0.2 + hash01(c, 1, s) * 0.6) * cw), q);
    const h = Math.round(10 + hash01(c, 2, s) * 10);
    const w = 2 * q;
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) buf.set((x + dx) % W, baseY - dy, fill);
    // arms
    const arms = hash01(c, 3, s) > 0.35 ? 2 : 1;
    for (let a = 0; a < arms; a++) {
      const dir = a === 0 ? 1 : -1;
      const ay = baseY - Math.round(h * (0.45 + 0.2 * hash01(c, 4 + a, s)));
      const reach = 2 + q;
      const rise = 3 + Math.round(hash01(c, 6 + a, s) * 4);
      for (let i = 1; i <= reach; i++) buf.set(((x + (dir > 0 ? w - 1 + i : -i)) % W + W) % W, ay, fill);
      const ax = ((x + (dir > 0 ? w - 1 + reach : -reach)) % W + W) % W;
      for (let i = 0; i < rise; i++) {
        buf.set(ax, ay - i, fill);
        if (q === 2) buf.set((ax + 1) % W, ay - i, fill);
      }
    }
  }
  return buf;
}

/**
 * Small props sitting ON a heightfield surface — meadow flowers, desert
 * rocks. Cell scatter over the loop width so the layer stays tileable, and
 * every prop is planted on the terrain's own top pixel so nothing floats.
 * Props are 1–2 px: at that size they are color accents, not objects, so
 * they get one flat value each (craft spec: two values is the budget for a
 * small object, and these do not even earn two).
 */
export function surfaceScatter(
  ctx: BgCtx,
  heights: Int32Array,
  o: { ramp: string; density: number; spread: number; size?: number; cell?: number },
): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const size = Math.max(q, (o.size ?? 1) * q);
  const s = streamSeed(`${ctx.rng.seed}/scatter${o.ramp}`, "at");
  const cell = o.cell ?? Math.max(4, Math.round(14 / Math.max(0.2, o.density)));
  const cells = Math.max(2, Math.round(W / cell));
  const cw = W / cells;
  const top = ctx.top(o.ramp);

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > o.density) continue;
    const clump = 1 + Math.floor(hash01(c, 1, s) * o.spread);
    for (let k = 0; k < clump; k++) {
      const x = qz(Math.round((c + 0.15 + hash01(c, 2 + k, s) * 0.7) * cw), q) % W;
      const surface = heights[((x % W) + W) % W];
      if (surface >= H || surface < 0) continue;
      // Sit the prop just below the silhouette edge so it reads as growing
      // out of the surface rather than hovering over it.
      const y = surface + q + Math.floor(hash01(c, 6 + k, s) * 3) * q;
      const shade = hash01(c, 9 + k, s) > 0.5 ? top : Math.max(0, top - 1);
      for (let oy = 0; oy < size; oy++)
        for (let ox = 0; ox < size; ox++) buf.set((x + ox) % W, y + oy, ctx.ix(o.ramp, shade));
    }
  }
  return buf;
}

// ---- cave formations -------------------------------------------------------

/** Spikes hanging from a ceiling edge (or rising from a floor with flip). */
export function spikesLayer(
  ctx: BgCtx,
  edge: Int32Array,
  o: { density: number; maxLen: number; ramp: string; shade: number; up?: boolean },
): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/spikes${o.up ? "up" : "dn"}`, "at");
  const cells = Math.max(4, Math.round(W / (14 * q)));
  const cw = W / cells;
  const fill = ctx.ix(o.ramp, o.shade);

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > o.density) continue;
    const x = qz(Math.round((c + 0.2 + hash01(c, 1, s) * 0.6) * cw), q);
    const len = Math.round(o.maxLen * (0.35 + 0.65 * hash01(c, 2, s)));
    const baseW = Math.max(q, Math.round(len * 0.38));
    const ex = edge[((x % W) + W) % W];
    for (let i = 0; i < len; i++) {
      const half = Math.max(0, Math.round(baseW * (1 - i / len)) - 1);
      const y = o.up ? ex - i : ex + i;
      for (let dx = -half; dx <= half; dx++) buf.set(((x + dx) % W + W) % W, y, fill);
    }
  }
  return buf;
}

/** Emissive crystal clusters sitting on a floor line. */
export function crystalsLayer(ctx: BgCtx, floorFrac: number, density: number): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/crystals`, "at");
  const cells = Math.max(3, Math.round(W / 40));
  const cw = W / cells;
  const floorY = Math.round(floorFrac * H);

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > density * 0.7) continue;
    const cx = qz(Math.round((c + 0.2 + hash01(c, 1, s) * 0.6) * cw), q);
    const shards = 1 + (Math.floor(hash01(c, 2, s) * 3) % 3);
    for (let k = 0; k < shards; k++) {
      const x = cx + (k - 1) * (2 + q);
      const h = Math.round((5 + hash01(c, 3 + k, s) * 6) * (k === 1 ? 1.3 : 0.8));
      const by = floorY + Math.round(hash01(c, 6 + k, s) * 2);
      for (let dy = 0; dy < h; dy++) {
        const half = Math.max(0, Math.round(((1 - dy / h) * (2 + q)) / 2));
        for (let dx = -half; dx <= half; dx++) {
          const shade = dx === 0 && dy > h * 0.3 ? 2 : dy < h * 0.4 ? 2 : 1;
          buf.set(((x + dx) % W + W) % W, by - dy, ctx.ix("crystal", shade));
        }
      }
      if (q === 1) buf.set(((x) % W + W) % W, by - h - 1, ctx.ix("crystal", 0));
    }
  }
  return buf;
}

// ---- wetland ---------------------------------------------------------------

/** Reeds along a waterline: leaning 1px stalks with seed heads. */
export function reedsLayer(ctx: BgCtx, waterFrac: number, density: number): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const s = streamSeed(`${ctx.rng.seed}/reeds`, "at");
  const cells = Math.max(4, Math.round(W / 16));
  const cw = W / cells;
  const waterY = Math.round(waterFrac * H);
  const stalk = ctx.ix("foliage", 1);
  const head = ctx.ix("earth", 1);

  for (let c = 0; c < cells; c++) {
    if (hash01(c, 0, s) > density * 0.8) continue;
    const count = 1 + (Math.floor(hash01(c, 1, s) * 4) % 3);
    for (let k = 0; k < count; k++) {
      const x = qz(Math.round((c + 0.15 + hash01(c, 2 + k, s) * 0.7) * cw), q);
      const h = Math.round(5 + hash01(c, 5 + k, s) * 7);
      const lean = q === 1 ? (hash01(c, 8 + k, s) > 0.5 ? 1 : -1) : 0;
      for (let i = 0; i < h; i++) {
        const ox = i > h * 0.6 ? lean : 0;
        buf.set(((x + ox) % W + W) % W, waterY - i, stalk);
      }
      if (q === 1 && hash01(c, 11 + k, s) > 0.4) {
        for (let i = 0; i < 3; i++) buf.set(((x + lean) % W + W) % W, waterY - h - i, head);
      }
    }
  }
  return buf;
}

// ---- volcano / space -------------------------------------------------------

/** Rising smoke plume above a vent — a focal, non-looping element. */
export function plumeLayer(ctx: BgCtx, ventXFrac: number, ventYFrac: number): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const wob = makePeriodicFbm1(`${ctx.rng.seed}/plume`, { loopW: H, cycles: 3, octaves: 2 });
  const vx = ventXFrac * W;
  const vy = ventYFrac * H;
  const topY = Math.max(2, H * 0.06);
  const drift = -ctx.lightX; // smoke drifts downwind
  const smokeTop = ctx.top("smoke");

  for (let y = Math.round(vy); y >= topY; y--) {
    const t = (vy - y) / (vy - topY); // 0 at vent → 1 at top
    const cx = vx + drift * t * t * W * 0.09 + (wob(y) - 0.5) * (3 + t * 10);
    const half = Math.max(q, Math.round((1.5 + t * t * 11) * q));
    for (let dx = -half; dx <= half; dx++) {
      const x = Math.round(cx + dx);
      if (x < 0 || x >= W) continue;
      const edge = Math.abs(dx) / (half || 1);
      if (t > 0.6 && wob(y * 3 + dx) < 0.3 + edge * 0.4) continue; // ragged top
      const shade = edge > 0.6 ? Math.max(0, smokeTop - 1) : smokeTop;
      buf.set(qz(x, q), qz(y, q), ctx.ix("smoke", shade));
    }
  }
  return buf;
}

/**
 * Lava fissures glowing through a dark basalt plane.
 *
 * Thresholding a noise field (`vein(x + y·2)`) is what the first pass did, and
 * it produced long parallel diagonal stripes — noise generating an object,
 * which the craft spec forbids. A fissure is a CONSTRUCTION: a crack opens at
 * the rock surface and runs roughly downhill, wandering a pixel at a time,
 * occasionally forking, and it is one pixel of hot core with a warm edge. So
 * walk the cracks once into a mask and let the fill look them up.
 *
 * Returns an overlay hook for `fillSilhouette` (absolute palette indices).
 */
export function fissureOverlay(
  ctx: BgCtx,
  name: string,
  heights: Int32Array,
  density: number,
): (x: number, y: number, depth: number) => number | null {
  const { W, H } = ctx;
  const q = ctx.era.quantum;
  const mask = new Uint8Array(W * H); // 0 none · 1 warm edge · 2 hot core
  const rng = ctx.rng.sub(`${name}-fissure`);
  const hot = ctx.ix("lava", ctx.top("lava"));
  const warm = ctx.ix("lava", Math.max(0, ctx.top("lava") - 2));

  const put = (x: number, y: number, v: number): void => {
    const px = ((x % W) + W) % W;
    if (y < 0 || y >= H) return;
    const i = y * W + px;
    if (mask[i] < v) mask[i] = v;
  };

  /** One crack: start just under the surface, wander downhill, sometimes fork. */
  const walk = (x0: number, y0: number, len: number, depth: number): void => {
    let x = x0;
    let y = y0;
    for (let i = 0; i < len; i += q) {
      put(x, y, 2);
      // A warm edge on one side only — a symmetric halo reads as a tube.
      put(x + q, y, 1);
      if (rng.chance(0.25)) put(x - q, y, 1);
      // Wander: mostly down, sometimes sideways, so the crack is jagged
      // rather than ruled.
      const r = rng.float(0, 1);
      if (r < 0.3) x += q;
      else if (r < 0.6) x -= q;
      y += q;
      if (y >= H) return;
      // Forks thin out fast, and only near the top, or the plane turns to lace.
      if (depth < 2 && i > len * 0.2 && rng.chance(0.05)) {
        walk(x, y, len * 0.45, depth + 1);
      }
    }
  };

  const count = Math.max(1, Math.round((W / 130) * (0.4 + density)));
  for (let k = 0; k < count; k++) {
    const x0 = rng.int(0, W - 1);
    const surface = heights[((x0 % W) + W) % W];
    walk(x0, surface + q * rng.int(1, 3), Math.round(H * rng.float(0.12, 0.36)), 0);
  }

  return (x, y, depth) => {
    if (depth < 1) return null; // never break the silhouette edge
    const v = mask[y * W + (((x % W) + W) % W)];
    return v === 2 ? hot : v === 1 ? warm : null;
  };
}

/** Banded gas-giant planet with an optional ring; drawn as a focal element. */
export function planetLayer(
  ctx: BgCtx,
  o: { px: number; py: number; sizePx: number; ring: boolean },
): PixelBuffer {
  const { W, H } = ctx;
  const buf = new PixelBuffer(W, H);
  const q = ctx.era.quantum;
  const r = o.sizePx / 2;
  const cx = qz(Math.round(o.px * W), q);
  const cy = qz(Math.round(o.py * H), q);
  const R = Math.ceil(r);
  const bands = makePeriodicFbm1(`${ctx.rng.seed}/planet`, { loopW: Math.max(8, R * 2), cycles: 3, octaves: 2 });
  const len = ctx.len("accentA");

  for (let dy = -R; dy <= R; dy += q) {
    for (let dx = -R; dx <= R; dx += q) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const band = bands(dy + R);
      let shade = Math.min(len - 1, Math.floor(band * len));
      // terminator: dark limb away from the light
      if ((dx * -ctx.lightX) / r > 0.45 - (Math.abs(dy) / r) * 0.2) shade = Math.max(0, Math.min(shade, 1) - (d > r * 0.8 ? 1 : 0));
      if (dx * -ctx.lightX > 0 && d > r * 0.72) shade = 0;
      for (let oy = 0; oy < q; oy++)
        for (let ox = 0; ox < q; ox++) buf.set(cx + dx + ox, cy + dy + oy, ctx.ix("accentA", shade));
    }
  }

  if (o.ring) {
    const rw = r * 1.7;
    const rh = r * 0.42;
    const steps = Math.max(64, Math.round(rw * 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = cx + Math.cos(a) * rw;
      const y = cy + Math.sin(a) * rh + Math.cos(a) * r * 0.12;
      const inFront = Math.sin(a) > 0;
      const d = Math.hypot(x - cx, y - cy);
      if (!inFront && d < r) continue; // hidden behind the planet
      const shade = inFront ? 2 : 1;
      buf.set(qz(Math.round(x), q), qz(Math.round(y), q), ctx.ix("metal", shade));
    }
  }
  return buf;
}
