// Time of day as a re-lighting of the style profile.
//
// A StyleProfile carries the scene's HUE IDENTITY (Verdant Dawn's greens,
// Neon Dusk's magentas); time of day decides how that identity is lit. Rather
// than authoring four presets per style, we transform the ramps and hand back
// a profile of the same shape — so every role-based layer keeps working
// unchanged and only the colors move.
//
// Sky is rebuilt rather than tinted: a preset's zenith is authored for one
// time of day, and simply darkening it can never produce a bright noon sky.

import { hexToRgb, hslToRgb, mixHue, rgbToHex, rgbToHsl, type Ramp } from "../../palette";
import type { StyleProfile } from "../../style/profile";
import type { TimeOfDay } from "./spec";

type Hsl = [number, number, number];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const hslOf = (hex: string): Hsl => rgbToHsl(...hexToRgb(hex));
const hex = (h: number, s: number, l: number): string =>
  rgbToHex(...hslToRgb(h, clamp01(s), clamp01(l)));

/** Sample n colors along HSL control points, hue by shortest path. */
function rampFrom(points: Hsl[], n: number): string[] {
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

/** Zenith → horizon control points per time of day. */
function skyPoints(tod: TimeOfDay, dark: Hsl, light: Hsl, warmHue: number): Hsl[] {
  const [hd, sd, ld] = dark;
  const [hl, sl, ll] = light;
  switch (tod) {
    case "day":
      // Deep saturated blue overhead fading to a pale horizon. Lifting the
      // preset's zenith without adding saturation just yields grey periwinkle.
      return [
        [hd, Math.min(0.62, sd + 0.22), Math.max(0.4, Math.min(0.54, ld + 0.24))],
        [hl, sl * 0.85, Math.max(0.72, Math.min(0.88, ll + 0.12))],
      ];
    case "night":
      return [
        [hd, sd * 0.75, 0.07],
        [mixHue(hd, hl, 0.45), sl * 0.55, 0.22],
      ];
    case "sunset":
      return [
        [hd, sd, 0.16],
        [mixHue(hd, warmHue, 0.5), Math.min(0.8, sd + 0.25), 0.36],
        [warmHue, 0.82, 0.62],
      ];
    case "dawn":
      // Dawn runs blue → violet → peach. Offsetting the sun's hue upward is
      // what turned this green: +35° on a warm orange lands in yellow-green,
      // so bend toward magenta/red instead, never away from it.
      return [
        [hd, sd * 0.85, 0.2],
        [mixHue(hd, 330, 0.55), 0.42, 0.44],
        [mixHue(warmHue, 350, 0.35), 0.62, 0.72],
      ];
  }
}

/** Per-shade relighting of a material ramp. t = 0 darkest … 1 lightest. */
function tint(colors: readonly string[], tod: TimeOfDay, nightHue: number, warmHue: number): string[] {
  return colors.map((c, i) => {
    const [h, s, l] = hslOf(c);
    const t = colors.length === 1 ? 0.5 : i / (colors.length - 1);
    switch (tod) {
      case "day":
        return c;
      case "night": {
        // Moonlight: everything collapses toward one cool hue and loses value
        // range — the Purkinje shift, and why night scenes read flat.
        //
        // Blend in RGB, NOT by rotating hue: hue interpolation takes the
        // shortest path, so warm earth tones "moving toward blue" travel
        // through red and the ground turns maroon.
        const [r, g, b] = hexToRgb(c);
        const [mr, mg, mb] = hslToRgb(nightHue, 0.4, 0.45);
        const k = 0.45; // how far moonlight overrides the local hue
        const crush = 0.55; // night compresses the value range
        const ch = (v: number, m: number, lift: number): number =>
          Math.max(0, Math.min(255, Math.round((v + (m - v) * k) * crush + lift)));
        return rgbToHex(ch(r, mr, 9), ch(g, mg, 10), ch(b, mb, 15));
      }
      case "sunset":
        // Warm only the lit end; shadows stay cool for the classic split.
        return hex(mixHue(h, warmHue, 0.26 * t), Math.min(1, s * 1.08), l * 0.9);
      case "dawn":
        return hex(mixHue(h, mixHue(warmHue, 350, 0.3), 0.18 * t), s * 0.9, l * 0.97);
    }
  });
}

/** Ramps that represent lit matter (everything except the sky and pure ink). */
const MATERIALS = ["clouds", "foliage", "earth", "stone", "skin", "accentA", "accentB", "metal", "hair"];

/**
 * Return a profile of the same shape as `style`, lit for `tod`. Role mapping,
 * ramp names and ramp lengths are all preserved, so callers can swap it in
 * wholesale and every existing role lookup still resolves.
 */
export function relight(style: StyleProfile, tod: TimeOfDay): StyleProfile {
  const byName = new Map(style.ramps.map((r) => [r.name, r.colors]));
  const sky = byName.get("sky");
  const celestial = byName.get("celestial");
  if (!sky || !celestial) return style; // non-standard profile: leave alone

  const dark = hslOf(sky[0]);
  const light = hslOf(sky[sky.length - 1]);
  const warmHue = hslOf(celestial[Math.min(1, celestial.length - 1)])[0];
  const nightHue = dark[0];

  const ramps: Ramp[] = style.ramps.map((r) => {
    if (r.name === "sky") {
      return { name: r.name, colors: rampFrom(skyPoints(tod, dark, light, warmHue), r.colors.length) };
    }
    // The sun keeps its own color at every hour — it IS the light source.
    if (r.name === "celestial" || r.name === "ink") return r;
    if (MATERIALS.includes(r.name)) {
      return { name: r.name, colors: tint(r.colors, tod, nightHue, warmHue) };
    }
    return r;
  });

  return { ...style, id: `${style.id}@${tod}`, ramps };
}

/** Which body hangs in the sky when the user leaves it on "auto". */
export function autoCelestial(tod: TimeOfDay): "sun" | "moon" {
  return tod === "night" ? "moon" : "sun";
}
