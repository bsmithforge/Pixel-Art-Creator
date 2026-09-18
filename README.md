# Pixel Art Creator

A procedural (deliberately **non-AI**) pixel-art asset generator for platformer games.
Deterministic algorithms — seeded noise, layered composition, part assembly — turn small
recipes into finished, export-ready art with one coherent style across everything.

## Run it

```sh
npm install
npm run dev      # open the printed localhost URL
npm test         # core determinism/unit tests
npm run build    # typecheck + production build
```

## How it works

- **Recipes, not files.** Every asset is a pure function of `(generator, seed, params, style)`.
  Save the recipe (a few hundred bytes of JSON) and the art is reproducible forever — including
  re-rendered in a different style.
- **Indexed color end-to-end.** Generators write palette *indices* into a `PixelBuffer`;
  colors resolve only at render/export. Palette swaps are lossless.
- **One style pipeline.** Auto-shading from a light direction, selective/full outlines, and
  ordered dithering apply identically to every generator — that shared pass is the "house style."
- **Stable sub-seeds.** Each feature (clouds, stars, each ridge) derives its own RNG stream from
  the seed string, so tweaking one parameter never reshuffles unrelated features.

## Sections

| Tab | Status | What it makes |
| --- | --- | --- |
| Backgrounds | **live** | Parallax scenes (sky, stars, sun/moon, clouds, ridgelines) — each layer exports separately for scrolling |
| Terrain | phase 3 | Full 47-tile autotile blob tilesets, cave texturing, decoration sprites |
| Sprites | **live** | Heroic 32×48 mannequin: front/side/back, idle/walk/run/jump, frame strips, playback, bones and atlas export |
| Style | live | Palette/ramp presets + the shared style passes (outline, dither, light direction) |
| Library | live | Saved recipes: reload, re-render, import/export as JSON |
| Debug | live | Test pattern + golden gallery (fixed seeds) for spotting regressions |

Layout: `src/core` is pure TypeScript (no DOM) — generation logic and the style system.
`src/ui` is the React shell. `src/export` handles PNG/zip/recipe files.

Sprite pose tables and constraints are documented in [sprite craft](docs/sprite-craft.md).
Render the full 4× contact sheet with:

```sh
npx vite-node scripts/sprite-sheet.ts /tmp/pixel-art-creator/sprite-sheet.png
```
