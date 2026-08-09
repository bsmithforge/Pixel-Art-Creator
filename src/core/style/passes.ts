// The shared style passes. Every generator's raw shapes go through these, so
// backgrounds, tiles, and sprites all read as one artist's work.

import { PixelBuffer } from "../pixelbuffer";
import type { Palette } from "../palette";
import type { DitherMode, OutlineMode } from "./profile";

export interface ShadeOptions {
  /**
   * What lies beyond the buffer edge. "transparent" suits sprites (edges are
   * real silhouette); "solid" suits full-bleed layers like terrain ridges,
   * where the canvas border must not read as a lit edge.
   */
  edges?: "transparent" | "solid";
}

/**
 * Classic rim shading: a pixel whose neighbor toward the light is empty gets
 * one shade brighter; empty away from the light, one shade darker. Steps move
 * along the pixel's own ramp, clamped at the ends.
 */
export function autoShade(
  buf: PixelBuffer,
  palette: Palette,
  lightDir: { x: number; y: number },
  opts: ShadeOptions = {},
): PixelBuffer {
  const out = buf.clone();
  const { x: lx, y: ly } = lightDir;
  if (lx === 0 && ly === 0) return out;
  const solid = (opts.edges ?? "transparent") === "solid";
  const sample = (x: number, y: number): number =>
    buf.inBounds(x, y) ? buf.get(x, y) : solid ? 1 : 0;
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const v = buf.get(x, y);
      if (v === 0) continue;
      if (sample(x + lx, y + ly) === 0) out.set(x, y, palette.shift(v, 1));
      else if (sample(x - lx, y - ly) === 0) out.set(x, y, palette.shift(v, -1));
    }
  }
  return out;
}

const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * "full": draw ink into transparent pixels bordering the shape (grows the
 * silhouette by 1px — bold cartoon look).
 * "selective": darken the shape's own edge pixels to their ramp's darkest
 * shade (silhouette unchanged — softer, more painterly).
 */
export function outline(
  buf: PixelBuffer,
  palette: Palette,
  mode: OutlineMode,
  inkIdx: number,
): PixelBuffer {
  const out = buf.clone();
  if (mode === "none") return out;
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const v = buf.get(x, y);
      if (mode === "full") {
        if (v !== 0) continue;
        if (N4.some(([dx, dy]) => buf.get(x + dx, y + dy) !== 0)) out.set(x, y, inkIdx);
      } else {
        if (v === 0) continue;
        const onEdge = N4.some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return buf.inBounds(nx, ny) ? buf.get(nx, ny) === 0 : true;
        });
        if (onEdge) {
          const s = palette.slot(v);
          if (s) out.set(x, y, palette.index(s.ramp.name, 0));
        }
      }
    }
  }
  return out;
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Ordered-dither picker for gradient fills: given how far (t ∈ [0,1]) a pixel
 * sits between shade N and shade N+1, returns 0 or 1 — which of the two to use.
 */
export function ditherPick(mode: DitherMode, x: number, y: number, t: number): 0 | 1 {
  if (mode === "checker") return t > (((x + y) & 1) === 1 ? 0.75 : 0.25) ? 1 : 0;
  if (mode === "bayer4") return t > (BAYER4[y & 3][x & 3] + 0.5) / 16 ? 1 : 0;
  return t < 0.5 ? 0 : 1;
}
