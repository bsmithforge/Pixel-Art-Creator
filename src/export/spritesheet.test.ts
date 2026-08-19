import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../core/pixelbuffer";
import type { LayerResult } from "../core/gen/types";
import { buildSheetAtlas } from "./spritesheet";

describe("spritesheet atlas", () => {
  it("preserves frame timing, phase and gameplay events", () => {
    const buffer = new PixelBuffer(24, 32);
    const frames: LayerResult[] = [
      { name: "frame-1-aim", buffer, animation: { phase: "aim", hold: 2, weaponUse: "shoot" } },
      { name: "frame-2-release", buffer, animation: { phase: "release", hold: 1, event: "release", weaponUse: "shoot" } },
    ];
    const atlas = buildSheetAtlas(frames, 2);
    expect(atlas.frameWidth).toBe(48);
    expect(atlas.frames[0]).toMatchObject({
      name: "frame-1-aim",
      x: 0,
      animation: { phase: "aim", hold: 2, weaponUse: "shoot" },
    });
    expect(atlas.frames[1]).toMatchObject({
      name: "frame-2-release",
      x: 48,
      animation: { phase: "release", event: "release" },
    });
  });

  it("keeps legacy frames free of invented animation metadata", () => {
    const atlas = buildSheetAtlas([{ name: "frame-1", buffer: new PixelBuffer(16, 16) }]);
    expect(atlas.frames[0]).not.toHaveProperty("animation");
  });
});
