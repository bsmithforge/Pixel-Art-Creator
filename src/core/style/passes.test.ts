import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../pixelbuffer";
import { Palette } from "../palette";
import { autoShade, ditherPick, outline } from "./passes";

const palette = new Palette([
  { name: "g", colors: ["#111111", "#222222", "#333333", "#444444"] },
  { name: "ink", colors: ["#000000"] },
]);
const G = (shade: number) => palette.index("g", shade); // 1..4
const INK = palette.index("ink", 0); // 5

/** 4×4 square of shade 1 at (2,2) in an 8×8 buffer. */
function square(): PixelBuffer {
  const buf = new PixelBuffer(8, 8);
  for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) buf.set(x, y, G(1));
  return buf;
}

describe("autoShade", () => {
  it("highlights toward the light, shadows away", () => {
    const out = autoShade(square(), palette, { x: 0, y: -1 });
    expect(out.get(3, 2)).toBe(G(2)); // top row brightened
    expect(out.get(3, 5)).toBe(G(0)); // bottom row darkened
    expect(out.get(3, 3)).toBe(G(1)); // interior untouched
    expect(out.get(3, 4)).toBe(G(1));
  });

  it("clamps at ramp ends", () => {
    const buf = new PixelBuffer(3, 3);
    buf.set(1, 1, G(3)); // already lightest
    const out = autoShade(buf, palette, { x: 0, y: -1 });
    expect(out.get(1, 1)).toBe(G(3)); // lone pixel: lit side wins, clamped
  });

  it("solid edges suppress canvas-border shading", () => {
    const full = new PixelBuffer(4, 4).fill(G(1));
    const out = autoShade(full, palette, { x: 0, y: -1 }, { edges: "solid" });
    expect([...out.data].every((v) => v === G(1))).toBe(true);
  });

  it("zero light dir is a no-op", () => {
    const buf = square();
    const out = autoShade(buf, palette, { x: 0, y: 0 });
    expect([...out.data]).toEqual([...buf.data]);
  });
});

describe("outline", () => {
  it("full mode draws an ink ring outside the shape", () => {
    const out = outline(square(), palette, "full", INK);
    // 4-neighbor ring: 16 ink pixels, no diagonals
    const inkCount = [...out.data].filter((v) => v === INK).length;
    expect(inkCount).toBe(16);
    expect(out.get(3, 1)).toBe(INK);
    expect(out.get(1, 1)).toBe(0); // diagonal corner stays empty
    expect(out.get(3, 3)).toBe(G(1)); // shape untouched
  });

  it("selective mode darkens edge pixels without growing the silhouette", () => {
    const out = outline(square(), palette, "selective", INK);
    expect(out.get(2, 2)).toBe(G(0)); // edge darkened to ramp's darkest
    expect(out.get(3, 3)).toBe(G(1)); // interior untouched
    expect(out.get(3, 1)).toBe(0); // nothing drawn outside
  });

  it("none mode is a no-op", () => {
    const buf = square();
    const out = outline(buf, palette, "none", INK);
    expect([...out.data]).toEqual([...buf.data]);
  });
});

describe("ditherPick", () => {
  it("respects extremes in every mode", () => {
    for (const mode of ["none", "checker", "bayer4"] as const) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          expect(ditherPick(mode, x, y, 0)).toBe(0);
          expect(ditherPick(mode, x, y, 1)).toBe(1);
        }
      }
    }
  });

  it("bayer4 mixes ~50/50 at t=0.5", () => {
    let ones = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) ones += ditherPick("bayer4", x, y, 0.5);
    expect(ones).toBe(8);
  });

  it("checker alternates at t=0.5", () => {
    expect(ditherPick("checker", 0, 0, 0.5)).not.toBe(ditherPick("checker", 1, 0, 0.5));
    expect(ditherPick("checker", 0, 0, 0.5)).toBe(ditherPick("checker", 1, 1, 0.5));
  });
});
