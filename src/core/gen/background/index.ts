// Parallax background generator, craft-spec stack (docs/background-craft.md):
// sky → stars → celestial → clouds → [ridge, fog]... — every layer seamlessly
// horizontally periodic, exported with engine-ready scroll metadata.

import { PixelBuffer } from "../../pixelbuffer";
import { Rng } from "../../rng";
import { paletteOf, roleIndexer, type Role, type StyleProfile } from "../../style/profile";
import { bool, num, str, type GenParams, type Generator, type LayerResult } from "../types";
import {
  celestialLayer,
  cloudsLayer,
  fogLayer,
  ridgeLayer,
  skyLayer,
  starsLayer,
  type CelestialSpec,
  type CloudStyle,
  type LayerCtx,
  type RidgeSpec,
} from "./layers";

const SIZES: Record<string, [number, number]> = {
  "320x180": [320, 180],
  "480x270": [480, 270],
  "640x360": [640, 360],
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

interface RidgePlan {
  name: string;
  role: Role;
  nearness: number;
  scroll: number;
}

const RIDGE_PLANS: RidgePlan[][] = [
  [],
  [{ name: "ridge-near", role: "ridgeNear", nearness: 1, scroll: 0.72 }],
  [
    { name: "ridge-far", role: "ridgeFar", nearness: 0, scroll: 0.2 },
    { name: "ridge-near", role: "ridgeNear", nearness: 1, scroll: 0.72 },
  ],
  [
    { name: "ridge-far", role: "ridgeFar", nearness: 0, scroll: 0.2 },
    { name: "ridge-mid", role: "ridgeMid", nearness: 0.5, scroll: 0.42 },
    { name: "ridge-near", role: "ridgeNear", nearness: 1, scroll: 0.72 },
  ],
];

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
      key: "celestial",
      label: "Celestial body",
      type: "enum",
      options: [
        { value: "none", label: "None" },
        { value: "sun", label: "Sun" },
        { value: "moon", label: "Moon" },
      ],
      default: "sun",
    },
    { key: "celestialSize", label: "Celestial size", type: "int", min: 8, max: 48, default: 20 },
    { key: "celestialX", label: "Celestial X", type: "float", min: 0, max: 1, step: 0.01, default: 0.68 },
    { key: "celestialY", label: "Celestial Y", type: "float", min: 0, max: 1, step: 0.01, default: 0.24 },
    { key: "stars", label: "Star density", type: "float", min: 0, max: 1, step: 0.01, default: 0.1 },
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
    { key: "ridges", label: "Ridge layers", type: "int", min: 0, max: 3, default: 3 },
    { key: "ridgeHeight", label: "Far ridge height", type: "float", min: 0.35, max: 0.72, step: 0.01, default: 0.55 },
    { key: "jaggedness", label: "Jaggedness", type: "float", min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: "haze", label: "Distance haze", type: "toggle", default: true },
    { key: "fog", label: "Fog bands", type: "toggle", default: true },
  ],
  generate(seed: string, params: GenParams, style: StyleProfile) {
    const [W, H] = SIZES[str(params.size, "320x180")] ?? SIZES["320x180"];
    const palette = paletteOf(style);
    const rng = new Rng(seed);
    const ctx: LayerCtx = {
      W,
      H,
      rng,
      style,
      palette,
      idx: roleIndexer(style, palette),
      dither: style.dither,
    };

    const celestial: CelestialSpec = {
      kind: str(params.celestial, "none") as CelestialSpec["kind"],
      sizePx: num(params.celestialSize, 20),
      px: num(params.celestialX, 0.68),
      py: num(params.celestialY, 0.24),
    };

    const layers: LayerResult[] = [
      {
        name: "sky",
        buffer: skyLayer(ctx, celestial),
        meta: { scrollX: 0, scrollY: 0, loop: false },
      },
      {
        name: "stars",
        buffer: starsLayer(ctx, num(params.stars)),
        meta: { scrollX: 0.03, scrollY: 0.03, loop: true },
      },
      {
        name: "celestial",
        buffer: celestialLayer(ctx, celestial),
        meta: { scrollX: 0, scrollY: 0, loop: false },
      },
      {
        name: "clouds",
        buffer: cloudsLayer(ctx, str(params.cloudStyle, "cumulus") as CloudStyle, num(params.cloudCover), num(params.cloudScale, 1)),
        meta: { scrollX: 0.08, scrollY: 0.05, loop: true, autoScrollX: 2 },
      },
    ];

    const jag = num(params.jaggedness, 0.5);
    const haze = bool(params.haze, true);
    const fog = bool(params.fog, true);
    const farHeight = num(params.ridgeHeight, 0.55);
    const plans = RIDGE_PLANS[Math.max(0, Math.min(3, num(params.ridges, 3)))];

    const heightOf = (nearness: number): number => lerp(farHeight, 0.26, nearness);

    plans.forEach((plan, i) => {
      const nearness = plan.nearness;
      const spec: RidgeSpec = {
        name: plan.name,
        role: plan.role,
        heightFrac: heightOf(nearness),
        amp: lerp(0.11, 0.05, nearness) * (0.5 + jag),
        cycles: Math.max(1 + i, Math.round(W / lerp(280, 120, nearness))),
        octaves: nearness === 0 ? 3 + Math.round(jag) : 4,
        warp: lerp(0.2 + 0.2 * jag, 0.1, nearness),
        peakPow: lerp(1.3 + 0.5 * jag, 0.85, nearness),
        values: nearness === 0 ? 1 : nearness === 1 ? 3 : 2,
        skyHaze: haze && nearness === 0,
      };
      layers.push({
        name: plan.name,
        buffer: ridgeLayer(ctx, spec),
        meta: { scrollX: plan.scroll, scrollY: plan.scroll * 0.8, loop: true },
      });
      // A fog band in front of each ridge except the nearest — atmosphere
      // between layers, not one haze pass behind everything.
      const next = plans[i + 1];
      if (fog && next) {
        const fogTop = 1 - heightOf(next.nearness) - 0.04;
        const fogName = i === 0 ? "fog-far" : "fog-mid";
        const scroll = (plan.scroll + next.scroll) / 2;
        layers.push({
          name: fogName,
          buffer: fogLayer(ctx, fogTop, fogName),
          meta: { scrollX: scroll, scrollY: scroll * 0.8, loop: true, autoScrollX: 1 },
        });
      }
    });

    return {
      width: W,
      height: H,
      composed: PixelBuffer.composite(layers.map((l) => l.buffer), W, H),
      layers,
    };
  },
};
