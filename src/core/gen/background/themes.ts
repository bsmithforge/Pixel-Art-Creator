// Themes: the layer stacks. Every theme is assembled from the same four
// modules — atmosphere (sky side), terrain (heightfields + fill), features
// (structural content) — so a theme file is a recipe, never new drawing code.
//
// Two rules shape every stack, both from docs/background-craft.md:
//
//  - Contrast dies with distance. The far plane is a single value borrowing
//    the SKY ramp (that is the hue-shift toward sky); mid gets a 2-value
//    slope split; near gets 3 values plus edge-concentrated texture.
//  - Atmosphere goes BETWEEN layers. A fog band sits in front of each plane
//    except the nearest — never one haze pass behind everything, which is
//    what merged v2's far ridge and fog into a single flat wall.

import { PixelBuffer } from "../../pixelbuffer";
import { ditherPick } from "../../style/passes";
import type { LayerResult } from "../types";
import type { BgCtx } from "./context";
import type { BgParams, TimeOfDay } from "./spec";
import {
  celestialLayer,
  cloudsLayer,
  fogLayer,
  nebulaLayer,
  precipLayer,
  skyLayer,
  starsLayer,
  type CelestialSpec,
} from "./atmosphere";
import {
  canopyHeights,
  ceilingHeights,
  duneHeights,
  fillSilhouette,
  grassTexture,
  leafTexture,
  ridgeHeights,
  sandTexture,
  skylineHeights,
  snowcapTexture,
  strataTexture,
  waterLayer,
  type FillSpec,
} from "./terrain";
import {
  cactiBand,
  coniferBand,
  crystalsLayer,
  drawRooftops,
  drawWindows,
  fissureOverlay,
  planetLayer,
  plumeLayer,
  reedsLayer,
  spikesLayer,
  surfaceScatter,
  trunksLayer,
} from "./features";

export type ThemeId =
  | "meadow"
  | "forest"
  | "desert"
  | "snow"
  | "ocean"
  | "city"
  | "cave"
  | "swamp"
  | "volcano"
  | "space";

export interface ThemeSpec {
  id: ThemeId;
  name: string;
  /**
   * Themes with no sky pin the hour: underground and deep space are lit the
   * same at noon and midnight, so the time-of-day control has nothing to say
   * about them. Pinning keeps their palettes from being washed out by a
   * daylight sky ramp they never draw.
   */
  forceTod?: TimeOfDay;
  build(ctx: BgCtx, p: BgParams, celestial: CelestialSpec): LayerResult[];
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---- stack scaffolding -----------------------------------------------------

/** Scroll factors from the craft-spec band table. */
const SKY_SCROLL = { scrollX: 0, scrollY: 0, loop: false } as const;
const STAR_SCROLL = { scrollX: 0.03, scrollY: 0.03, loop: true } as const;
const CLOUD_SCROLL = { scrollX: 0.08, scrollY: 0.05, loop: true, autoScrollX: 2 } as const;

/** Depth plane: how near it is (0 far … 1 near), its name and scroll factor. */
export interface Plane {
  nearness: number;
  name: string;
  scroll: number;
  /** Terrain height as a fraction of canvas height. */
  heightFrac: number;
  /** Value budget: far 1 · mid 2 · near 3. */
  values: 1 | 2 | 3;
}

const PLANE_NAMES = [
  [],
  ["near"],
  ["far", "near"],
  ["far", "mid", "near"],
];

/**
 * Resolve the requested depth planes against the era cap. Nearness spreads
 * evenly 0→1 so heights, scroll factors and value budgets all interpolate
 * from one number, and the bands overlap 15–20% vertically by construction.
 */
export function planesOf(ctx: BgCtx, p: BgParams): Plane[] {
  const n = Math.max(0, Math.min(ctx.era.maxPlanes, Math.round(p.planes)));
  const names = PLANE_NAMES[n];
  return names.map((name, i) => {
    const nearness = n === 1 ? 1 : i / (n - 1);
    return {
      nearness,
      name,
      scroll: lerp(0.2, 0.72, nearness),
      heightFrac: lerp(p.horizon, 0.26, nearness),
      values: (nearness === 0 ? 1 : nearness >= 1 ? 3 : 2) as 1 | 2 | 3,
    };
  });
}

/** Accumulates the stack so themes read as a list of layers, top to bottom. */
class Stack {
  readonly layers: LayerResult[] = [];

  add(name: string, buffer: PixelBuffer, meta: LayerResult["meta"]): void {
    this.layers.push({ name, buffer, meta });
  }

  /** A plane's terrain, plus anything drawn onto the same buffer. */
  plane(plane: Plane, buffer: PixelBuffer): void {
    this.add(`plane-${plane.name}`, buffer, {
      scrollX: plane.scroll,
      scrollY: plane.scroll * 0.8,
      loop: true,
    });
  }

  /** Extra content riding a plane (trees, windows, props) at its scroll rate. */
  onPlane(name: string, plane: Plane, buffer: PixelBuffer): void {
    this.add(name, buffer, { scrollX: plane.scroll, scrollY: plane.scroll * 0.8, loop: true });
  }
}

/**
 * The sky side, shared by every above-ground theme: gradient sky, stars,
 * celestial body, clouds. Order is fixed — the body sits in front of the
 * stars and behind the clouds.
 */
function skyStack(
  s: Stack,
  ctx: BgCtx,
  p: BgParams,
  celestial: CelestialSpec,
  opts: { clouds?: boolean; starsMaxY?: number } = {},
): void {
  s.add("sky", skyLayer(ctx, celestial), SKY_SCROLL);
  s.add("stars", starsLayer(ctx, p.stars, { maxYFrac: opts.starsMaxY }), STAR_SCROLL);
  s.add("celestial", celestialLayer(ctx, celestial), SKY_SCROLL);
  if (opts.clouds !== false) {
    s.add("clouds", cloudsLayer(ctx, p.cloudStyle, p.cloudCover, p.cloudScale), CLOUD_SCROLL);
  }
}

/**
 * A fog band in front of `plane`, topped just above the NEXT plane's ridge so
 * it reads as air between the two rather than a curtain over both.
 */
function fogBetween(s: Stack, ctx: BgCtx, p: BgParams, plane: Plane, next: Plane): void {
  if (!p.fog || !ctx.era.fog) return;
  const scroll = (plane.scroll + next.scroll) / 2;
  const name = `fog-${plane.name}`;
  s.add(name, fogLayer(ctx, 1 - next.heightFrac - 0.04, name), {
    scrollX: scroll,
    scrollY: scroll * 0.8,
    loop: true,
    autoScrollX: 1,
  });
}

/** Far planes borrow the sky ramp when haze is on — contrast dies with distance. */
const hazed = (p: BgParams, plane: Plane): boolean => p.haze && plane.nearness === 0;

/** Ridge roughness knobs shared by the fbm-silhouette themes. */
function ridgeOpts(ctx: BgCtx, p: BgParams, plane: Plane, i: number) {
  const rugged = p.rugged;
  return {
    heightFrac: plane.heightFrac,
    amp: lerp(0.11, 0.05, plane.nearness) * (0.5 + rugged),
    cycles: Math.max(1 + i, Math.round(ctx.W / lerp(280, 120, plane.nearness))),
    octaves: plane.nearness === 0 ? 3 + Math.round(rugged) : 4,
    warp: lerp(0.2 + 0.2 * rugged, 0.1, plane.nearness),
    peakPow: lerp(1.3 + 0.5 * rugged, 0.85, plane.nearness),
  };
}

/** Standard fill spec for a plane of `ramp`; themes override what they need. */
function planeFill(
  ctx: BgCtx,
  p: BgParams,
  plane: Plane,
  heights: Int32Array,
  ramp: string,
  extra: Partial<FillSpec> = {},
): PixelBuffer {
  // Depth reads as VALUE: the mid plane sits a step lighter (more air between
  // it and the camera) than the near plane. Giving both the same shade — the
  // obvious default — merges them into one mass wherever the fog is thin.
  const baseShade = plane.nearness >= 1 ? 1 : 2;
  return fillSilhouette(ctx, {
    name: `plane-${plane.name}`,
    heights,
    ramp,
    baseShade: Math.min(baseShade, ctx.top(ramp)),
    values: plane.values,
    skyHaze: hazed(p, plane),
    crestLight: plane.nearness >= 1,
    ...extra,
  });
}

// ---- themes ----------------------------------------------------------------

const meadow: ThemeSpec = {
  id: "meadow",
  name: "Meadow",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    const planes = planesOf(ctx, p);
    planes.forEach((plane, i) => {
      // Far = jagged peaks, near = rolling grass. Peaks want a high peakPow,
      // hills a low one, so the shape changes with depth, not just the color.
      const o = ridgeOpts(ctx, p, plane, i);
      const rolling = plane.nearness > 0;
      const heights = ridgeHeights(ctx, `meadow-${plane.name}`, {
        ...o,
        peakPow: rolling ? 0.8 : o.peakPow,
        octaves: rolling ? 2 : o.octaves,
        ridged: !rolling,
      });
      const ramp = plane.nearness === 0 ? "stone" : "foliage";
      const buf = planeFill(ctx, p, plane, heights, ramp, {
        texture: plane.values >= 3 ? grassTexture(ctx, `meadow-${plane.name}`) : undefined,
      });
      s.plane(plane, buf);
      if (plane.nearness >= 1 && p.density > 0) {
        s.onPlane("flowers", plane, surfaceScatter(ctx, heights, {
          ramp: "accentA",
          density: p.density,
          spread: 6,
          cell: 9,
        }));
      }
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, p, plane, next);
    });
    return s.layers;
  },
};

const forest: ThemeSpec = {
  id: "forest",
  name: "Forest",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    const planes = planesOf(ctx, p);
    planes.forEach((plane, i) => {
      const isNear = plane.nearness >= 1 && planes.length > 1;
      if (isNear) {
        // The near plane is overhead canopy hanging INTO frame, thick trunks
        // descending out of it, and a floor for them to stand on — trunks
        // that run off the bottom of an empty frame read as poles.
        const canopy = ceilingHeights(ctx, "forest-canopy", {
          heightFrac: 0.22,
          amp: 0.1,
          cycles: Math.max(2, Math.round(ctx.W / 90)),
          peakPow: 1.2,
        });
        s.onPlane("canopy-near", plane, fillSilhouette(ctx, {
          name: "canopy-near",
          heights: canopy,
          ramp: "foliage",
          // Shade 1, not 0: the leaf texture works by stepping a shade DOWN
          // for clusters and up for lit crowns, and on a fill already at the
          // bottom of the ramp the clusters clamp away — which is what left
          // the overhead canopy a flat green slab.
          baseShade: 1,
          values: 3,
          fromTop: true,
          // Drawn from the top, the canopy's "depth" runs the full band, so
          // the leaf clusters need a matching reach or only its fringe gets
          // texture and the mass above stays a flat green slab.
          texture: leafTexture(ctx, "canopy-near", ctx.H),
        }));
        s.onPlane("trunks", plane, trunksLayer(ctx, 0.26, p.density));
        const floor = ridgeHeights(ctx, "forest-floor", {
          heightFrac: 0.14,
          amp: 0.02,
          cycles: Math.max(2, Math.round(ctx.W / 100)),
          octaves: 2,
          peakPow: 0.8,
          ridged: false,
        });
        s.onPlane("floor", plane, fillSilhouette(ctx, {
          name: "floor",
          heights: floor,
          ramp: "foliage",
          baseShade: 0,
          values: 3,
          crestLight: true,
          texture: grassTexture(ctx, "forest-floor"),
        }));
      } else {
        const o = ridgeOpts(ctx, p, plane, i);
        const heights = canopyHeights(ctx, `forest-${plane.name}`, {
          ...o,
          amp: o.amp * 0.5,
          clumpW: lerp(30, 18, plane.nearness),
        });
        s.plane(plane, planeFill(ctx, p, plane, heights, "foliage", {
          texture: plane.values >= 3 ? leafTexture(ctx, `forest-${plane.name}`) : undefined,
        }));
      }
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, p, plane, next);
    });
    return s.layers;
  },
};

const desert: ThemeSpec = {
  id: "desert",
  name: "Desert",
  build(ctx, p, celestial) {
    const s = new Stack();
    // Big sky is the whole point of a desert: push the dunes down.
    const low: BgParams = { ...p, horizon: Math.min(p.horizon, 0.42) };
    skyStack(s, ctx, low, celestial);
    const planes = planesOf(ctx, low);
    planes.forEach((plane, i) => {
      const o = ridgeOpts(ctx, low, plane, i);
      // Dunes need several swells across the frame; inheriting the ridge
      // cycle count gave the far plane a single dune, which is a flat slab.
      const heights = duneHeights(ctx, `desert-${plane.name}`, {
        ...o,
        amp: lerp(0.1, 0.07, plane.nearness) * (0.6 + low.rugged),
        cycles: Math.max(2, Math.round(ctx.W / lerp(190, 105, plane.nearness))),
      });
      s.plane(plane, planeFill(ctx, low, plane, heights, plane.nearness === 0 ? "stone" : "earth", {
        values: Math.max(2, plane.values) as 2 | 3,
        formDepth: Math.round(ctx.H * 0.22),
        texture: plane.values >= 3 ? sandTexture(ctx, `desert-${plane.name}`) : undefined,
      }));
      if (plane.nearness > 0 && plane.nearness < 1 && p.density > 0) {
        s.onPlane("cacti", plane, cactiBand(ctx, 1 - plane.heightFrac + 0.06, p.density));
      }
      if (plane.nearness >= 1 && p.density > 0) {
        s.onPlane("rocks", plane, surfaceScatter(ctx, heights, {
          ramp: "stone",
          density: p.density * 0.5,
          spread: 2,
          size: 2,
        }));
      }
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, low, plane, next);
    });
    return s.layers;
  },
};

const snow: ThemeSpec = {
  id: "snow",
  name: "Snow",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    const planes = planesOf(ctx, p);
    planes.forEach((plane, i) => {
      const o = ridgeOpts(ctx, p, plane, i);
      // Alpine: tall peaks, high peakPow, snow above the snowline.
      const heights = ridgeHeights(ctx, `snow-${plane.name}`, {
        ...o,
        amp: o.amp * 1.35,
        peakPow: o.peakPow * 1.25,
      });
      const snowFrac = plane.heightFrac * 0.72;
      s.plane(plane, planeFill(ctx, p, plane, heights, "stone", {
        values: Math.max(2, plane.values) as 2 | 3,
        texture: hazed(p, plane) ? undefined : snowcapTexture(ctx, snowFrac),
      }));
      if (plane.nearness > 0 && p.density > 0) {
        s.onPlane(`conifers-${plane.name}`, plane, coniferBand(ctx, {
          baseFrac: 1 - plane.heightFrac + 0.08,
          sizePx: lerp(10, 22, plane.nearness),
          density: p.density * 0.8,
          shade: plane.nearness >= 1 ? 0 : 1,
          snow: true,
        }));
      }
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, p, plane, next);
    });
    s.add("snowfall", precipLayer(ctx, "snow", 0.7), {
      scrollX: 0.9,
      scrollY: 0.9,
      loop: true,
      autoScrollX: 6,
    });
    return s.layers;
  },
};

const ocean: ThemeSpec = {
  id: "ocean",
  name: "Ocean",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    // The waterline is the only ruler-straight line in the generator.
    const horizonFrac = clamp01(1 - p.horizon * 0.72);
    // A single distant isle: the focal element, deliberately not looping.
    // Clipping a ridge to a window gave it vertical walls — a rectangle, not
    // an island. An island is a construction: one broad hill sitting exactly
    // on the waterline, roughened just enough to lose the symmetry.
    if (p.density > 0) {
      const yH = Math.round(ctx.H * horizonFrac);
      const rough = ridgeHeights(ctx, "ocean-isle", {
        heightFrac: 0.5,
        amp: 0.04,
        cycles: 3,
        octaves: 3,
        peakPow: 1.2,
      });
      const heights = new Int32Array(ctx.W).fill(yH);
      const cx = ctx.W * 0.24;
      const half = ctx.W * 0.13;
      const peak = ctx.H * 0.1;
      for (let x = 0; x < ctx.W; x++) {
        const d = Math.abs(x - cx) / half;
        if (d >= 1) continue;
        // cos falloff: a headland profile, flat where it meets the water.
        const bump = Math.cos((d * Math.PI) / 2) ** 1.5;
        const jitter = (rough[x] / ctx.H - 0.5) * ctx.H * 0.1;
        heights[x] = Math.min(yH, yH - Math.round(peak * bump + jitter * bump));
      }
      s.add("isle", fillSilhouette(ctx, {
        name: "isle",
        heights,
        ramp: "stone",
        baseShade: 1,
        values: 1,
        skyHaze: p.haze,
      }), { scrollX: 0.18, scrollY: 0.14, loop: false });
    }
    const visible = celestial.kind !== "none";
    s.add("water", waterLayer(ctx, {
      horizonFrac,
      reflectX: visible ? celestial.px : null,
      reflectRamp: celestial.kind === "moon" ? "moon" : "sun",
      chop: p.rugged,
    }), { scrollX: 0.45, scrollY: 0.3, loop: true, autoScrollX: 1 });
    return s.layers;
  },
};

const city: ThemeSpec = {
  id: "city",
  name: "City",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    const planes = planesOf(ctx, p);
    // Windows light up at dusk and blaze at night; a daylight facade shows
    // only a few. This is the one place emissive color enters the theme.
    const litChance = { day: 0.05, sunset: 0.32, dawn: 0.14, night: 0.6 }[ctx.tod];
    planes.forEach((plane, i) => {
      const { yTop, buildings } = skylineHeights(ctx, `city-${plane.name}`, {
        baseFrac: plane.heightFrac * 0.72,
        tallFrac: plane.heightFrac,
        minW: Math.round(lerp(6, 16, plane.nearness)),
        maxW: Math.round(lerp(16, 40, plane.nearness)),
        density: 0.6 + p.density * 0.35,
      });
      const ramp = plane.nearness === 0 ? "stone" : plane.nearness >= 1 ? "earth" : "metal";
      const wallShade = plane.nearness >= 1 ? 0 : 1;
      const buf = fillSilhouette(ctx, {
        name: `plane-${plane.name}`,
        heights: yTop,
        ramp,
        baseShade: wallShade,
        // Flat facades: a building's value comes from its depth, not from
        // slope shading a vertical wall would never show anyway.
        values: 1,
        skyHaze: hazed(p, plane),
      });
      if (!hazed(p, plane)) {
        drawWindows(ctx, buf, buildings, {
          litChance: litChance * lerp(0.6, 1, plane.nearness),
          wallRamp: ramp,
          wallShade,
          pitch: plane.nearness >= 1 ? 2 : 1,
        });
        if (plane.nearness >= 1) drawRooftops(ctx, buf, buildings, ctx.ix(ramp, wallShade));
      }
      s.plane(plane, buf);
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, p, plane, next);
    });
    return s.layers;
  },
};

const cave: ThemeSpec = {
  id: "cave",
  name: "Cave",
  forceTod: "night",
  build(ctx, p) {
    const s = new Stack();
    s.add("void", caveVoid(ctx), SKY_SCROLL);

    const planes = planesOf(ctx, p);
    const nearest = planes[planes.length - 1];

    // ONE ceiling, not one per plane. Every ceiling fills from y=0, so a
    // stack of them is just the nearest one — three slabs of work for a flat
    // silhouette. Depth in a cave roof comes from the stalactites hanging out
    // of it at different sizes and values, so that is where the planes go.
    if (nearest) {
      const ceiling = ceilingHeights(ctx, "cave-ceiling", {
        heightFrac: 0.26,
        amp: 0.06 + 0.06 * p.rugged,
        cycles: Math.max(2, Math.round(ctx.W / 110)),
        peakPow: 1.4,
      });
      s.plane(nearest, fillSilhouette(ctx, {
        name: "ceiling",
        heights: ceiling,
        ramp: "stone",
        baseShade: 2,
        values: 3,
        fromTop: true,
        texture: strataTexture(ctx, "cave-ceiling"),
      }));
      for (const plane of planes) {
        if (p.density <= 0) break;
        s.onPlane(`stalactites-${plane.name}`, plane, spikesLayer(ctx, ceiling, {
          density: p.density * lerp(0.45, 0.8, plane.nearness),
          maxLen: Math.round(lerp(9, 26, plane.nearness)),
          ramp: "stone",
          shade: caveShade(ctx, plane.nearness),
        }));
      }
    }

    // Floors DO terrace — each one starts lower than the last, so the nearer
    // never hides the farther, and the recession reads.
    planes.forEach((plane) => {
      const depth = plane.nearness;
      const floorFrac = lerp(0.3, 0.12, depth);
      const floor = ridgeHeights(ctx, `cave-floor-${plane.name}`, {
        heightFrac: floorFrac,
        amp: 0.03,
        cycles: Math.max(2, Math.round(ctx.W / 120)),
        octaves: 3,
        peakPow: 0.9,
      });
      s.onPlane(`floor-${plane.name}`, plane, fillSilhouette(ctx, {
        name: `floor-${plane.name}`,
        heights: floor,
        ramp: "stone",
        baseShade: caveShade(ctx, depth),
        values: Math.max(2, plane.values) as 2 | 3,
        crestLight: depth >= 1,
        texture: plane.values >= 3 ? strataTexture(ctx, `cave-floor-${plane.name}`) : undefined,
      }));
      if (p.density > 0) {
        s.onPlane(`stalagmites-${plane.name}`, plane, spikesLayer(ctx, floor, {
          density: p.density * lerp(0.4, 0.7, depth),
          maxLen: Math.round(lerp(8, 18, depth)),
          ramp: "stone",
          shade: caveShade(ctx, depth),
          up: true,
        }));
      }
    });

    if (nearest && p.density > 0) {
      // The one emissive accent — the whole reason a cave reads as a cave and
      // not a dark rectangle.
      s.onPlane("crystals", nearest, crystalsLayer(ctx, 1 - lerp(0.3, 0.12, nearest.nearness), p.density));
    }
    return s.layers;
  },
};

const swamp: ThemeSpec = {
  id: "swamp",
  name: "Swamp",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial, { starsMaxY: 0.4 });
    const planes = planesOf(ctx, p);
    const waterFrac = 1 - lerp(p.horizon, 0.26, 1) * 0.55;

    planes.forEach((plane, i) => {
      const o = ridgeOpts(ctx, p, plane, i);
      const heights = canopyHeights(ctx, `swamp-${plane.name}`, {
        ...o,
        amp: o.amp * 0.55,
        clumpW: lerp(26, 16, plane.nearness),
      });
      s.plane(plane, planeFill(ctx, p, plane, heights, "foliage", {
        texture: plane.values >= 3 ? leafTexture(ctx, `swamp-${plane.name}`) : undefined,
      }));
      if (plane.nearness > 0 && p.density > 0) {
        s.onPlane(`gnarled-${plane.name}`, plane, trunksLayer(ctx, 1 - plane.heightFrac, p.density * 0.7));
      }
      const next = planes[i + 1];
      // Heavy mist: swamp fog is thicker, so it runs even at the near plane.
      if (next) fogBetween(s, ctx, p, plane, next);
    });

    // Dark still water with reeds standing in it.
    s.add("water", waterLayer(ctx, {
      horizonFrac: waterFrac,
      reflectX: null,
      chop: 0.15,
    }), { scrollX: 0.72, scrollY: 0.58, loop: true });
    if (p.density > 0) {
      s.add("reeds", reedsLayer(ctx, waterFrac, p.density), {
        scrollX: 0.72,
        scrollY: 0.58,
        loop: true,
      });
    }
    if (ctx.tod === "night" || ctx.tod === "sunset") {
      s.add("fireflies", precipLayer(ctx, "fireflies", ctx.tod === "night" ? 1 : 0.5, 0.4, waterFrac), {
        scrollX: 0.8,
        scrollY: 0.7,
        loop: true,
      });
    }
    return s.layers;
  },
};

const volcano: ThemeSpec = {
  id: "volcano",
  name: "Volcano",
  build(ctx, p, celestial) {
    const s = new Stack();
    skyStack(s, ctx, p, celestial);
    const planes = planesOf(ctx, p);
    // The plume belongs to the plane that carries the summit, and must be
    // drawn straight after it so the nearer planes occlude its base. Anchored
    // anywhere else it reads as a stick standing in the sky.
    const ventPlane = planes.length > 1 ? planes[planes.length - 2] : planes[0];
    planes.forEach((plane, i) => {
      const o = ridgeOpts(ctx, p, plane, i);
      const heights = ridgeHeights(ctx, `volcano-${plane.name}`, {
        ...o,
        amp: o.amp * 1.2,
        peakPow: o.peakPow * 1.15,
      });
      // Basalt: dark stone with lava cracks glowing through the near planes.
      s.plane(plane, planeFill(ctx, p, plane, heights, "stone", {
        baseShade: plane.nearness >= 1 ? 0 : 1,
        overlay:
          plane.nearness > 0
            ? fissureOverlay(ctx, `volcano-${plane.name}`, heights, p.density)
            : undefined,
        texture: plane.values >= 3 ? strataTexture(ctx, `volcano-${plane.name}`) : undefined,
      }));
      if (plane === ventPlane) {
        // Summit = the highest column of this plane's own silhouette.
        let vx = 0;
        for (let x = 1; x < ctx.W; x++) if (heights[x] < heights[vx]) vx = x;
        s.add("plume", plumeLayer(ctx, vx / ctx.W, heights[vx] / ctx.H), {
          scrollX: plane.scroll,
          scrollY: plane.scroll * 0.8,
          loop: false,
        });
      }
      const next = planes[i + 1];
      if (next) fogBetween(s, ctx, p, plane, next);
    });
    s.add("embers", precipLayer(ctx, "embers", 0.8, 0.15, 1), {
      scrollX: 0.85,
      scrollY: 0.85,
      loop: true,
      autoScrollX: -4,
    });
    return s.layers;
  },
};

const space: ThemeSpec = {
  id: "space",
  name: "Space",
  forceTod: "night",
  build(ctx, p, celestial) {
    const s = new Stack();
    s.add("void", skyLayer(ctx, null), SKY_SCROLL);
    s.add("nebula", nebulaLayer(ctx, p.cloudCover), {
      scrollX: 0.04,
      scrollY: 0.04,
      loop: true,
    });
    // Deep space: stars all the way down, and always on regardless of hour.
    s.add("stars", starsLayer(ctx, Math.max(0.35, p.stars), { force: true, maxYFrac: 1 }), STAR_SCROLL);
    if (celestial.kind !== "none") {
      s.add("celestial", celestialLayer(ctx, celestial), SKY_SCROLL);
    }
    s.add("planet", planetLayer(ctx, {
      px: 0.26,
      py: 0.36,
      sizePx: Math.round(ctx.H * 0.38),
      ring: ctx.rng.sub("planet").chance(0.55),
    }), { scrollX: 0.1, scrollY: 0.08, loop: false });

    // One alien foreground ridge grounds the frame.
    const planes = planesOf(ctx, p);
    const near = planes[planes.length - 1];
    if (near) {
      const heights = ridgeHeights(ctx, "space-ridge", {
        heightFrac: near.heightFrac * 0.7,
        amp: 0.07 * (0.5 + p.rugged),
        cycles: Math.max(2, Math.round(ctx.W / 150)),
        octaves: 4,
        peakPow: 1.4,
      });
      s.plane(near, fillSilhouette(ctx, {
        name: "plane-near",
        heights,
        ramp: "stone",
        baseShade: 0,
        values: 2,
        crestLight: true,
      }));
    }
    return s.layers;
  },
};

// ---- cave backdrop ---------------------------------------------------------

/**
 * Cave depth reads as VALUE, inverted from the sky themes: there is no light
 * behind the formations, so the nearer a plane is, the darker it gets, down to
 * a flat silhouette at the front.
 */
function caveShade(ctx: BgCtx, nearness: number): number {
  return Math.max(0, Math.min(ctx.top("stone"), Math.round(lerp(2, 0, nearness))));
}


/**
 * A cave has no sky, but it still needs a full-coverage backdrop or the
 * composite has holes. Two values of deep rock with a dithered boundary —
 * darkest overhead, lifting toward the floor where the crystals throw light.
 */
function caveVoid(ctx: BgCtx): PixelBuffer {
  const { W, H, ix, dither } = ctx;
  const buf = new PixelBuffer(W, H);
  // Value order in a cave is the INVERSE of a sky theme: the darkest value
  // belongs to the nearest formation, not to the backdrop. Two wrong versions
  // proved it — a backdrop at the light end of the ramp leaves the whole
  // theme a flat foggy field, and a near-black backdrop puts a black stripe
  // across the middle with the rock floating above and below it. The backdrop
  // is mid rock, lifting slightly toward the floor where the crystals sit.
  const deep = ix("stone", Math.min(1, ctx.top("stone")));
  const lift = ix("stone", Math.min(2, ctx.top("stone")));
  const edge = Math.round(H * 0.55);
  const band = Math.max(4, Math.round(H * 0.2));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = (y - edge) / band;
      const v = t <= 0 ? deep : t >= 1 ? lift : ditherPick(dither, x, y, t) === 1 ? lift : deep;
      buf.set(x, y, v);
    }
  }
  return buf;
}

// ---- registry --------------------------------------------------------------

export const THEMES: Record<ThemeId, ThemeSpec> = {
  meadow,
  forest,
  desert,
  snow,
  ocean,
  city,
  cave,
  swamp,
  volcano,
  space,
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
