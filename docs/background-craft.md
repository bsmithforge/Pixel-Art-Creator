# Background craft spec (research-distilled)

Distilled from Slynyrd Pixelblog 1/2/23/62, saint11 articles 2/4/5, Celeste/Dead
Cells/Hollow Knight dev material, Moonjump parallax mechanics, engine docs
(Godot/Unity/Phaser/GameMaker/LDtk), and prior-art generator survey. This is the
implementation contract for `src/core/gen/background`.

## Layer band spec

| Band | Content | Vertical placement | Values | Detail | Scroll x | Loop |
| --- | --- | --- | --- | --- | --- | --- |
| sky | 3–5 flat gradient bands, 2-row dither strips at boundaries only | 100% | 3–5 | none | 0.0 | static |
| stars | 1px dominant, few plus/2×2 brights, clustered not uniform | top 50–70% | 1–2 | orphan pixels allowed here ONLY | 0.0–0.05 | X |
| celestial | disc ⌀ 8–12% of screen height, upper third, off-center | — | 2–3 | minimal | 0.0 | none |
| clouds-far | flattened horizontal streaks hugging the horizon | 10–20% band | 1–2 | streaks only | 0.05–0.1 | X + autoscroll |
| ridge-far | pure silhouette, jaggie-free | top at 35–55% down | **1 (max 2)** | zero texture | 0.15–0.25 | X |
| ridge-mid | 2-value light/shadow split, large clusters only (≥3×3) | top at 50–70%; overlap far by ≥15% | 2–3 | clusters ≥3×3 | 0.3–0.5 | X |
| fog bands | flat band, dithered top edge, between ridges | 5–15% tall each | 1–2 | none | interleaved | X + autoscroll |
| ridge-near | 3-value forms, implied texture (detail at edges, flat interiors) | top at 65–85% down | 3–4 | edge-concentrated | 0.6–0.8 | X |

## Rules (imperative)

1. **Contrast dies with distance.** Far layers: fewer values, desaturated,
   *lightened toward the sky color* — not toward white. In indexed color: far
   ridges borrow the **sky ramp's** shades (that IS the hue-shift toward sky).
2. **Ramp hue-shift ≤ ~20°/step**; saturation peaks mid-ramp, never 0 or 100.
3. **No jaggies on silhouettes**: step lengths along a ridge outline must change
   monotonically; kill 1-column spikes/notches (median-of-3 pass minimum).
4. **No orphan pixels** off the star layer; texture = 2–3 cluster shapes per
   material, repeated with variation, each ≥3×3 px at mid distance.
5. **Atmosphere between layers**: a fog band in front of each ridge, not one
   haze pass behind everything.
6. **One light direction; no pillow shading; no outlines on background art.**
7. **Dither surgically**: 2-row strips at gradient boundaries and fog edges;
   never on small shapes, never on the far silhouette.
8. **Compose**: one focal element off-center (peak/moon), varied peak spacing
   and heights; looping layers carry rhythm only, focal content on non-looping
   layers.
9. **Overlap ridge bands 15–20% vertically**; overdraw bottoms so vertical
   parallax never opens a sky sliver.
10. **Whole-pixel everything**, one pixel grid, same resolution per layer.

## Looping & export

- Loop X per layer independently; never loop Y (overdraw instead).
- Periodic noise (sample 2D noise on a circle: `x → (cos θ, sin θ) · r`) makes
  ridgelines/cloud fields inherently tileable.
- Layer tile widths: far 1× screen, mid ≥1.5×, near ~2× — staggered widths so
  repeats never align.
- Export: full-frame transparent PNG per layer, sortable names (`0_sky`…),
  plus `layers.json` sidecar: `{ name, scrollFactor: {x,y}, loop, autoScrollX,
  z }`. Scroll factors from the band table. Same-size layers, engine-ready
  (Godot `motion_scale`/`motion_mirroring`, Unity script factor, Phaser
  TileSprite, GameMaker Horizontal Tile).

## Content vocabulary (biome presets to build toward)

- **Mountains**: clouds interleaved between ridges; snow caps as top-edge light.
- **Forest**: far treeline silhouette → fog → mid canopy → fog → near trunks.
- **Cave**: dark-at-top gradient, stalactites top + stalagmites bottom, one
  emissive accent hue.
- **City night**: skyline silhouettes; window-light density grows with
  nearness; haze over far skyline.
- **Ocean**: ruler-straight 1px horizon (the only straight line allowed),
  stacked water value-bands, broken dither reflection column.

---

# Object construction rules (v3 — research-backed, 2026-08-09)

Added after the v2 moon shipped as an orange bullseye and the v3 first attempt
shipped as a banana. Sources: Slynyrd Pixelblog 15 (Plant Life) & 62
(Landscape Backgrounds), Lospec Procedural Pixel Art Generator, Clip Studio
greenery guide, Bresenham/midpoint circle rasterization, crescent-construction
references.

## The core principle

**Noise generates terrain; construction generates objects.**

A silhouette that can be anything (a ridgeline, a cloud bank, a coastline) is
well served by thresholded fBm. An object the viewer already has a mental
image of — a moon, a tree, a building, a cactus — is NOT. For those, encode the
way an artist *constructs* the thing: primitives combined by rules, with
variation in the parameters, never in the pixels. If you cannot name the
construction ("a disc minus an offset disc"), you cannot generate the object,
only a shape that happens to sit where the object goes.

## Rules

1. **Draw the icon, not the physics.** A pixel-art celestial body is a flat
   disc with a hard edge and one or two darker marks. Limb darkening, soft
   terminators and specular gradients each add a value to a shape a few pixels
   across and read as mud. Two values is the budget for a small object.
2. **Construct by boolean geometry.** Crescent = disc − smaller disc offset
   toward the dark side (inner edge is a *circular arc*; that arc is what makes
   the horns). Half = disc cut by a straight terminator. Gibbous = disc cut by
   the terminator ellipse `along > k·√(1−perp²)`. Each phase is its own
   construction because each is its own shape.
3. **Rasterize on the object's own grid.** Sample a D-wide box at block
   centres, not a `−R..R` loop (which silently forces odd diameters and puts a
   single pixel at the poles). Circles want midpoint/Bresenham behaviour.
4. **Respect the detail quantum.** A shape's minimum feature size is set by the
   era, not the maths: at the 8-bit 2px quantum a radius-1 disc degenerates
   into a ✕ of axis blocks, and at 16-bit a radius-1 disc is a 5-pixel plus.
   Below the minimum, don't shrink the feature — omit it.
5. **Decoration never breaks the silhouette.** Craters, maria, windows and
   leaf gaps must fit wholly inside the form with margin. A mark clipped by
   the outline reads as damage to the object.
6. **Scale features to the object, and omit rather than shrink.** Craters below
   ~16px of moon, maria below ~28px, rooftop props below the 8-bit quantum:
   all simply absent. Cramming them in is what made small moons look chewed.
7. **Cluster vocabulary, repeated with variation** (Slynyrd): build foliage and
   texture from a few authored cluster shapes repeated across the sprite, not
   from per-pixel randomness. "Too much variation creates displeasing noise."
   Not every leaf needs representing — the eye fills gaps.
8. **Space decorations apart.** Marks placed by rejection sampling need a
   generous minimum separation, or they merge into one amoeba blob (the v3
   moon's "creature" cluster) and the object reads as something else.
9. **One authored silhouette beats ten noise octaves.** Where a real artist
   would draw a specific shape (building, cactus arm, conifer), place a
   parameterized primitive; keep noise for where the shape is genuinely
   arbitrary.

## Verification is part of the work

Every object generator gets a headless render harness (scratchpad esbuild +
node, PNG at 4–6× zoom, sizes × eras × variants in one sheet) and is **looked
at** before it is wired into a scene. Isolation matters: the v2 moon bug was
invisible in a busy 320×180 composite and obvious at 6× on a plain sky.

---

# Scene assembly rules (v3 — verified by headless render, 2026-08-18)

The rules above cover *what to draw*. These cover *how the layers relate*, and
every one of them exists because the first v3 pass got it wrong in a way that
only showed up in a rendered composite. Each is stated with the threshold that
makes it testable.

## The core principle

**Atmosphere is relative, never absolute.** Haze, fog and glow are defined by
what sits *behind* them, so every one of them must be computed from the sky at
that height — `skyBandAt(ctx, y)` — not from a fixed shade. Fixed shades are
what produced all three v2/v3 atmospheric failures at once: a far ridge that
vanished, a fog wall, and a bullseye sun.

## Rules

1. **Distance haze darkens toward the sky, it does not lighten to a constant.**
   A hazed far plane fills from the **sky ramp** one step *darker* than the sky
   at its own mean crest: `skyBandAt(meanTop) − 1`. A fixed shade (v3 pass 1
   used `len(sky) − 3`) lands *lighter* than the sky wherever the horizon is
   bright, and the silhouette disappears into it completely.
2. **Fog is a bounded band, never a fill to the canvas bottom.** Solid core
   ≈ 7.5% of canvas height, dithered top edge (4px), then a dithered tail
   ≈ 1.4× the core that thins to nothing. Filling to the bottom "so parallax
   never opens a sliver" is exactly what puts a flat slab over the midground
   wherever the next plane's ridge dips.
3. **Fog draws from a desaturated `haze` ramp, not from `sky`.** Mist is
   scattered light: it keeps the sky's hue and value at **0.4× saturation**.
   Drawn straight from the sky ramp, a sunset fog band is a fully saturated
   scarlet stripe in every theme — a laser line, not air.
4. **A glow is measured in BANDS LIFTED, not in amplitude.** The celestial
   halo lifts the sky ≈1.6 bands by day, ≈1.3 for a low sun. At amplitude 1.0
   the falloff crosses the whole ramp and quantizes into four concentric rings
   — the v2 bullseye, rebuilt exactly.
5. **A low sun's glow is elliptical.** Horizontal stretch ≈2.2× (`aspect`
   0.45). Light at sunset spreads *along* the horizon; a circular falloff at
   that radius can only read as a target.
6. **A 3-band sky has no halo at all.** Below 4 sky bands the glow is disabled:
   quantized hard, the falloff welds into one blob on the horizon band and
   reads as a lightbulb. The 8-bit grammar simply did not have halos.
7. **Slope lighting follows the FORM, not the derivative.** Box-smooth the
   per-column slope over a window of `formDepth / 3` columns (capped at 24)
   before lighting from it. Un-smoothed, a rough silhouette flips sign column
   to column and the fill comes out as vertical stripes as long as the shading
   band is deep.
8. **A face's light reach scales with its steepness and ramps from ZERO at the
   threshold.** `reach = formDepth · clamp((|slope| − 0.3) / 0.5, 0, 1)`, with
   a dither fade over its last 40%. Any constant reach — even one that only
   applies past a threshold — draws a hard-edged dark **rectangle** hanging
   off the crest, with vertical sides the terrain never had.
9. **Depth is value separation.** Mid plane one step lighter than near
   (`baseShade` 2 vs 1). Giving both planes the same shade merges them into
   one mass wherever the fog between them is thin.
10. **Underground inverts the value order.** In a cave the darkest value is the
    NEAREST formation and the backdrop is mid rock (`stone` 1→2). Both
    intuitive alternatives fail: a light backdrop leaves a flat foggy field, a
    near-black backdrop puts a black stripe across the middle with rock
    floating above and below it.
11. **Ceilings light with the opposite slope sign.** A `fromTop` fill's surface
    faces down, so `facing = +slope · lightX`. Forcing it flat leaves a cave
    roof as a solid slab with no form.
12. **One ceiling, not one per plane.** Every ceiling fills from `y = 0`, so a
    stack of them renders as only the nearest. Depth in a roof comes from the
    stalactites hanging out of it at different sizes and values. Floors *do*
    terrace, because each one starts lower than the last.
13. **Texture hooks need headroom in the ramp.** A texture that steps a shade
    *down* for clusters does nothing on a fill already at `baseShade` 0 — the
    clamp eats it. Canopy and foliage fills sit at shade 1 minimum.

## Theme table (all ten, all loop-safe on X)

| Theme | Signature content | Notes |
| --- | --- | --- |
| meadow | rolling hills, grass streaks, flower scatter, far peaks | far plane switches to `stone`, peaks vs. rolling by `peakPow` |
| forest | treeline → fog → canopy → fog → overhead canopy + trunks + floor | trunks need branches, root flare and ≥4px width or they read as poles |
| desert | asymmetric dunes, crest light, cacti, rocks, big sky | horizon capped at 0.42; `formDepth` 0.22H |
| snow | alpine ridges, snowline caps, conifer bands, snowfall | |
| ocean | ruler-straight horizon, wave bands, reflection column, isle | the isle is a constructed cos-falloff headland, not a clipped ridge |
| city | 3 skyline depths, window grids, rooftop props, haze | window `litChance` by hour: day 0.05 → night 0.6 |
| cave | no sky; rock backdrop, stalactites/stalagmites, crystals | hour pinned; see rules 10–12 |
| swamp | canopy, gnarled trunks, reeds, dark water, fireflies | fireflies at sunset/night only |
| volcano | basalt ridges, constructed lava cracks, plume, embers | plume anchors to the summit column of its own plane |
| space | starfield (forced), nebula, banded planet + ring, alien ridge | hour pinned to night |

## Era grammar

| Knob | 8-bit | 16-bit |
| --- | --- | --- |
| Shades per material ramp | 3 | 4 |
| Sky bands | 3 | 5 |
| Dither | none (hard bands) | bayer strips, 0.4 band width |
| Depth planes (cap) | 2 | 3 |
| Fog bands | none | yes |
| Detail quantum | 2px blocks | 1px |
| Celestial halo | none (rule 6) | yes |

## Verification

Mapped to assertions in `src/core/gen/generators.test.ts`:

- Same recipe ⇒ byte-identical output; different seeds ⇒ different output.
- Sub-seed isolation: star density must not move terrain (asked **at night**,
  since stars are hour-gated and a day-time star layer is empty at every
  density — the assertion silently passed on two empty buffers before).
- Every index written by every layer resolves inside the returned palette.
- Every layer marked `loop` tiles on X: the column-0/column-(W−1) difference
  must stay within 4× the mean adjacent-column difference for that layer —
  a seam is only a seam relative to how much the layer changes anyway.
- The composed image has no holes, **for every theme** (a theme that forgets
  its backdrop shows up here and nowhere else).
- `planes` controls plane count; the 8-bit era caps it at 2 and drops fog.
- Skyless themes ignore `timeOfDay` (cave/space render identically day vs night).
- Smoke matrix: 2 presets × 10 themes × 2 eras × 4 hours all render.

Visual: `npm run dev`, then the headless harness renders theme × hour × era
contact sheets (and per-layer cumulative dumps, which is how the fog wall and
the invisible far ridge were finally located — each was invisible in the
composite and obvious the moment the layers were stacked one at a time).
