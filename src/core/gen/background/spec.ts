// Era grammar + time-of-day: the two axes every background layer consults.
// Eras are style grammars (colors-per-ramp, dither, detail density, plane
// count) — resolution is a separate canvas param, exactly as on real hardware
// the look came from palette rules, not pixel size.

import type { DitherMode } from "../../style/profile";

export type Era = "8bit" | "16bit";
export type TimeOfDay = "day" | "sunset" | "night" | "dawn";
export type CelestialKind = "none" | "sun" | "moon";
export type MoonPhase = "full" | "gibbous" | "half" | "crescent";

export interface EraSpec {
  id: Era;
  /** Shades per material ramp. */
  rampSize: number;
  /** Sky gradient band count. */
  skyBands: number;
  /** Forced dither mode; null keeps the style profile's. */
  dither: DitherMode | null;
  /** Fraction of each band boundary that dithers (0 = hard bands). */
  ditherWidth: number;
  /** Max terrain planes. */
  maxPlanes: number;
  /** Fog bands between planes. */
  fog: boolean;
  /** Structural detail quantum: 2 = chunky 2×2 blocks (8-bit). */
  quantum: 1 | 2;
  /** Cloud shading values. */
  cloudShades: number;
}

export const ERAS: Record<Era, EraSpec> = {
  "8bit": {
    id: "8bit",
    rampSize: 3,
    skyBands: 3,
    dither: "none",
    ditherWidth: 0,
    maxPlanes: 2,
    fog: false,
    quantum: 2,
    cloudShades: 2,
  },
  "16bit": {
    id: "16bit",
    rampSize: 4,
    skyBands: 5,
    dither: null,
    ditherWidth: 0.4,
    maxPlanes: 3,
    fog: true,
    quantum: 1,
    cloudShades: 3,
  },
};

/** Common parsed params every theme receives. */
export interface BgParams {
  tod: TimeOfDay;
  celestial: CelestialKind;
  celestialSize: number;
  celestialX: number;
  celestialY: number;
  moonPhase: MoonPhase;
  /** Star density multiplier (time-of-day gates visibility). */
  stars: number;
  cloudStyle: "cumulus" | "stratus" | "cirrus";
  cloudCover: number;
  cloudScale: number;
  /** Requested terrain planes (era caps it). */
  planes: number;
  /** Far-plane horizon height fraction. */
  horizon: number;
  /** 0 rolling … 1 alpine. */
  rugged: number;
  /** Structure density (buildings, trees, cacti…). */
  density: number;
  haze: boolean;
  fog: boolean;
}
