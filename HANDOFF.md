# HANDOFF — Pixel Art Creator

For a fresh Claude session picking this project up. Read this, then
`~/.claude/plans/rustling-hopping-allen.md` (full plan + dated scope revision)
and `docs/background-craft.md` (research-distilled background spec).

## What this is

Brody (strong engineer, not an artist) is building a **standalone web tool**
that procedurally generates pixel art for their games. Hard constraints:

- **No AI generation anywhere.** Deterministic algorithms only.
- **Recipes, not files**: every asset is a pure function of
  `(generator, seed, params, style)`. Same recipe ⇒ byte-identical pixels,
  forever. Seeded sub-streams (`Rng.sub`, string-derived) keep features
  independent — changing one param never reshuffles unrelated features.
- **Indexed color end-to-end**: generators write palette indices into
  `PixelBuffer`; a `StyleProfile` (named ramps + role→ramp mapping + outline/
  dither/light settings) resolves color at render. One style pipeline
  (auto-shade, outline, dither) applies to everything → cohesive output.

## How Brody wants you to work (important)

- **Negotiate creative/scope decisions** with AskUserQuestion — do NOT pick
  art direction, perspectives, proportions, or feature scope unilaterally.
  This was explicit feedback after an earlier misstep.
- **Research craft questions** (spawn research agents when authorized) instead
  of improvising. "Production ready" is the quality bar.
- Engineering decisions are yours; verify visually in the running app, keep
  tests green, commit at milestones.

## Scope (decided by Brody — do not re-litigate, do fill gaps by asking)

- **Perspectives**: side-scroller/platformer, top-down (Zelda-like). Static
  scenes/key art **deferred** — tag on later as a separate generator.
- **Character facings**: front, side (faces right, engine flips), back,
  top-down overhead. All four exist. Loadouts are facing-stable (same seed =
  same outfit in every view) — preserve this invariant.
- **Character skeletons**: chibi + heroic proportions, each in **8-bit,
  16-bit, and 32-bit fidelity tiers** (six families total). Only chibi 16-bit
  (`humanoid-24`, 24×32) + a blob enemy exist today.
- **Maps**: world/overworld map ART generator + tile-based level maps
  (autotiled tilesets + importable tilemap data). Neither started.
- **Slots**: every part slot is configurable — Random / None / locked part —
  via dynamic schema (`slot:<id>` params). Weapons optional, never floating.

## Parallel work — coordination

**Another Claude session owns the background generator**, including
implementing the same 8/16/32-bit tier concept for backgrounds. Do NOT touch:
- `src/core/gen/background/**`
- `docs/background-craft.md`

Shared files to treat carefully (coordinate via Brody / small commits):
`src/core/noise.ts`, `src/core/style/*`, `src/core/gen/types.ts`,
`src/export/zip.ts`, `src/ui/*`. Commit early and small so trees merge clean.

## State as of 2026-08-09 (all committed, 72 tests green)

| Area | State |
| --- | --- |
| Foundation | Vite/React/TS; core (Rng, PixelBuffer, Palette/ramps, noise); style presets (Verdant Dawn, Neon Dusk) + passes; schema-driven workbench UI; recipes in localStorage + JSON import/export; PNG/zip export; golden gallery (Debug tab, per-facing rows for sprites) |
| Backgrounds v2 | Periodic (seamlessly looping) PCG/gradient-noise layers per research spec; layers.zip includes `layers.json` (scroll factors, loop, z). **Now owned by the other agent.** |
| Sprites v2 | Four facings; per-slot config; covers-metadata (helmet suppresses hair; user-locked slot beats coverer); pose frames per facing (idle/walk/jump/hop); spritesheet strip + atlas JSON export; chibi-16bit library (~25 parts × 4 views) |
| Terrain / Maps | Not started (Terrain tab is a placeholder) |

Recent commits: foundation → sprites v1 → backgrounds v2 → sprites v2
(multi-facing). `git log --oneline` for the trail.

## Next milestones (in priority order)

1. **Character tiers**: add the five missing skeleton families. Suggested
   starting cells — chibi-8 16×16, chibi-32 32×48, heroic-8 16×24,
   heroic-16 32×48? heroic-32 48×64? — **cell sizes and what "8-bit" means
   stylistically (shade budget? chunkier outlines? dedicated style preset
   with 3-shade ramps and no dither?) are open questions: ASK BRODY before
   authoring.** Each skeleton needs its own part library × 4 facings; reuse
   the `PartDef.views` architecture unchanged. Consider enemy skeletons per
   tier (blob exists at 16px only).
2. **Terrain**: autotile blob-47 tileset generator + material texturing +
   sample-map preview + Tiled-compatible export (original plan phase 3).
3. **World map art generator** (new): continents/coastlines/biome regions/
   paths/markers as an illustrated map asset. Research first (they'll expect
   it): coastline generation, label-free map readability conventions.
4. **Part & style editors** (plan phase 5), **batch packs** (phase 6),
   **animation preview scrubber** (phase 7).
5. **Key art / static scenes** — only when Brody green-lights it.

## Working practices / gotchas

- Path has a space (`~/Projects/Pixel Art Creator`) — quote it. macOS: no
  `timeout` command; `chromium-cli` not installed.
- Verify visually: dev server (`npm run dev`, port 5173, may already be
  running) + headless Chrome:
  `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  --headless=new --disable-gpu --screenshot=out.png --window-size=1440,1000
  --virtual-time-budget=9000 --hide-scrollbars "http://localhost:5173/#debug"`
  — hash deep-links work for every tab (#backgrounds #sprites #debug …).
  READ the screenshot; the Debug tab's golden gallery is the regression view.
- `npm test` (vitest, node env) + `npx tsc` before every commit. Tests
  enforce: determinism, sub-seed isolation, part×facing×frame cell bounds,
  facing-stable loadouts, covers/lock rules, periodic-noise looping.
- Don't screenshot into the repo root (it dirties commits) — use the session
  scratchpad dir.
- Commits: user has asked for milestone commits; trailer
  `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- Memory dir has project + feedback notes; keep it updated
  (`~/.claude/projects/-Users-brody-Projects-Pixel-Art-Creator/memory/`).

## Architecture crib sheet

```
src/core/rng.ts          Rng (sfc32, string seeds, .sub(label) sub-streams), hash32
src/core/pixelbuffer.ts  indexed grid; blit/flipX/composite; toRGBA
src/core/palette.ts      Ramp (dark→light), Palette (index/slot/shift), buildRamp
src/core/noise.ts        pcg/streamSeed/hash01; makePeriodicFbm1/2 (tileable,
                         ridged/ampMod/warp/peakPow); makeValueNoise2/makeFbm2
src/core/style/          StyleProfile (ramps + roles + outline/dither/lightDir),
                         presets; passes: autoShade / outline / ditherPick
src/core/gen/types.ts    Generator (schema may be fn(params)), resolveSchema,
                         defaultParams, GenResult{composed, layers[+meta]}
src/core/gen/sprite/     skeleton.ts (Facing, views: anchors+poses per facing)
                         parts.ts (PartDef.views: stamp grids per facing)
                         library.ts (all parts), index.ts (pickLoadout, assembler)
src/core/gen/background/ ← other agent's territory
src/export/              png, zip(+layers.json), spritesheet(+atlas), recipe
src/ui/                  App (tabs+persist), Workbench, ParamPanel, StyleTab,
                         LibraryTab, DebugTab (golden gallery), PreviewCanvas
```

Key invariants: index 0 = transparent; ramps ordered dark→light; parts
reference ROLES not colors; slot params are `slot:<id>`; recipes are versioned
(`v: 1`) — never break old recipes silently.
