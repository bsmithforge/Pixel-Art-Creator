import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../core/pixelbuffer";
import type { LayerResult } from "../core/gen/types";
import { buildSheetAtlas } from "./spritesheet";

describe("spritesheet atlas", () => {
  it("preserves identities, labels, milliseconds and non-looping playback", () => {
    const buffer = new PixelBuffer(32, 48);
    const frames: LayerResult[] = [
      { name: "jump-01-crouch", buffer, animation: { id: "jump", key: "crouch", label: "Knees bend", ms: 100, loop: false } },
      { name: "jump-02-rise", buffer, animation: { id: "jump", key: "rise", label: "Arms trail", ms: 140, loop: false } },
    ];
    const atlas = buildSheetAtlas(frames, 2);
    expect(atlas.frameWidth).toBe(64);
    expect(atlas.frameHeight).toBe(96);
    expect(atlas.frames[0]).toMatchObject({ name: frames[0].name, x: 0, animation: frames[0].animation });
    expect(atlas.frames[1]).toMatchObject({ name: frames[1].name, x: 64, animation: frames[1].animation });
  });
  it("keeps legacy frames free of invented animation metadata", () => {
    const atlas = buildSheetAtlas([{ name: "frame-1", buffer: new PixelBuffer(16, 16) }]);
    expect(atlas.frames[0]).not.toHaveProperty("animation");
  });
});
