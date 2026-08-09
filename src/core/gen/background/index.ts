// Parallax background generator: sky → stars → celestial → clouds → ridges,
// each on its own layer for separate export.

import { PixelBuffer } from "../../pixelbuffer";
import { Rng } from "../../rng";
import { paletteOf, roleIndexer, type Role, type StyleProfile } from "../../style/profile";
import { bool, num, str, type GenParams, type Generator, type LayerResult } from "../types";
import { celestialLayer, cloudsLayer, ridgeLayer, skyLayer, starsLayer, type LayerCtx } from "./layers";

const SIZES: Record<string, [number, number]> = {
  "320x180": [320, 180],
  "480x270": [480, 270],
  "640x360": [640, 360],
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// Which roles the ridge stack uses at each layer count (far → near).
const RIDGE_SETS: Role[][] = [
  [],
  ["ridgeNear"],
  ["ridgeFar", "ridgeNear"],
  ["ridgeFar", "ridgeMid", "ridgeNear"],
];

const RIDGE_NAMES: Record<string, string> = {
  ridgeFar: "ridge-far",
  ridgeMid: "ridge-mid",
  ridgeNear: "ridge-near",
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
    { key: "celestialX", label: "Celestial X", type: "float", min: 0, max: 1, step: 0.01, default: 0.72 },
    { key: "celestialY", label: "Celestial Y", type: "float", min: 0, max: 1, step: 0.01, default: 0.22 },
    { key: "stars", label: "Star density", type: "float", min: 0, max: 1, step: 0.01, default: 0.12 },
    { key: "cloudCover", label: "Cloud cover", type: "float", min: 0, max: 1, step: 0.01, default: 0.38 },
    { key: "cloudScale", label: "Cloud scale", type: "float", min: 0.5, max: 3, step: 0.05, default: 1 },
    { key: "cloudStretch", label: "Cloud stretch", type: "float", min: 1, max: 4, step: 0.1, default: 2.4 },
    { key: "ridges", label: "Ridge layers", type: "int", min: 0, max: 3, default: 3 },
    { key: "ridgeHeight", label: "Far ridge height", type: "float", min: 0.25, max: 0.9, step: 0.01, default: 0.55 },
    { key: "jaggedness", label: "Jaggedness", type: "float", min: 0, max: 1, step: 0.01, default: 0.5 },
    { key: "haze", label: "Distance haze", type: "toggle", default: true },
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

    const layers: LayerResult[] = [
      { name: "sky", buffer: skyLayer(ctx) },
      { name: "stars", buffer: starsLayer(ctx, num(params.stars)) },
      {
        name: "celestial",
        buffer: celestialLayer(
          ctx,
          str(params.celestial, "none") as "none" | "sun" | "moon",
          num(params.celestialSize, 20),
          num(params.celestialX, 0.72),
          num(params.celestialY, 0.22),
        ),
      },
      {
        name: "clouds",
        buffer: cloudsLayer(ctx, num(params.cloudCover), num(params.cloudScale, 1), num(params.cloudStretch, 2.4)),
      },
    ];

    const haze = bool(params.haze, true);
    const jag = num(params.jaggedness, 0.5);
    const ridgeSet = RIDGE_SETS[Math.max(0, Math.min(3, num(params.ridges, 3)))];
    // Depth: far mountains are tall, jagged, narrow-featured and hazy-light;
    // the near ridge is the low rolling ground the level plays on.
    ridgeSet.forEach((role, k) => {
      const nearness = ridgeSet.length === 1 ? 1 : k / (ridgeSet.length - 1);
      layers.push({
        name: RIDGE_NAMES[role],
        buffer: ridgeLayer(ctx, {
          name: RIDGE_NAMES[role],
          role,
          heightFrac: lerp(num(params.ridgeHeight, 0.55), 0.24, nearness),
          amp: lerp(0.16, 0.05, nearness) * (0.35 + 1.3 * jag),
          scale: lerp(W * 0.22, W * 0.5, nearness) / (0.6 + 0.8 * jag),
          fillShade: haze ? 1 + Math.round((1 - nearness) * 2) : 1,
          texture: nearness === 1 ? 0.3 : 0,
        }),
      });
    });

    return {
      width: W,
      height: H,
      composed: PixelBuffer.composite(layers.map((l) => l.buffer), W, H),
      layers,
    };
  },
};
