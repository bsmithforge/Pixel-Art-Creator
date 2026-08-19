// Derived working palette: style preset (hue identity) × era (ramp sizes) ×
// time of day (lighting) → the concrete ramps background layers draw with.
// Presets stay 4-color authored ramps; everything else is computed here, so
// Verdant Dawn at 8-bit night and 16-bit sunset are the same recipe re-lit.
//
// The per-hour color math lives in tod.ts and is NOT duplicated here. That
// module already encodes two hard-won fixes — night blends toward moonlight in
// RGB (rotating hue takes the shortest path, which sends warm earth through
// red and turns the ground maroon) and dawn bends warm hues toward magenta,
// not up into yellow-green. This file re-lights via `relight`, then does the
// part tod.ts does not: resample to the era's ramp sizes and add the ramps
// only backgrounds need (moon, water, emissives).

import {
  hexToRgb,
  hslToRgb,
  mapRamp,
  mixHue,
  Palette,
  resampleRamp,
  rgbToHex,
  rgbToHsl,
  type Ramp,
} from "../../palette";
import type { StyleProfile } from "../../style/profile";
import { relight } from "./tod";
import type { EraSpec, TimeOfDay } from "./spec";

export interface BgPalette {
  palette: Palette;
  ix(name: string, shade: number): number;
  len(name: string): number;
  /** Highest valid shade index of a ramp. */
  top(name: string): number;
}

type Hsl = [number, number, number];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function hslOf(hex: string): Hsl {
  return rgbToHsl(...hexToRgb(hex));
}

function hex(h: number, s: number, l: number): string {
  return rgbToHex(...hslToRgb(h, clamp01(s), clamp01(l)));
}

/** Sample n colors along HSL control points (hue via shortest path). */
function rampFromPoints(points: Hsl[], n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = (n === 1 ? 0.5 : i / (n - 1)) * (points.length - 1);
    const j = Math.min(points.length - 2, Math.floor(p));
    const t = p - j;
    const [h1, s1, l1] = points[j];
    const [h2, s2, l2] = points[j + 1];
    out.push(hex(mixHue(h1, h2, t), s1 + (s2 - s1) * t, l1 + (l2 - l1) * t));
  }
  return out;
}

/** Material ramps carried over from the preset, resampled to the era. */
const MATERIALS = ["foliage", "earth", "stone", "accentA", "accentB", "metal"] as const;

export function deriveBgPalette(style: StyleProfile, era: EraSpec, tod: TimeOfDay): BgPalette {
  // One re-lighting pass, shared with the rest of the app.
  const lit = relight(style, tod);
  const preset = new Map(lit.ramps.map((r) => [r.name, r.colors]));
  const get = (name: string): string[] => {
    const c = preset.get(name);
    if (!c) throw new Error(`style preset missing ramp: ${name}`);
    return [...c];
  };

  const skyLit = get("sky");
  const skyHorizon = hslOf(skyLit[skyLit.length - 1]);
  // The sun keeps its authored color at every hour — it IS the light source,
  // so emissives derive from the untinted preset hue.
  const warmHue = hslOf(get("celestial")[1])[0];
  const n = era.rampSize;
  // Small ramps: accents, celestial bodies and emissives never need more than
  // 4 — a 3-value icon is the whole budget (docs/background-craft.md).
  const nSmall = Math.min(4, Math.max(3, n));

  const ramps: Ramp[] = [];
  const add = (name: string, colors: string[]): void => {
    ramps.push({ name, colors });
  };

  // Sky: relight() already built the per-hour gradient at the preset's length;
  // the era only decides how many bands it gets quantized into.
  add("sky", resampleRamp(skyLit, era.skyBands));
  // Mist is SCATTERED light, so it takes the sky's hue and value but not its
  // saturation. Drawing fog straight from the sky ramp puts a fully saturated
  // scarlet stripe between every pair of planes at sunset — the band reads as
  // a laser line rather than as air.
  add(
    "haze",
    mapRamp(resampleRamp(skyLit, era.skyBands), (h, sat, l) => [h, sat * 0.4, l]),
  );
  add("sun", resampleRamp(get("celestial"), nSmall));

  // The moon is its own cool pale ramp, never the sun's warm one — reusing the
  // sun ramp is what made v2's moon an orange bullseye.
  const moonHue = mixHue(220, skyHorizon[0], 0.4);
  add(
    "moon",
    rampFromPoints(
      [
        [moonHue, 0.16, 0.34],
        [moonHue, 0.12, 0.62],
        [moonHue, 0.07, 0.94],
      ],
      nSmall,
    ),
  );
  add("stars", rampFromPoints([[skyHorizon[0], 0.1, 0.55], [skyHorizon[0], 0.04, 0.95]], 3));

  const clouds = get("clouds");
  add("clouds", resampleRamp(clouds, era.cloudShades + 1));
  add("smoke", mapRamp(resampleRamp(clouds, nSmall), (h, s, l) => [h, s * 0.5, l * 0.55]));

  for (const m of MATERIALS) add(m, resampleRamp(get(m), n));

  const water = resampleRamp(get("accentB"), n);
  add("water", mapRamp(water, (h, s, l) => [h, Math.min(1, s * 1.1), l * 0.9]));

  // Emissives are built from the preset's warm hue but never take the time
  // tint — they are light sources, so they read the same at every hour. That
  // is exactly what makes a lit window or a lava vein pop at night.
  add(
    "window",
    rampFromPoints(
      [
        [warmHue, 0.7, 0.45],
        [(warmHue + 10) % 360, 0.88, 0.68],
        [(warmHue + 16) % 360, 0.75, 0.9],
      ],
      Math.min(3, nSmall),
    ),
  );
  const lavaHue = mixHue(warmHue, 8, 0.6);
  add(
    "lava",
    rampFromPoints(
      [
        [mixHue(lavaHue, 350, 0.4), 0.9, 0.34],
        [lavaHue, 0.95, 0.52],
        [(lavaHue + 14) % 360, 0.95, 0.64],
        [(lavaHue + 32) % 360, 0.9, 0.8],
      ],
      nSmall,
    ),
  );
  const crystalHue = hslOf(get("accentB")[2])[0];
  add(
    "crystal",
    rampFromPoints(
      [
        [crystalHue, 0.6, 0.42],
        [crystalHue, 0.72, 0.64],
        [crystalHue, 0.45, 0.92],
      ],
      Math.min(3, nSmall),
    ),
  );
  add("glow", rampFromPoints([[70, 0.72, 0.5], [62, 0.9, 0.72], [58, 0.95, 0.88]], 3));

  const palette = new Palette(ramps);
  return {
    palette,
    ix: (name, shade) => palette.index(name, shade),
    len: (name) => palette.rampLength(name),
    top: (name) => palette.rampLength(name) - 1,
  };
}
