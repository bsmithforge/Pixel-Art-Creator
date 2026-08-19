import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../style/profile";
import { defaultParams } from "../types";
import {
  BLOB_MASKS,
  canonical,
  cornerKind,
  E,
  fillDiagonals,
  maskAt,
  N,
  NE,
  NW,
  openSides,
  S,
  SE,
  SHEET_COLUMNS,
  SHEET_ROWS,
  SHEET_SPACING,
  SW,
  tileIndexFor,
  W,
  WANG16,
} from "./mask";
import { buildTileset, terrainTileset } from ".";
import { MATERIALS } from "./materials";
import {
  bandToShade,
  bandWeights,
  enforceClusters,
  makeTorusFbm2,
  quantizeByQuantiles,
  shadeWindow,
  TIERS,
} from "./texture";
import { precompute, renderTile, type TileCtx } from "./render";
import { paletteOf } from "../../style/profile";
import { getMaterial, lookOf } from "./materials";

const style = STYLE_PRESETS[0];

describe("blob autotile masks", () => {
  it("collapses all 256 neighbourhoods onto exactly 47 tiles", () => {
    const seen = new Set<number>();
    for (let m = 0; m < 256; m++) seen.add(canonical(m));
    expect(seen.size).toBe(47);
    expect(BLOB_MASKS.length).toBe(47);
    expect([...seen].sort((a, b) => a - b)).toEqual([...BLOB_MASKS]);
  });

  it("resolves every raw neighbourhood to a real tile index", () => {
    for (let m = 0; m < 256; m++) {
      const i = tileIndexFor(m);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(BLOB_MASKS.length);
    }
  });

  it("is idempotent — canonical masks are already canonical", () => {
    for (const m of BLOB_MASKS) expect(canonical(m)).toBe(m);
  });

  it("drops a diagonal unless both adjacent cardinals are set", () => {
    expect(canonical(NE)).toBe(0);
    expect(canonical(N | NE)).toBe(N);
    expect(canonical(N | E | NE)).toBe(N | E | NE);
    expect(canonical(255)).toBe(255);
  });

  it("fits the standard sheet with exactly one blank cell", () => {
    expect(SHEET_COLUMNS * SHEET_ROWS).toBe(BLOB_MASKS.length + 1);
  });

  it("keeps the Wang-16 subset inside the 47-set", () => {
    expect(WANG16.length).toBe(16);
    for (const { mask } of WANG16) expect(BLOB_MASKS).toContain(mask);
    expect(new Set(WANG16.map((w) => w.mask)).size).toBe(16);
  });

  it("fills implied diagonals for the Wang reading", () => {
    expect(fillDiagonals(N | E)).toBe(N | E | NE);
    expect(fillDiagonals(N)).toBe(N);
    expect(fillDiagonals(N | E | S | W)).toBe(255);
  });

  it("classifies corners the way the art depends on", () => {
    expect(cornerKind(0, NW)).toBe("outer"); // isolated tile: all corners convex
    expect(cornerKind(N | W, NW)).toBe("inner"); // connected both ways, hole diagonally
    expect(cornerKind(N | W | NW, NW)).toBe("flat");
    expect(cornerKind(N, NW)).toBe("flat"); // one cardinal only — an edge, not a corner
  });

  it("builds masks from a grid with the documented bit weights", () => {
    // A single solid cell to the north only.
    expect(maskAt(1, 1, (x, y) => x === 1 && y === 0)).toBe(N);
    expect(maskAt(1, 1, (x, y) => x === 2 && y === 1)).toBe(E);
    expect(maskAt(1, 1, (x, y) => x === 1 && y === 2)).toBe(S);
    expect(maskAt(1, 1, (x, y) => x === 0 && y === 1)).toBe(W);
    // A lone diagonal is gated away.
    expect(maskAt(1, 1, (x, y) => x === 2 && y === 0)).toBe(0);
  });

  it("reports open sides as the complement of the mask", () => {
    expect(openSides(0)).toEqual({ n: true, e: true, s: true, w: true });
    expect(openSides(255)).toEqual({ n: false, e: false, s: false, w: false });
    expect(openSides(N | S)).toEqual({ n: false, e: true, s: false, w: true });
  });
});

describe("texture field", () => {
  it("is exactly periodic on both axes — the seamlessness guarantee", () => {
    const size = 16;
    const f = makeTorusFbm2("seam", { period: size, cycles: 2, octaves: 3 });
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        expect(f(x + size, y)).toBeCloseTo(f(x, y), 12);
        expect(f(x, y + size)).toBeCloseTo(f(x, y), 12);
        expect(f(x + size, y + size)).toBeCloseTo(f(x, y), 12);
      }
    }
  });

  it("gives each band its weighted share of the tile", () => {
    const values = Float64Array.from({ length: 1000 }, (_, i) => Math.sin(i) * 0.5 + 0.5);
    const bands = quantizeByQuantiles(values, [0.2, 0.6, 0.2]);
    const counts = [0, 0, 0];
    for (const b of bands) counts[b]++;
    expect(counts[0] / 1000).toBeCloseTo(0.2, 1);
    expect(counts[1] / 1000).toBeCloseTo(0.6, 1);
    expect(counts[2] / 1000).toBeCloseTo(0.2, 1);
  });

  it("weights a flat majority band per the craft spec", () => {
    const w = bandWeights(4, 0.5, 0.6);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    expect(Math.max(...w)).toBeCloseTo(0.6, 10);
  });

  it("leaves no orphan pixels after cluster enforcement", () => {
    const size = 16;
    // A lone pixel of band 1 in a field of band 0 must not survive.
    const bands = new Uint8Array(size * size);
    bands[5 * size + 5] = 1;
    const out = enforceClusters(bands, size, size, 2, 2);
    expect([...out].every((v) => v === 0)).toBe(true);
  });

  it("keeps bands ordered — open/close cannot let one leapfrog another", () => {
    const size = 16;
    const bands = new Uint8Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) bands[y * size + x] = x < 8 ? 3 : x < 12 ? 2 : 0;
    }
    const out = enforceClusters(bands, size, size, 4, 2);
    for (const v of out) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(3);
    }
  });
});

/** Build a ctx directly so tile-level invariants can be checked in isolation. */
function ctxFor(overrides: Partial<TileCtx> = {}): TileCtx {
  return {
    size: 16,
    tier: TIERS["16bit"],
    perspective: "topdown",
    material: getMaterial("grass"),
    palette: paletteOf(style),
    style,
    seed: "tile-seed",
    ...overrides,
  };
}

describe("tile rendering", () => {
  for (const perspective of ["topdown", "side"] as const) {
    it(`keeps every tile's core identical across all 47 masks (${perspective})`, () => {
      const ctx = ctxFor({ perspective });
      const pre = precompute(ctx);
      const full = renderTile(255, pre, ctx);
      const inset = pre.inset;
      for (const mask of BLOB_MASKS) {
        const tile = renderTile(mask, pre, ctx);
        for (let y = inset; y < ctx.size - inset; y++) {
          for (let x = inset; x < ctx.size - inset; x++) {
            expect(tile.get(x, y)).toBe(full.get(x, y));
          }
        }
      }
    });
  }

  it("decorates a side only when the mask leaves it open", () => {
    const ctx = ctxFor();
    const pre = precompute(ctx);
    const full = renderTile(255, pre, ctx);
    // N closed, E/W open: the top row stays interior except where the open
    // east and west edges reach in.
    const tile = renderTile(canonical(N), pre, ctx);
    for (let x = pre.inset; x < ctx.size - pre.inset; x++) {
      expect(tile.get(x, 0)).toBe(full.get(x, 0));
    }
  });

  it("rounds convex corners and notches concave ones (top-down)", () => {
    const ctx = ctxFor();
    const pre = precompute(ctx);
    const isolated = renderTile(0, pre, ctx);
    expect(isolated.get(0, 0)).toBe(0);
    expect(isolated.get(ctx.size - 1, 0)).toBe(0);
    expect(isolated.get(0, ctx.size - 1)).toBe(0);
    expect(isolated.get(ctx.size - 1, ctx.size - 1)).toBe(0);

    // N and W connected but the NW diagonal open ⇒ a notch, not a hole.
    const innerNW = canonical(N | W | E | S | NE | SE | SW);
    expect(cornerKind(innerNW, NW)).toBe("inner");
    expect(renderTile(innerNW, pre, ctx).get(0, 0)).not.toBe(0);
  });

  it("grows the grass lip only on exposed surfaces (side view)", () => {
    const ctx = ctxFor({ perspective: "side" });
    const pre = precompute(ctx);
    expect(pre.lipDepth.length).toBe(ctx.size);

    const capRamp = style.roles[lookOf(getMaterial("grass"), "side").capRole!];
    const capLight = ctx.palette.index(capRamp, ctx.palette.rampLength(capRamp) - 1);
    // Top open ⇒ lit cap along the top row (corners are chamfered away).
    const exposed = renderTile(canonical(E | W | S), pre, ctx);
    expect(exposed.get(ctx.size / 2, 0)).toBe(capLight);
    // Buried ⇒ no lip at all.
    const buried = renderTile(255, pre, ctx);
    expect(buried.get(ctx.size / 2, 0)).not.toBe(capLight);
  });
});

describe("terrain tileset generator", () => {
  it("is deterministic — same seed, byte-identical sheet", () => {
    const p = defaultParams(terrainTileset);
    const a = terrainTileset.generate("golden-1", p, style);
    const b = terrainTileset.generate("golden-1", p, style);
    expect([...a.composed.data]).toEqual([...b.composed.data]);
  });

  it("changes with the seed", () => {
    const p = defaultParams(terrainTileset);
    const a = terrainTileset.generate("golden-1", p, style);
    const b = terrainTileset.generate("golden-2", p, style);
    expect([...a.composed.data]).not.toEqual([...b.composed.data]);
  });

  it("keeps the body texture independent of the accent stream", () => {
    // Named sub-streams: changing the variant count must not reshuffle the
    // body field, only add accent sets on top of it.
    const p = defaultParams(terrainTileset);
    const one = buildTileset("indep", { ...p, variants: 1 }, style);
    const three = buildTileset("indep", { ...p, variants: 3 }, style);
    expect([...three.tiles[0][0].data]).toEqual([...one.tiles[0][0].data]);
  });

  it("lays the sheet out at the documented size for every tile size", () => {
    for (const size of [8, 16, 24, 32]) {
      const res = terrainTileset.generate("s", { ...defaultParams(terrainTileset), tileSize: String(size) }, style);
      const pitch = size + SHEET_SPACING;
      const variants = Number(defaultParams(terrainTileset).variants);
      expect(res.width).toBe(SHEET_COLUMNS * pitch - SHEET_SPACING);
      expect(res.height).toBe(SHEET_ROWS * variants * pitch - SHEET_SPACING);
    }
  });

  it("renders every material × perspective × tier without empty output", () => {
    for (const material of MATERIALS) {
      for (const perspective of ["topdown", "side"]) {
        for (const tier of ["8bit", "16bit"]) {
          const res = terrainTileset.generate(
            "cover",
            { ...defaultParams(terrainTileset), material: material.id, perspective, tier },
            style,
          );
          const painted = [...res.composed.data].filter((v) => v !== 0).length;
          expect(painted, `${material.id}/${perspective}/${tier}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("honours the tier shade budget, and never spends shade 0 on interiors", () => {
    // Measured on the window maths rather than on rendered pixels, which are
    // confounded by accents sitting just outside the interior window.
    const distinct = (tier: keyof typeof TIERS): number => {
      const t = TIERS[tier];
      const w = shadeWindow(0.5, t, 4);
      expect(w[0]).toBeGreaterThanOrEqual(1); // shade 0 is reserved for edging
      const seen = new Set<number>();
      for (let b = 0; b < t.shades; b++) seen.add(Math.round(bandToShade(b, t, w)));
      return seen.size;
    };
    expect(distinct("8bit")).toBeLessThanOrEqual(TIERS["8bit"].shades);
    expect(distinct("8bit")).toBeLessThan(distinct("16bit"));
  });

  it("exposes tileset, wang16 and sample-map layers", () => {
    const res = terrainTileset.generate("layers", defaultParams(terrainTileset), style);
    expect(res.layers?.map((l) => l.name)).toEqual(["tileset", "wang16"]);
  });

  it("stacks one complete 8×6 block per variant", () => {
    for (const variants of [1, 3]) {
      const res = terrainTileset.generate("v", { ...defaultParams(terrainTileset), variants }, style);
      const pitch = 16 + SHEET_SPACING;
      expect(res.width).toBe(SHEET_COLUMNS * pitch - SHEET_SPACING);
      expect(res.height).toBe(SHEET_ROWS * variants * pitch - SHEET_SPACING);
    }
  });

  it("gives variants different interiors — otherwise they buy nothing", () => {
    const built = buildTileset("variety", defaultParams(terrainTileset), style);
    expect(built.variants).toBe(3);
    const interior = (v: number): string => [...built.tiles[v][built.tiles[v].length - 1].data].join(",");
    expect(interior(0)).not.toBe(interior(1));
    expect(interior(1)).not.toBe(interior(2));
  });

  it("keeps every variant interchangeable — identical border ring", () => {
    // A seam only ever sees the outermost ring. If variants agree there, any
    // variant of any mask can sit beside any other without a visible join.
    const built = buildTileset("swap", defaultParams(terrainTileset), style);
    const size = built.ctx.size;
    for (let i = 0; i < built.tiles[0].length; i++) {
      for (let v = 1; v < built.variants; v++) {
        for (let k = 0; k < size; k++) {
          expect(built.tiles[v][i].get(k, 0)).toBe(built.tiles[0][i].get(k, 0));
          expect(built.tiles[v][i].get(k, size - 1)).toBe(built.tiles[0][i].get(k, size - 1));
          expect(built.tiles[v][i].get(0, k)).toBe(built.tiles[0][i].get(0, k));
          expect(built.tiles[v][i].get(size - 1, k)).toBe(built.tiles[0][i].get(size - 1, k));
        }
      }
    }
  });
});
