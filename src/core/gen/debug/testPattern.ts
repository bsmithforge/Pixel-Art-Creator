// Debug generator that exercises the whole pipeline: ramp swatches, a dithered
// gradient, an auto-shaded + outlined shape, quantized noise, and the dither
// pattern itself. If this looks right, the foundation is sound.

import { PixelBuffer } from "../../pixelbuffer";
import { makeFbm2 } from "../../noise";
import { inkIndex, paletteOf, roleIndexer, type StyleProfile } from "../../style/profile";
import { autoShade, ditherPick, outline } from "../../style/passes";
import { bool, num, type GenParams, type Generator } from "../types";

const W = 160;
const H = 120;

export const testPattern: Generator = {
  id: "test-pattern",
  name: "Test Pattern",
  category: "debug",
  schema: [
    { key: "blobRadius", label: "Blob radius", type: "int", min: 6, max: 20, default: 12 },
    { key: "noiseScale", label: "Noise scale", type: "float", min: 4, max: 24, step: 0.5, default: 10 },
    { key: "showChecker", label: "Dither strip", type: "toggle", default: true },
  ],
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const palette = paletteOf(style);
    const idx = roleIndexer(style, palette);
    const buf = new PixelBuffer(W, H);

    // Ramp swatches, top-left: one row per ramp, dark → light.
    style.ramps.forEach((ramp, r) => {
      ramp.colors.forEach((_, s) => {
        const px = 4 + s * 7;
        const py = 4 + r * 7;
        for (let dy = 0; dy < 6; dy++) {
          for (let dx = 0; dx < 6; dx++) buf.set(px + dx, py + dy, palette.index(ramp.name, s));
        }
      });
    });

    // Dithered vertical gradient through the sky ramp.
    const skyLen = palette.rampLength(style.roles.sky);
    for (let y = 4; y < 88; y++) {
      const t = (y - 4) / 83;
      const p = t * (skyLen - 1);
      const base = Math.min(skyLen - 2, Math.floor(p));
      for (let x = 44; x < 100; x++) {
        buf.set(x, y, idx("sky", base + ditherPick(style.dither, x, y, p - base)));
      }
    }

    // Auto-shaded, outlined circle — the sprite-style pass chain.
    const r = num(params.blobRadius, 12);
    const size = r * 2 + 6;
    let blob = new PixelBuffer(size, size);
    const c = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if ((x - c) ** 2 + (y - c) ** 2 <= r * r) blob.set(x, y, idx("foliage", 1));
      }
    }
    blob = autoShade(blob, palette, style.lightDir);
    blob = outline(blob, palette, style.outline, inkIndex(style, palette));
    buf.blit(blob, 128 - Math.floor(size / 2), 30 - Math.floor(size / 2));

    // Quantized fBm — the terrain-texture look.
    const fbm = makeFbm2(`${seed}/noise`, { octaves: 4 });
    const scale = num(params.noiseScale, 10);
    const earthLen = palette.rampLength(style.roles.earth);
    for (let y = 64; y < 116; y++) {
      for (let x = 106; x < 156; x++) {
        const raw = fbm(x / scale, y / scale);
        const n = Math.max(0, Math.min(1, 0.5 + (raw - 0.5) * 2.4));
        buf.set(x, y, idx("earth", Math.min(earthLen - 1, Math.floor(n * earthLen))));
      }
    }

    // Raw dither pattern at t = 0.5.
    if (bool(params.showChecker, true)) {
      for (let y = 94; y < 116; y++) {
        for (let x = 4; x < 36; x++) {
          buf.set(x, y, idx("stone", 1 + ditherPick(style.dither, x, y, 0.5)));
        }
      }
    }

    return { width: W, height: H, composed: buf };
  },
};
