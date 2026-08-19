import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../style/profile";
import { defaultParams } from "./types";
import { parallaxBackground } from "./background";
import { THEME_IDS } from "./background/themes";
import type { PixelBuffer } from "../pixelbuffer";
import { testPattern } from "./debug/testPattern";

const style = STYLE_PRESETS[0];

/** How many pixels differ between two columns — the seam-check primitive. */
function columnDiff(buf: PixelBuffer, xa: number, xb: number): number {
  let n = 0;
  for (let y = 0; y < buf.height; y++) if (buf.get(xa, y) !== buf.get(xb, y)) n++;
  return n;
}

describe("parallax background", () => {
  const params = defaultParams(parallaxBackground);
  const at = (extra: Record<string, string | number | boolean> = {}) => ({ ...params, ...extra });

  it("same recipe ⇒ byte-identical output", () => {
    const a = parallaxBackground.generate("seed-1", params, style);
    const b = parallaxBackground.generate("seed-1", params, style);
    expect(a.composed.data).toEqual(b.composed.data);
    expect(a.layers!.map((l) => l.name)).toEqual(b.layers!.map((l) => l.name));
  });

  it("different seeds ⇒ different output", () => {
    const a = parallaxBackground.generate("seed-1", params, style);
    const b = parallaxBackground.generate("seed-2", params, style);
    expect(a.composed.data).not.toEqual(b.composed.data);
  });

  it("sub-seed isolation: changing star density leaves terrain untouched", () => {
    // Stars are gated by the hour, so this has to be asked at night — under
    // the default day params the star layer is empty at every density.
    const base = at({ timeOfDay: "night", stars: 0.2 });
    const a = parallaxBackground.generate("seed-1", base, style);
    const b = parallaxBackground.generate("seed-1", { ...base, stars: 0.9 }, style);
    const near = (r: typeof a) => r.layers!.find((l) => l.name === "plane-near")!;
    expect(near(a).buffer.data).toEqual(near(b).buffer.data);
    const stars = (r: typeof a) => r.layers!.find((l) => l.name === "stars")!;
    expect(stars(a).buffer.data).not.toEqual(stars(b).buffer.data);
  });

  it("honors the size param", () => {
    const r = parallaxBackground.generate("s", at({ size: "480x270" }), style);
    expect(r.width).toBe(480);
    expect(r.height).toBe(270);
    expect(r.composed.width).toBe(480);
  });

  it("emits the craft-spec layer stack with scroll metadata", () => {
    const r = parallaxBackground.generate("s", params, style);
    expect(r.layers!.map((l) => l.name)).toEqual([
      "sky",
      "stars",
      "celestial",
      "clouds",
      "plane-far",
      "fog-far",
      "plane-mid",
      "fog-mid",
      "plane-near",
      "flowers",
    ]);
    // scroll factors increase with nearness
    const scrolls = r.layers!.filter((l) => l.name.startsWith("plane")).map((l) => l.meta!.scrollX);
    expect(scrolls).toEqual([...scrolls].sort((a, b) => a - b));
    for (const l of r.layers!) expect(l.meta).toBeDefined();
  });

  it("returns the palette its indices refer to", () => {
    const r = parallaxBackground.generate("s", params, style);
    expect(r.palette).toBeDefined();
    // Every index written by every layer must resolve in that palette, or the
    // renderer paints from the wrong table.
    for (const l of r.layers!) {
      for (const v of l.buffer.data) expect(v).toBeLessThan(r.palette!.size);
    }
  });

  it("layers marked loop tile seamlessly on X", () => {
    const r = parallaxBackground.generate("wrap-seed", params, style);
    for (const layer of r.layers!.filter((l) => l.meta?.loop)) {
      const buf = layer.buffer;
      const W = buf.width;
      let interior = 0;
      for (let x = 0; x < W - 1; x++) interior += columnDiff(buf, x, x + 1);
      interior /= W - 1;
      const seam = columnDiff(buf, W - 1, 0);
      // A seam is only a seam if it is discontinuous *relative to* how much
      // the layer changes column to column anyway.
      expect(seam, `${layer.name} seam`).toBeLessThanOrEqual(Math.max(4, interior * 4));
    }
  });

  it("the backdrop covers every pixel (no holes in the composed image)", () => {
    for (const theme of THEME_IDS) {
      const r = parallaxBackground.generate("s", at({ theme }), style);
      expect([...r.composed.data].every((v) => v !== 0), `${theme} has holes`).toBe(true);
    }
  });

  it("the planes param controls the depth plane count", () => {
    const r = parallaxBackground.generate("s", at({ planes: 1 }), style);
    const names = r.layers!.map((l) => l.name);
    expect(names).toContain("plane-near");
    expect(names).not.toContain("plane-far");
  });

  it("the 8-bit era caps planes and drops fog", () => {
    const r = parallaxBackground.generate("s", at({ era: "8bit", planes: 3 }), style);
    const names = r.layers!.map((l) => l.name);
    expect(names.filter((n) => n.startsWith("plane-")).length).toBe(2);
    expect(names.some((n) => n.startsWith("fog-"))).toBe(false);
  });

  it("skyless themes pin the hour, so time of day cannot wash them out", () => {
    for (const theme of ["cave", "space"]) {
      const day = parallaxBackground.generate("s", at({ theme, timeOfDay: "day" }), style);
      const night = parallaxBackground.generate("s", at({ theme, timeOfDay: "night" }), style);
      expect(day.composed.data, theme).toEqual(night.composed.data);
    }
  });

  it("renders every theme × era × time in every preset style", () => {
    for (const preset of STYLE_PRESETS) {
      for (const theme of THEME_IDS) {
        for (const era of ["8bit", "16bit"]) {
          for (const timeOfDay of ["day", "sunset", "night", "dawn"]) {
            const r = parallaxBackground.generate("smoke", at({ theme, era, timeOfDay }), preset);
            expect(r.composed.data.length, `${preset.id}/${theme}/${era}/${timeOfDay}`).toBe(320 * 180);
            expect(r.layers!.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe("test pattern", () => {
  it("is deterministic", () => {
    const params = defaultParams(testPattern);
    const a = testPattern.generate("golden-1", params, style);
    const b = testPattern.generate("golden-1", params, style);
    expect(a.composed.data).toEqual(b.composed.data);
  });

  it("draws content", () => {
    const r = testPattern.generate("golden-1", defaultParams(testPattern), style);
    expect([...r.composed.data].some((v) => v !== 0)).toBe(true);
  });
});
