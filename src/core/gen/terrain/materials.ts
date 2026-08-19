// Material definitions (docs/terrain-craft.md §3–4).
//
// Materials speak in style ROLES, never colours, so a style swap re-skins every
// tileset. Two rules drive this table:
//
// * **Perspective changes what the material IS.** Top-down grass is a green
//   field seen from above; side-view "grass" is a dirt body wearing a grass
//   lip. Same material id, different body role — so each has its own look.
// * **The interior lives in a narrow shade window.** Shade 0 of every ramp is
//   reserved for edging and shade work, so interiors stay quiet and detail
//   concentrates at edges. Wide interior ranges are what made the first pass
//   read as noise and made the tile grid obvious.

import type { Role } from "../../style/profile";

export type Perspective = "topdown" | "side";

export interface AccentSpec {
  /** Ramp role the accent draws from; defaults to the look's body role. */
  role?: Role;
  /** Shade offset from the interior window's light end. Keep small. */
  offset: number;
  shape: "dot" | "pebble" | "tuft" | "blade";
  /** Accents per tile. Two is usually already too many at 16×16. */
  count: number;
}

export interface Look {
  bodyRole: Role;
  /** Edging colour on open sides; defaults to the body ramp. */
  edgeRole?: Role;
  /** Side-view lip material. */
  capRole?: Role;
  /** Side-view lip depth as a fraction of tile size. 0 ⇒ no lip. */
  lipFrac: number;
  /**
   * Centre of the interior shade window, 0 (dark) → 1 (light), in ramp space.
   * The tier sets the window's width — that is the shade budget.
   */
  bodyShade01: number;
  accent?: AccentSpec;
}

export interface MaterialDef {
  id: string;
  name: string;
  topdown: Look;
  side: Look;
  /** Share of the tile held by the flat majority band (docs §3.2). */
  flatness: number;
  /** Lattice cycles across one tile — texture grain. */
  cycles: number;
  octaves: number;
}

export const MATERIALS: readonly MaterialDef[] = [
  {
    id: "grass",
    name: "Grass / dirt",
    topdown: {
      bodyRole: "foliage",
      bodyShade01: 0.55,
      lipFrac: 0,
      accent: { offset: 1, shape: "tuft", count: 2 },
    },
    side: {
      bodyRole: "earth",
      capRole: "foliage",
      bodyShade01: 0.5,
      lipFrac: 0.3,
      accent: { offset: -1, shape: "pebble", count: 1 },
    },
    flatness: 0.8,
    cycles: 3,
    octaves: 2,
  },
  {
    id: "stone",
    name: "Stone",
    topdown: {
      bodyRole: "stone",
      bodyShade01: 0.5,
      lipFrac: 0,
      accent: { offset: 1, shape: "pebble", count: 1 },
    },
    side: {
      bodyRole: "stone",
      bodyShade01: 0.45,
      lipFrac: 0,
      accent: { offset: 1, shape: "pebble", count: 1 },
    },
    // Stone reads as facets: coarser lattice, less flat field than soil.
    flatness: 0.72,
    cycles: 2,
    octaves: 2,
  },
  {
    id: "sand",
    name: "Sand",
    topdown: { bodyRole: "earth", bodyShade01: 0.9, lipFrac: 0, accent: { offset: -1, shape: "dot", count: 1 } },
    side: { bodyRole: "earth", bodyShade01: 0.85, lipFrac: 0, accent: { offset: -1, shape: "dot", count: 1 } },
    // The flattest of the four — sand's whole character is low contrast.
    flatness: 0.86,
    cycles: 2,
    octaves: 2,
  },
  {
    id: "snow",
    name: "Snow",
    topdown: { bodyRole: "clouds", bodyShade01: 0.92, lipFrac: 0, accent: { offset: -1, shape: "dot", count: 1 } },
    side: {
      bodyRole: "clouds",
      capRole: "clouds",
      bodyShade01: 0.85,
      lipFrac: 0.2,
      accent: { offset: -1, shape: "dot", count: 1 },
    },
    flatness: 0.84,
    cycles: 3,
    octaves: 2,
  },
];

export function getMaterial(id: string): MaterialDef {
  return MATERIALS.find((m) => m.id === id) ?? MATERIALS[0];
}

export function lookOf(material: MaterialDef, perspective: Perspective): Look {
  return perspective === "side" ? material.side : material.topdown;
}

/**
 * Accent footprints, origin at top-left. Every shape is ≥2px in its long axis —
 * a single pixel would be exactly the orphan the cluster rule forbids.
 */
export const ACCENT_SHAPES: Record<AccentSpec["shape"], readonly [number, number][]> = {
  dot: [
    [0, 0],
    [1, 0],
  ],
  pebble: [
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  tuft: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  blade: [
    [0, 0],
    [0, 1],
  ],
};
