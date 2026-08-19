// The single `parallax-bg` generator. Everything it draws comes from three
// axes — style preset (hue identity) × era (8/16-bit style grammar) × time of
// day (lighting) — resolved into a BgCtx, which a theme then assembles into a
// layer stack. Layers are horizontally periodic and carry engine-ready scroll
// metadata (docs/background-craft.md).

import { PixelBuffer } from "../../pixelbuffer";
import { Rng } from "../../rng";
import type { StyleProfile } from "../../style/profile";
import { makeBgCtx } from "./context";
import { autoCelestial } from "./tod";
import { ERAS, type BgParams, type Era, type TimeOfDay } from "./spec";
import type { CelestialSpec } from "./atmosphere";
import { THEMES, THEME_IDS, type ThemeId } from "./themes";
import { bool, num, str, type GenParams, type Generator } from "../types";

const SIZES: Record<string, [number, number]> = {
  "320x180": [320, 180],
  "480x270": [480, 270],
  "640x360": [640, 360],
};

export const parallaxBackground: Generator = {
  id: "parallax-bg",
  name: "Parallax Background",
  category: "background",
  schema: [
    {
      key: "size",
      label: "Canvas",
      type: "enum",
      options: [
        { value: "320x180", label: "320 × 180" },
        { value: "480x270", label: "480 × 270" },
        { value: "640x360", label: "640 × 360" },
      ],
      default: "320x180",
    },
    {
      key: "theme",
      label: "Theme",
      type: "enum",
      options: THEME_IDS.map((id) => ({ value: id, label: THEMES[id].name })),
      default: "meadow",
    },
    {
      key: "era",
      label: "Era",
      type: "enum",
      options: [
        { value: "16bit", label: "16-bit (4–5 shades, dither)" },
        { value: "8bit", label: "8-bit (3 shades, hard bands)" },
      ],
      default: "16bit",
    },
    {
      key: "timeOfDay",
      label: "Time of day",
      type: "enum",
      options: [
        { value: "day", label: "Day" },
        { value: "sunset", label: "Sunset" },
        { value: "night", label: "Night" },
        { value: "dawn", label: "Dawn" },
      ],
      default: "day",
    },
    {
      key: "celestial",
      label: "Celestial body",
      type: "enum",
      options: [
        { value: "auto", label: "Auto (follows time)" },
        { value: "none", label: "None" },
        { value: "sun", label: "Sun" },
        { value: "moon", label: "Moon" },
      ],
      default: "auto",
    },
    {
      key: "moonPhase",
      label: "Moon phase",
      type: "enum",
      options: [
        { value: "full", label: "Full" },
        { value: "gibbous", label: "Gibbous" },
        { value: "half", label: "Half" },
        { value: "crescent", label: "Crescent" },
      ],
      default: "full",
    },
    { key: "celestialSize", label: "Celestial size", type: "int", min: 8, max: 48, default: 20 },
    { key: "celestialX", label: "Celestial X", type: "float", min: 0, max: 1, step: 0.01, default: 0.68 },
    { key: "celestialY", label: "Celestial Y", type: "float", min: 0, max: 1, step: 0.01, default: 0.24 },
    { key: "stars", label: "Star density", type: "float", min: 0, max: 1, step: 0.01, default: 0.35 },
    {
      key: "cloudStyle",
      label: "Cloud type",
      type: "enum",
      options: [
        { value: "cumulus", label: "Cumulus (puffy)" },
        { value: "stratus", label: "Stratus (sheets)" },
        { value: "cirrus", label: "Cirrus (wisps)" },
      ],
      default: "cumulus",
    },
    { key: "cloudCover", label: "Cloud cover", type: "float", min: 0, max: 1, step: 0.01, default: 0.45 },
    { key: "cloudScale", label: "Cloud scale", type: "float", min: 0.5, max: 2.5, step: 0.05, default: 1 },
    { key: "planes", label: "Depth planes", type: "int", min: 0, max: 3, default: 3 },
    { key: "horizon", label: "Horizon height", type: "float", min: 0.35, max: 0.72, step: 0.01, default: 0.55 },
    { key: "rugged", label: "Ruggedness", type: "float", min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: "density", label: "Structure density", type: "float", min: 0, max: 1, step: 0.01, default: 0.6 },
    { key: "haze", label: "Distance haze", type: "toggle", default: true },
    { key: "fog", label: "Fog bands", type: "toggle", default: true },
  ],
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const [W, H] = SIZES[str(params.size, "320x180")] ?? SIZES["320x180"];
    const themeId = str(params.theme, "meadow") as ThemeId;
    const theme = THEMES[themeId] ?? THEMES.meadow;
    const era = ERAS[str(params.era, "16bit") as Era] ?? ERAS["16bit"];
    // Underground and deep space are lit the same at every hour.
    const tod = theme.forceTod ?? (str(params.timeOfDay, "day") as TimeOfDay);

    const p: BgParams = {
      tod,
      celestial: "none", // resolved below
      celestialSize: num(params.celestialSize, 20),
      celestialX: num(params.celestialX, 0.68),
      celestialY: num(params.celestialY, 0.24),
      moonPhase: str(params.moonPhase, "full") as BgParams["moonPhase"],
      stars: num(params.stars, 0.35),
      cloudStyle: str(params.cloudStyle, "cumulus") as BgParams["cloudStyle"],
      cloudCover: num(params.cloudCover, 0.45),
      cloudScale: num(params.cloudScale, 1),
      planes: num(params.planes, 3),
      horizon: num(params.horizon, 0.55),
      rugged: num(params.rugged, 0.5),
      density: num(params.density, 0.6),
      haze: bool(params.haze, true),
      fog: bool(params.fog, true),
    };

    const kindParam = str(params.celestial, "auto");
    p.celestial = (kindParam === "auto" ? autoCelestial(tod) : kindParam) as BgParams["celestial"];
    const celestial: CelestialSpec = {
      kind: p.celestial,
      sizePx: p.celestialSize,
      px: p.celestialX,
      py: p.celestialY,
      phase: p.moonPhase,
    };

    const rng = new Rng(seed);
    const ctx = makeBgCtx(W, H, rng, style, era, tod, p.celestialX);
    const layers = theme.build(ctx, p, celestial);

    return {
      width: W,
      height: H,
      composed: PixelBuffer.composite(layers.map((l) => l.buffer), W, H),
      layers,
      palette: ctx.pal.palette,
    };
  },
};
