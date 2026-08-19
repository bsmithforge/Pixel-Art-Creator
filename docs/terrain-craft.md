# Terrain & tileset craft spec (research-distilled)

Distilled from Slynyrd Pixelblog 20 (Top Down Tiles), 43 (Top Down Tiles 2) and
28 (Side View Tiles); Red Blob Games' autotiling guide; cr31's Wang/blob tile
work; NESdev/SNESdev hardware documentation. Sibling of
`docs/background-craft.md` — the cluster/light/dither rules there apply here
too. This is the implementation contract for `src/core/gen/terrain`.

## 1. The autotile contract (correctness, not taste)

- **Neighbour mask, 8 bits, clockwise from north**:
  `N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128`.
- **Diagonal gating**: a diagonal bit only counts when *both* of its adjacent
  cardinals are set (NE matters only if N and E are both set). Canonicalising
  all 256 raw masks under this rule yields **exactly 47** distinct tiles — the
  classic "blob" set. Verified by enumeration in the test suite, not asserted.
- **Wang-16 subset**: take the 4 cardinal bits, then *fill in* every implied
  diagonal (N&E ⇒ NE). Those 16 canonical masks are a strict subset of the 47,
  so the subset export is a re-layout, never a re-render.
- **Seamlessness is a correctness requirement.** Any tile may sit beside any
  other compatible tile, so a fully-interior tile must tile with *itself*:
  the base material texture is **toroidally periodic at the tile size**.
  Variation comes from variant tiles, never from a non-periodic field.
- **Decoration is confined.** Edge/corner treatment is applied only to sides
  the mask leaves unconnected, and only within a bounded band. The core of
  every tile is therefore identical across all 47 masks — that is what makes
  arbitrary neighbours join pixel-perfectly, and it is tested.

## 2. Fidelity tiers (matching sprites & backgrounds)

Driven by real hardware constraints, resampled through `resampleRamp` so one
preset ramp serves both eras.

| | 8-bit (NES-like) | 16-bit (SNES-like) |
| --- | --- | --- |
| Shades per material | **3** | **4–5** |
| Min cluster size | 2×2, aligned to even pixels | 2×2, free placement |
| Dither | **none** | 2-row strips at material transitions only |
| Edge rim | 1px, hard | 1px + 1px bevel |
| Accent scatter | ≤2 per tile, 2×2 min | ≤4 per tile, 1×2 allowed inside clusters |
| Basis | 3 colours + backdrop per palette; 16×16 attribute blocks force chunky, low-detail forms | 4bpp = 15 colours per tile; smooth transitions and per-tile colour freedom |

The 8-bit tier is not "the 16-bit tier with fewer colours" — clusters snap to
an even-pixel lattice so texture reads at the NES attribute-block scale.

## 3. Texture rules (both perspectives)

1. **No orphan pixels.** After quantisation, run a morphological open→close so
   every run of a shade is at least the tier's min cluster. Single stray
   pixels are the #1 tell of procedural texture.
2. **Negative space is the point.** Target roughly 55–65% flat base shade,
   the rest split between one darker and one lighter band. Busy next to busy
   reads as noise; flat next to textured reads as material.
3. **2–3 cluster shapes per material**, repeated with variation — not
   per-pixel randomness.
4. **One light direction**, taken from the active `StyleProfile`. Top-down
   defaults to overhead-symmetric so tiles may be mirrored safely; side-view
   lights from above.
5. **No pillow shading.** Shade the form, not the tile border.
6. **Whole pixels only**; every tile sits on the same grid.

## 4. Per-perspective craft

### Top-down (Zelda-like)

- Material fills the cell; unconnected sides get a **1px edging line** in the
  material ramp's darkest shade — an edge, not an outline, and never drawn on
  connected sides.
- **Outer corners** (both adjacent cardinals unset) cut the corner pixel so
  blobs read as rounded, not square.
- **Inner corners** (both cardinals set, diagonal unset) get a single notch
  pixel of edging — the detail that makes 47 tiles worth having over 16.
- **Drop shadow** on the south/east exposed sides, one pixel, conservative:
  it must not compete with sprites standing on the tile.
- Grass carries occasional flower/tuft accents; dirt carries a drier, busier
  texture so the two contrast rather than blend.

### Side view (platformer)

- **Top surface gets the grass lip**: a band of foliage over the earth body
  with a *ragged* lower boundary and a 1px light cap on the top row. The lip
  appears only when N is unset — where the surface run ends, the lip ends.
- **Body texture is quieter than the lip** — edge-concentrated detail, flat
  interior (the background spec's near-ridge rule).
- **Cabinet-projection bevel**: exposed left/right faces get a 1–2px lighter
  bevel on the lit side and the darkest shade on the unlit side, which is what
  gives platformer ground its 3/4 read.
- Exposed bottom edge takes the darkest shade — ground reads as solid mass.

## 5. Export contract

- **Tileset PNG**: 47 tiles laid out **8 columns × 6 rows** in ascending
  canonical-mask order; cell 47 (last) is intentionally blank.
- **`tileset.json` sidecar** — the authoritative mapping, so no engine has to
  guess our layout:
  `{ v, tileSize, columns, rows, bits, tiles: [{ index, mask, col, row, x, y }],
  maskToIndex: { <canonical mask>: index }, wang16: [...] }`.
- **Wang-16 PNG** laid out 4×4 for engines that want the small set.
- Consumable by Tiled (Wang/terrain sets), Godot 4 (`Match Corners and Sides`
  peering bits), Unity Rule Tiles, Phaser.

## 6. Verification

- All 256 raw masks canonicalise into the 47-tile set; every one resolves to a
  rendered tile.
- Base texture field is exactly toroidally periodic at the tile size.
- Every tile's undecorated core is pixel-identical to the fully-interior tile.
- Same seed ⇒ byte-identical tileset; changing one material's params must not
  reshuffle another's (`Rng.sub` streams).
- **Sample-map preview** paints a demo level from the generated set so edge
  joins are eyeballed, not just asserted.
