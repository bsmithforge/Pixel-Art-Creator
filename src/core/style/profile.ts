// A StyleProfile is the whole "house style" in one object: the master palette
// (as named ramps), which ramp each semantic role uses, and how the shared
// style passes behave. Generators only speak in roles — swap the profile and
// every recipe in the library re-skins together.

import { Palette, type Ramp } from "../palette";

export type OutlineMode = "none" | "selective" | "full";
export type DitherMode = "none" | "checker" | "bayer4";

export type Role =
  | "sky"
  | "clouds"
  | "stars"
  | "celestial"
  | "ridgeFar"
  | "ridgeMid"
  | "ridgeNear"
  | "foliage"
  | "earth"
  | "stone"
  | "skin"
  | "outfitA"
  | "outfitB"
  | "metal"
  | "hair"
  | "ink";

export interface StyleProfile {
  id: string;
  name: string;
  ramps: Ramp[];
  /** role → ramp name */
  roles: Record<Role, string>;
  outline: OutlineMode;
  dither: DitherMode;
  /** Direction light comes FROM; {0,0} disables auto-shading. */
  lightDir: { x: number; y: number };
}

export function paletteOf(style: StyleProfile): Palette {
  return new Palette(style.ramps);
}

/** Convenience: (role, shade) → palette index, via the style's role mapping. */
export function roleIndexer(style: StyleProfile, palette: Palette) {
  return (role: Role, shade: number): number => palette.index(style.roles[role], shade);
}

export function inkIndex(style: StyleProfile, palette: Palette): number {
  return palette.index(style.roles.ink, 0);
}

// ---- presets ---------------------------------------------------------------

const VERDANT_RAMPS: Ramp[] = [
  { name: "sky", colors: ["#35356e", "#4a6aa8", "#6fa3cc", "#a8d9e0"] },
  { name: "clouds", colors: ["#8a8fb5", "#b3b8d1", "#dcdfe8", "#f7f6f2"] },
  { name: "celestial", colors: ["#c9702e", "#e8a83d", "#facc5c", "#fdf0b8"] },
  { name: "foliage", colors: ["#2b5c34", "#3d8547", "#5cad4f", "#94d16b"] },
  { name: "earth", colors: ["#543425", "#7a4d33", "#a06e44", "#c79a63"] },
  { name: "stone", colors: ["#4d4d63", "#6e6e8a", "#9494ad", "#bfbfd4"] },
  { name: "skin", colors: ["#7a4030", "#a86342", "#d18f60", "#f0bd8d"] },
  { name: "accentA", colors: ["#7a2438", "#ad3346", "#d95c50", "#f2946e"] },
  { name: "accentB", colors: ["#1f4473", "#2e6b9e", "#4a9cc4", "#7fd0e0"] },
  { name: "metal", colors: ["#3f4f5e", "#5e7587", "#87a2b0", "#bad0d6"] },
  { name: "hair", colors: ["#2b2033", "#473047", "#6e455c", "#9c6663"] },
  { name: "ink", colors: ["#221a2b"] },
];

const NEON_RAMPS: Ramp[] = [
  { name: "sky", colors: ["#120e26", "#251b4d", "#3d2e75", "#5e4aa3"] },
  { name: "clouds", colors: ["#362b63", "#514087", "#7359b0", "#a184d4"] },
  { name: "celestial", colors: ["#8f3d99", "#c25eb5", "#ed8ad1", "#fac9e8"] },
  { name: "foliage", colors: ["#0e3340", "#14524f", "#218563", "#3dba78"] },
  { name: "earth", colors: ["#261c38", "#3d2e52", "#5e476e", "#87628f"] },
  { name: "stone", colors: ["#1f1f38", "#363657", "#575782", "#8282ad"] },
  { name: "skin", colors: ["#613350", "#944d63", "#c77a75", "#edb08f"] },
  { name: "accentA", colors: ["#961f52", "#d13363", "#fa617f", "#ffa3a3"] },
  { name: "accentB", colors: ["#0e5270", "#1791a8", "#2ecfd4", "#85f5e3"] },
  { name: "metal", colors: ["#303052", "#4d4d78", "#7373a1", "#a6a6cf"] },
  { name: "hair", colors: ["#1f1438", "#3b2159", "#633385", "#9c52a8"] },
  { name: "ink", colors: ["#0d0918"] },
];

const BASE_ROLES: Record<Role, string> = {
  sky: "sky",
  clouds: "clouds",
  stars: "clouds",
  celestial: "celestial",
  ridgeFar: "stone",
  ridgeMid: "foliage",
  ridgeNear: "earth",
  foliage: "foliage",
  earth: "earth",
  stone: "stone",
  skin: "skin",
  outfitA: "accentA",
  outfitB: "accentB",
  metal: "metal",
  hair: "hair",
  ink: "ink",
};

export const STYLE_PRESETS: StyleProfile[] = [
  {
    id: "verdant-dawn",
    name: "Verdant Dawn",
    ramps: VERDANT_RAMPS,
    roles: { ...BASE_ROLES },
    outline: "selective",
    dither: "bayer4",
    lightDir: { x: 0, y: -1 },
  },
  {
    id: "neon-dusk",
    name: "Neon Dusk",
    ramps: NEON_RAMPS,
    roles: { ...BASE_ROLES, ridgeMid: "metal" },
    outline: "selective",
    dither: "bayer4",
    lightDir: { x: 0, y: -1 },
  },
];
