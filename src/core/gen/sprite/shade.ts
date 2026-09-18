// The sprite shading pipeline.
//
// Deliberately NOT `style/passes.ts`: backgrounds and terrain depend on
// `autoShade`/`outline` behaving exactly as they do, and those two passes are
// wrong for characters in a way that is worth spelling out, because it is the
// reason v2 sprites read as flat stickers.
//
//   `autoShade` brightens any pixel whose neighbour toward the light is empty
//   and darkens any pixel whose neighbour away from the light is empty. On a
//   silhouette that is rim tracing: the value follows the outline rather than
//   the form, which is pillow shading. `outline("selective")` then overwrote
//   EVERY edge pixel with its ramp's darkest shade — including the pixels
//   `autoShade` had just highlighted, so the highlight never survived to the
//   screen at all. On anything thin (a 2px sword blade is entirely edge) the
//   two passes together collapsed the whole object to its darkest shade, which
//   is why weapons rendered as dark sticks.
//
// The passes here run over a MaterialBuffer instead, in this order:
//   1. form      — per part, on its own mask, before compositing
//   2. contact   — darken a part where a nearer part overlaps it
//   3. outline   — dark edge only on the side facing away from the light
//   4. aa        — intermediate shade at interior staircase corners
// Sources: Pixnote's sel-out guide, Pixel Parmesan on AA fundamentals,
// 2D Will Never Die "Fix My Sprite" on banding and pillow shading.

import { PixelBuffer } from "../../pixelbuffer";
import type { Palette } from "../../palette";
import type { StyleProfile } from "../../style/profile";
import { FORM_IDS, MaterialBuffer } from "./material";

export interface SpriteRenderSpec {
  shades: number;
  selout: boolean;
  aa: boolean;
  contact: boolean;
  minFormWidth: number;
}

export interface Light {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

/**
 * Sprites are lit from the upper left by convention.
 *
 * The style's `lightDir` is `{0,-1}` (straight down) for both presets, which is
 * right for a landscape but useless on a character: a vertical light gives an
 * upright cylinder no cross-section variation whatsoever, so every limb shades
 * flat. Where the style names a horizontal component we honour it; otherwise we
 * bias left, and a style that disables shading entirely still does.
 */
export function spriteLight(style: StyleProfile): Light {
  const { x, y } = style.lightDir;
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  return {
    x: (x === 0 ? -1 : Math.sign(x)) as -1 | 0 | 1,
    y: (y === 0 ? -1 : Math.sign(y)) as -1 | 0 | 1,
  };
}

/** Contiguous runs of filled pixels in one row. */
function runsInRow(buf: MaterialBuffer, y: number): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let x = 0; x <= buf.width; x++) {
    const on = x < buf.width && buf.ramp[buf.idx(x, y)] !== 0;
    if (on && start < 0) start = x;
    else if (!on && start >= 0) {
      runs.push([start, x - 1]);
      start = -1;
    }
  }
  return runs;
}

/**
 * Form shading, run on ONE part's own buffer before it is composited (and after
 * any mirroring, so the flipped arm is still lit from the left).
 *
 * Cylinder: the light band sits on the lit quarter of each row's run, the core
 * shadow on the far third. Sphere: banded on the dot product with the light,
 * from the part's own bounding box. Runs narrower than the tier's
 * `minFormWidth` are skipped — a 2px limb has no room for a light side and a
 * dark side, and splitting it gives two stripes of noise instead of a volume.
 */
export function formShade(buf: MaterialBuffer, tier: SpriteRenderSpec, light: Light, form: number): void {
  if (light.x === 0 && light.y === 0) return;
  if (form === FORM_IDS.flat) return;
  const step = 1 / Math.max(1, tier.shades - 1);

  if (form === FORM_IDS.cylinder) {
    for (let y = 0; y < buf.height; y++) {
      for (const [x0, x1] of runsInRow(buf, y)) {
        const w = x1 - x0 + 1;
        if (w < tier.minFormWidth) continue;
        // Bands of FIXED width hugging the silhouette. Proportional bands on a
        // part whose rows change width (a tapering trunk) zigzag row to row
        // and read as ribs; fixed bands follow the edge like an artist's.
        const lit = w >= 7 ? 2 : 1;
        const dark = w >= 9 ? 3 : w >= 5 ? 2 : 1;
        for (let x = x0; x <= x1; x++) {
          const fromLit = light.x < 0 ? x - x0 : x1 - x;
          const fromDark = w - 1 - fromLit;
          const delta = fromLit < lit ? 1 : fromDark < dark ? -1 : 0;
          const i = buf.idx(x, y);
          buf.tone[i] = clamp01(buf.tone[i] + delta * step);
        }
      }
    }
    return;
  }

  // Sphere.
  let x0 = buf.width;
  let y0 = buf.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      if (buf.ramp[buf.idx(x, y)] === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0 || x1 - x0 + 1 < tier.minFormWidth) return;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rx = Math.max(0.5, (x1 - x0) / 2);
  const ry = Math.max(0.5, (y1 - y0) / 2);
  const len = Math.hypot(light.x, light.y) || 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = buf.idx(x, y);
      if (buf.ramp[i] === 0) continue;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const dot = (nx * light.x + ny * light.y) / len;
      const delta = dot > 0.5 ? 1 : dot < -0.3 ? -1 : 0;
      buf.tone[i] = clamp01(buf.tone[i] + delta * step);
    }
  }
}

/**
 * Contact shading: a pixel whose neighbour belongs to a NEARER part is one
 * shade darker. This is what makes an arm read against a torso in the same
 * ramp — impossible in v2, where shading ran after compositing and no part
 * boundaries survived to be shaded against.
 */
export function contactShade(buf: MaterialBuffer, tier: SpriteRenderSpec): void {
  if (!tier.contact) return;
  const step = 1 / Math.max(1, tier.shades - 1);
  const out = Float32Array.from(buf.tone);
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const i = buf.idx(x, y);
      if (buf.ramp[i] === 0) continue;
      let occluded = false;
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        if (!buf.filled(nx, ny)) continue;
        const n = buf.idx(nx, ny);
        if (buf.part[n] !== buf.part[i] && buf.depth[n] > buf.depth[i]) occluded = true;
      }
      if (occluded) out[i] = clamp01(buf.tone[i] - step);
    }
  }
  buf.tone.set(out);
}

const N4: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Selective outline. The dark line goes only where the silhouette faces AWAY
 * from the light; the lit edges keep whatever the form pass gave them, which is
 * what stops the outline from erasing every highlight (v2's core bug) and what
 * lets a 2px blade survive as a lit edge plus a dark edge instead of collapsing
 * to one dark stick.
 *
 * At the 8-bit tier there is no shade budget for that subtlety, so the whole
 * silhouette gets a hard ink keyline instead.
 */
export function outlinePass(buf: MaterialBuffer, tier: SpriteRenderSpec, light: Light, inkRamp: number): void {
  const shadowDirs: [number, number][] = [
    [-light.x, 0],
    [0, -light.y],
  ].filter(([dx, dy]) => dx !== 0 || dy !== 0) as [number, number][];
  const lightDirs: [number, number][] = [
    [light.x, 0],
    [0, light.y],
  ].filter(([dx, dy]) => dx !== 0 || dy !== 0) as [number, number][];

  const ink: number[] = [];
  const dark: number[] = [];
  const lit: number[] = [];
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const i = buf.idx(x, y);
      if (buf.ramp[i] === 0) continue;
      const onEdge = N4.some(([dx, dy]) => !buf.filled(x + dx, y + dy));
      if (!onEdge) continue;
      if (!tier.selout) {
        ink.push(i);
        continue;
      }
      // Sel-out proper: the outline is made of DARKENED MATERIAL, not ink. The
      // shadow-side edge drops one material shade, which clarifies the
      // silhouette while staying in the material's hue; the lit side is left
      // open and carries the material's bright shade instead of a keyline.
      //
      // Ink here was tried and rejected: a global dark line on every shadow
      // edge banded the whole right and lower silhouette and swallowed the
      // sword's hilt whole — at 24×32 a 1px black line is a large fraction of
      // the object it is supposed to describe.
      const shadowExposed = shadowDirs.some(([dx, dy]) => !buf.filled(x + dx, y + dy));
      const lightExposed = lightDirs.some(([dx, dy]) => !buf.filled(x + dx, y + dy));
      // A one-pixel metal glint or magic streak is exposed on both sides. If
      // we always classify that as shadow, the entire highlight becomes the
      // darkest ramp entry—the exact "dark stick" failure this pass replaced.
      // Preserve only explicitly authored bright, flat detail; ordinary thin
      // material still receives the shadow-side silhouette key.
      const thinBrightDetail =
        shadowExposed && lightExposed && buf.form[i] === FORM_IDS.flat && buf.tone[i] >= 0.75;
      if (shadowExposed && !thinBrightDetail) dark.push(i);
      else lit.push(i);
    }
  }
  const step = 1 / Math.max(1, tier.shades - 1);
  for (const i of lit) buf.tone[i] = clamp01(buf.tone[i] + step * 0.5);
  // One shade below the material, not the ramp floor: a 3px limb needs flesh
  // between its edges instead of two near-black rails.
  for (const i of dark) buf.tone[i] = clamp01(buf.tone[i] - step);
  for (const i of ink) buf.ramp[i] = inkRamp;
}

/**
 * Interior anti-aliasing.
 *
 * Note this only ever touches boundaries BETWEEN two filled pixels. An indexed
 * sprite on a transparent background cannot anti-alias its outer silhouette —
 * there is no background colour to blend toward, and a half-tone pixel hung off
 * the outline just reads as fringing in-game. So the staircases we soften are
 * the ones inside the shape, where a real intermediate shade exists on the
 * ramp: a corner pixel whose two orthogonal neighbours are both a full step
 * away from it takes the step between.
 */
export function aaPass(buf: MaterialBuffer, tier: SpriteRenderSpec): void {
  if (!tier.aa) return;
  const step = 1 / Math.max(1, tier.shades - 1);
  const out = Float32Array.from(buf.tone);
  for (let y = 1; y < buf.height - 1; y++) {
    for (let x = 1; x < buf.width - 1; x++) {
      const i = buf.idx(x, y);
      if (buf.ramp[i] === 0) continue;
      for (const [dx, dy] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as [number, number][]) {
        const a = buf.idx(x + dx, y);
        const b = buf.idx(x, y + dy);
        if (!buf.filled(x + dx, y) || !buf.filled(x, y + dy)) continue;
        // Only within one material: blending across two ramps is a colour
        // change, not an edge, and softening it just muddies both.
        if (buf.ramp[a] !== buf.ramp[i] || buf.ramp[b] !== buf.ramp[i]) continue;
        const da = buf.tone[a] - buf.tone[i];
        const db = buf.tone[b] - buf.tone[i];
        if (Math.abs(da) > step * 1.5 && Math.abs(db) > step * 1.5 && Math.sign(da) === Math.sign(db)) {
          out[i] = clamp01(buf.tone[i] + Math.sign(da) * step);
        }
      }
    }
  }
  buf.tone.set(out);
}

/** Resolve tones to palette indices against the tier palette. */
export function resolve(buf: MaterialBuffer, palette: Palette, rampNames: string[]): PixelBuffer {
  const out = new PixelBuffer(buf.width, buf.height);
  for (let y = 0; y < buf.height; y++) {
    for (let x = 0; x < buf.width; x++) {
      const i = buf.idx(x, y);
      const r = buf.ramp[i];
      if (r === 0) continue;
      const name = rampNames[r - 1];
      const len = palette.rampLength(name);
      out.set(x, y, palette.index(name, Math.round(buf.tone[i] * (len - 1))));
    }
  }
  return out;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
