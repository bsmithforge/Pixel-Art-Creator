import { expect } from "vitest";
import type { PixelBuffer } from "../../pixelbuffer";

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
