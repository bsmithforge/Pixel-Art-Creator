import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../style/profile";
import { defaultParams } from "./types";
import { parallaxBackground } from "./background";
import { testPattern } from "./debug/testPattern";

const style = STYLE_PRESETS[0];

describe("parallax background", () => {
  const params = defaultParams(parallaxBackground);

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

  it("sub-seed isolation: changing star density leaves ridges untouched", () => {
    const a = parallaxBackground.generate("seed-1", params, style);
    const b = parallaxBackground.generate("seed-1", { ...params, stars: 0.9 }, style);
    const ridgeA = a.layers!.find((l) => l.name === "ridge-near")!;
    const ridgeB = b.layers!.find((l) => l.name === "ridge-near")!;
    expect(ridgeA.buffer.data).toEqual(ridgeB.buffer.data);
    const starsA = a.layers!.find((l) => l.name === "stars")!;
    const starsB = b.layers!.find((l) => l.name === "stars")!;
    expect(starsA.buffer.data).not.toEqual(starsB.buffer.data);
  });

  it("honors the size param", () => {
    const r = parallaxBackground.generate("s", { ...params, size: "480x270" }, style);
    expect(r.width).toBe(480);
    expect(r.height).toBe(270);
    expect(r.composed.width).toBe(480);
  });

  it("emits the expected layer stack", () => {
    const r = parallaxBackground.generate("s", params, style);
    expect(r.layers!.map((l) => l.name)).toEqual([
      "sky",
      "stars",
      "celestial",
      "clouds",
      "ridge-far",
      "ridge-mid",
      "ridge-near",
    ]);
  });

  it("sky covers every pixel (no holes in the composed image)", () => {
    const r = parallaxBackground.generate("s", params, style);
    expect([...r.composed.data].every((v) => v !== 0)).toBe(true);
  });

  it("ridges param controls the ridge layer count", () => {
    const r = parallaxBackground.generate("s", { ...params, ridges: 1 }, style);
    const names = r.layers!.map((l) => l.name);
    expect(names).toContain("ridge-near");
    expect(names).not.toContain("ridge-far");
  });

  it("renders in every preset style", () => {
    for (const preset of STYLE_PRESETS) {
      const r = parallaxBackground.generate("s", params, preset);
      expect(r.composed.data.length).toBe(320 * 180);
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
