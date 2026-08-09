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
