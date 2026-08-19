# Backgrounds v3 — plan ("everything it needs")

> **Status 2026-08-18: shipped.** All ten themes, both eras and all four hours
> are on the live `parallax-bg` path and covered by tests. Deltas from the plan
> as written, all deliberate:
>
> - `eras.ts` landed as `spec.ts` (era grammar + the parsed `BgParams` every
>   theme receives), and `themes/` landed as a single `themes.ts` — each theme
>   is a ~40-line stack recipe over shared scaffolding, and they share enough
>   helpers that ten files would have been ten copies of the same imports.
> - `derive.ts` does **not** carry its own per-hour color math. It re-lights
>   through `tod.ts` and then does the part tod.ts does not (era ramp sizes,
>   background-only ramps). The duplicate implementation it originally held
>   predated tod.ts and reintroduced two fixed bugs — night material tint
>   rotating hue through red, and dawn bending into yellow-green.
> - Added a `haze` ramp (sky at 0.4× saturation) for fog, and `surfaceScatter`
>   for meadow flowers / desert rocks.
> - The craft rules learned while making this look right are written up in
>   `docs/background-craft.md` § "Scene assembly rules (v3)".
>
> Not done, still open: animated layers (deferred by plan), and the `32-bit`
> era, which was dropped with Brody on 2026-08-09.


Decisions locked with Brody 2026-08-09: era-grammar bit modes; all 10 themes with
real structural content; time-of-day as a first-class param; static layers +
scroll metadata (animation later, architecture stays frame-ready).

## Why v2 fails (verified by headless renders)

1. **Moon = orange bullseye.** Uses the sun's warm ramp, concentric-ring
   shading, face-like craters; sky ignores it (stars/darkness don't follow).
2. **Fog walls.** `fogLayer` fills to canvas bottom in the same near-white as
   the sky-hazed far ridge — the two merge into a giant flat band that buries
   the far silhouette.
3. **Camo blobs.** Ridge light/shadow split is thresholded blob noise —
   reads as camouflage, not lit terrain. No slope/light relationship.
4. **One fixed sky.** Verdant's dark-navy zenith makes daytime read as night;
   stars render in daylight.
5. **One biome.** Everything is fbm ridges recolored; no structures.

## Architecture

```
background/
  eras.ts        EraSpec: 8/16/32-bit style grammar (knobs, not resolution)
  derive.ts      DerivedPalette: theme+timeOfDay+era → ramps (from style hues)
  context.ts     BgCtx: size, rng, era, timeOfDay, derived palette, dither
  atmosphere.ts  sky, stars, celestial (sun/moon+phases), clouds, fog, nebula,
                 precipitation (snowfall/embers/fireflies as scatter fx)
  terrain.ts     heightfield engine: fbm ridge / dunes / canopy / skyline /
                 cave profiles; fill with slope-aware lighting, strata, edge
                 texture; despike; ocean water-band renderer
  features.ts    structures: buildings+windows, trees/conifers/trunks, cacti,
                 stalactites/stalagmites, reeds, crystals, rooftop props
  themes/        one file per theme; ThemeSpec builds the layer stack
  index.ts       the single `parallax-bg` generator: schema + plumbing
```

- `GenResult.palette?` added; Workbench/export use it when present.
- Sprites and existing style presets untouched; presets supply *hue identity*,
  derive.ts turns that into per-time/theme/era working ramps.

## Era grammar (8/16-bit; 32-bit dropped 2026-08-09 with Brody — muddiest
grammar, hardest to make look good; the EraSpec table stays extensible)

| Knob | 8-bit | 16-bit |
| --- | --- | --- |
| Shades per material ramp | 3 | 4–5 |
| Sky bands | 3 | 5 |
| Dither | none (hard bands) | bayer strips |
| Ridge planes | ≤2 | 3 |
| Fog bands | none | yes |
| Detail quantum | 2px blocks | 1px |

Ramps resample from preset colors via piecewise HSL interpolation, so Verdant
Dawn and Neon Dusk keep their identity in every era.

## Time of day (day / sunset / night / dawn)

Derived sky ramp per time (zenith/horizon hues from preset sky + celestial
ramps); stars gated to night (fade at dawn/dusk); celestial `auto` → sun by
day (high), low warm sun at sunset/dawn, moon at night. Moon: cool pale ramp
(derived), directional limb shading, phase param (full/gibbous/half/crescent)
cut by offset circle, sparse craters with rim shading, soft cool sky halo.
Materials get a time tint: night darkens + cools everything, sunset warms
lit faces.

## Ten themes (all with structural content, all loop-safe on X)

| Theme | Signature content |
| --- | --- |
| meadow | rolling hills, grass streak texture, flower scatter, far peaks |
| forest | treeline silhouette → fog → mid canopy → near trunks + branches |
| desert | dunes with crest light + s/c wisp texture, cacti/rocks, big sky |
| snow | ridged alps, snowline caps, dusted conifers, falling snow |
| ocean | ruler-straight horizon, stacked wave bands, celestial reflection column, distant isle |
| city | building-walk skylines ×3 depths, lit-window grids (density ↑ near, night ↑), rooftop props, haze |
| cave | no sky: dark gradient, stalactite/stalagmite planes, emissive crystals, underground pool |
| swamp | gnarled trees + hanging moss, reeds, heavy mist, dark water, fireflies at night |
| volcano | basalt ridges, lava fissure glow (emissive ramp), ember scatter, smoke plume, lit cloud undersides |
| space | dense starfield, fbm nebula in accent hues, banded planet + optional ring, alien foreground ridge |

Slope-aware ridge lighting everywhere: light/shadow follows the silhouette's
derivative against the style's light direction — kills the camo blobs.

## Params (single generator, schema-driven UI as before)

size · era · theme · timeOfDay · celestial(auto/none/sun/moon) · celestialSize/X/Y ·
moonPhase · stars(auto×slider) · cloudStyle/cover/scale · depth planes ·
horizon height · ruggedness · structure density · haze · fog

## Validation

- Vitest: determinism (same seed ⇒ identical bytes), X-loop seam check per
  layer, palette-index bounds, full theme×era×time smoke matrix.
- Headless PNG render matrix reviewed visually (scratch esbuild+node harness);
  weak themes iterated before commit.

## Later (explicitly deferred)

Animated layers (water shimmer, window flicker, star twinkle) as multi-frame
strips; interior/room backgrounds; weather intensity param; per-theme prop
density curves exposed as advanced params.
