// BgCtx: everything a background layer needs to draw — canvas, rng, the
// era/time axes, the derived palette, and the effective dither mode.

import type { Rng } from "../../rng";
import type { DitherMode, StyleProfile } from "../../style/profile";
import { deriveBgPalette, type BgPalette } from "./derive";
import type { EraSpec, TimeOfDay } from "./spec";

export interface BgCtx {
  W: number;
  H: number;
  rng: Rng;
  style: StyleProfile;
  era: EraSpec;
  tod: TimeOfDay;
  pal: BgPalette;
  dither: DitherMode;
  /** Palette index of (ramp, shade) — shade clamps to the ramp. */
  ix(name: string, shade: number): number;
  len(name: string): number;
  top(name: string): number;
  /** Horizontal light sign: +1 light from the left, −1 from the right. */
  lightX: number;
}

export function makeBgCtx(
  W: number,
  H: number,
  rng: Rng,
  style: StyleProfile,
  era: EraSpec,
  tod: TimeOfDay,
  celestialX: number,
): BgCtx {
  const pal = deriveBgPalette(style, era, tod);
  return {
    W,
    H,
    rng,
    style,
    era,
    tod,
    pal,
    dither: era.dither ?? style.dither,
    ix: pal.ix,
    len: pal.len,
    top: pal.top,
    lightX: celestialX <= 0.5 ? 1 : -1,
  };
}
