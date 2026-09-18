import { expect } from "vitest";
import type { PixelBuffer } from "../../pixelbuffer";
import { bodyLayers, maskOf, unionMask, type BodyPlan, type BodyPose, type Point3 } from "./body";
import type { Facing } from "./facing";

/** Eight-neighbour connectivity is the pixel-art silhouette contract. */
export function expectOneIsland(buf: PixelBuffer, tag: string): void {
  const start = buf.data.findIndex(v => v !== 0);
  expect(start, `${tag}: empty frame`).toBeGreaterThanOrEqual(0);
  const seen = new Set([start]), stack = [start];
  while (stack.length) {
    const at = stack.pop()!, x = at % buf.width, y = Math.floor(at / buf.width);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, next = ny * buf.width + nx;
      if (buf.inBounds(nx, ny) && buf.data[next] && !seen.has(next)) { seen.add(next); stack.push(next); }
    }
  }
  expect(seen.size, `${tag}: disconnected silhouette`).toBe([...buf.data].filter(Boolean).length);
}

/** Union of every body part mask: the composited silhouette a viewer actually sees. */
export function bodyMask(plan: BodyPlan, facing: Facing, pose: BodyPose): PixelBuffer {
  const mask = maskOf(plan);
  for (const layer of bodyLayers(plan, facing, pose)) unionMask(mask, layer.mask);
  return mask;
}

/** Number of cells that differ between two equally sized buffers (0/1 masks or palette indices). */
export function xorCount(a: { data: ArrayLike<number> }, b: { data: ArrayLike<number> }): number {
  let n = 0;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) n++;
  return n;
}

/** Stable signature for "these two frames are pixel-identical". */
export function maskKey(buf: { data: ArrayLike<number> }): string {
  return Array.from(buf.data).join(",");
}

/** True when any pixel of `mask` sits on row `y` (the ground-line check). */
export function rowHasPixel(mask: PixelBuffer, y: number): boolean {
  for (let x = 0; x < mask.width; x++) if (mask.get(x, y)) return true;
  return false;
}

/**
 * Horizontal distance of `knee` ahead (+x) of the straight hip→ankle line,
 * measured at the knee's own row. A straight limb scores 0; a knee that reads
 * as bent forward on screen scores ≥ 1.
 */
export function kneeAheadOfLine(hip: Point3, knee: Point3, ankle: Point3): number {
  const dy = ankle.y - hip.y;
  if (dy === 0) return knee.x - Math.max(hip.x, ankle.x);
  const lineX = hip.x + (ankle.x - hip.x) * (knee.y - hip.y) / dy;
  return knee.x - lineX;
}

export const distance = (a: Point3, b: Point3): number => Math.hypot(a.x - b.x, a.y - b.y);
