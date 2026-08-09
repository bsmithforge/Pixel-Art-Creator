import { describe, expect, it } from "vitest";
import { Rng, hash32 } from "./rng";
import { PixelBuffer, toRGBA } from "./pixelbuffer";
import { Palette, buildRamp, hexToRgb, rgbToHex } from "./palette";
import { hash01, makeFbm2, makePeriodicFbm1, makePeriodicFbm2, makeValueNoise2, pcg, streamSeed } from "./noise";

describe("Rng", () => {
  it("is deterministic for the same seed", () => {
    const a = new Rng("hello");
    const b = new Rng("hello");
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });

  it("differs across seeds", () => {
    expect(new Rng("hello").next()).not.toBe(new Rng("world").next());
  });

  it("sub-streams are independent of parent draw position", () => {
    const consumed = new Rng("seed");
    for (let i = 0; i < 50; i++) consumed.next();
    const fresh = new Rng("seed");
    const a = consumed.sub("clouds");
    const b = fresh.sub("clouds");
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });

  it("int stays inclusive within bounds", () => {
    const rng = new Rng("bounds");
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = rng.int(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(5);
      seen.add(v);
    }
    expect(seen.size).toBe(4);
  });

  it("pick returns members", () => {
    const rng = new Rng("pick");
    const arr = ["a", "b", "c"];
    for (let i = 0; i < 50; i++) expect(arr).toContain(rng.pick(arr));
  });

  it("hash32 is stable", () => {
    expect(hash32("x")).toBe(hash32("x"));
    expect(hash32("x")).not.toBe(hash32("y"));
  });
});

describe("PixelBuffer", () => {
  it("get/set round-trips and OOB is safe", () => {
    const buf = new PixelBuffer(4, 3);
    buf.set(1, 2, 7);
    expect(buf.get(1, 2)).toBe(7);
    expect(buf.get(-1, 0)).toBe(0);
    expect(buf.get(4, 0)).toBe(0);
    buf.set(99, 99, 5); // no throw
    expect(buf.data.every((v) => v === 0 || v === 7)).toBe(true);
  });

  it("blit skips transparent pixels and supports flipX", () => {
    const dst = new PixelBuffer(4, 1).fill(9);
    const src = new PixelBuffer(3, 1);
    src.set(0, 0, 1);
    src.set(2, 0, 3); // middle transparent
    dst.blit(src, 0, 0);
    expect([...dst.data]).toEqual([1, 9, 3, 9]);

    const flipped = new PixelBuffer(4, 1).fill(9);
    flipped.blit(src, 0, 0, { flipX: true });
    expect([...flipped.data]).toEqual([3, 9, 1, 9]);
  });

  it("clone is independent", () => {
    const a = new PixelBuffer(2, 2);
    const b = a.clone();
    b.set(0, 0, 5);
    expect(a.get(0, 0)).toBe(0);
  });

  it("composite flattens bottom-up", () => {
    const bottom = new PixelBuffer(2, 1).fill(1);
    const top = new PixelBuffer(2, 1);
    top.set(1, 0, 2);
    const out = PixelBuffer.composite([bottom, top], 2, 1);
    expect([...out.data]).toEqual([1, 2]);
  });

  it("toRGBA maps index 0 to transparent", () => {
    const buf = new PixelBuffer(1, 1);
    const palette = new Palette([{ name: "g", colors: ["#ff0000"] }]);
    const rgba = toRGBA(buf, palette.table);
    expect([...rgba]).toEqual([0, 0, 0, 0]);
    buf.set(0, 0, 1);
    expect([...toRGBA(buf, palette.table)]).toEqual([255, 0, 0, 255]);
  });
});

describe("Palette", () => {
  const palette = new Palette([
    { name: "a", colors: ["#111111", "#222222", "#333333", "#444444"] },
    { name: "b", colors: ["#550000"] },
  ]);

  it("indexes ramps sequentially from 1", () => {
    expect(palette.index("a", 0)).toBe(1);
    expect(palette.index("a", 3)).toBe(4);
    expect(palette.index("b", 0)).toBe(5);
  });

  it("clamps shades and shift stays within the ramp", () => {
    expect(palette.index("a", 99)).toBe(4);
    expect(palette.index("a", -5)).toBe(1);
    expect(palette.shift(4, 1)).toBe(4); // top stays
    expect(palette.shift(1, -1)).toBe(1); // bottom stays
    expect(palette.shift(2, 1)).toBe(3);
    expect(palette.shift(0, 1)).toBe(0); // transparent untouched
  });

  it("slot reports ramp membership", () => {
    expect(palette.slot(3)!.ramp.name).toBe("a");
    expect(palette.slot(3)!.shade).toBe(2);
    expect(palette.slot(0)).toBeNull();
  });

  it("rejects duplicates and overflow", () => {
    expect(() => new Palette([{ name: "x", colors: ["#000000"] }, { name: "x", colors: ["#000000"] }])).toThrow();
    const big = { name: "big", colors: Array.from({ length: 300 }, () => "#000000") };
    expect(() => new Palette([big])).toThrow();
  });

  it("hex round-trips", () => {
    expect(rgbToHex(...hexToRgb("#8a6ff0"))).toBe("#8a6ff0");
  });

  it("buildRamp produces the requested number of in-gamut colors", () => {
    const ramp = buildRamp("test", "#5cad4f", 4);
    expect(ramp.colors).toHaveLength(4);
    for (const c of ramp.colors) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
    // dark → light
    const luma = (hex: string) => hexToRgb(hex).reduce((s, v) => s + v, 0);
    expect(luma(ramp.colors[0])).toBeLessThan(luma(ramp.colors[3]));
  });
});

describe("noise", () => {
  it("is deterministic and in [0,1]", () => {
    const n1 = makeValueNoise2("seed");
    const n2 = makeValueNoise2("seed");
    for (let i = 0; i < 200; i++) {
      const x = i * 0.37;
      const y = i * 0.11;
      const v = n1(x, y);
      expect(v).toBe(n2(x, y));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("differs across seeds", () => {
    expect(makeValueNoise2("a")(3.7, 1.2)).not.toBe(makeValueNoise2("b")(3.7, 1.2));
  });

  it("fbm stays normalized", () => {
    const fbm = makeFbm2("fbm", { octaves: 5 });
    for (let i = 0; i < 200; i++) {
      const v = fbm(i * 0.23, i * 0.71);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("pcg and stream seeds are deterministic and distinct", () => {
    expect(pcg(12345)).toBe(pcg(12345));
    expect(pcg(12345)).not.toBe(pcg(12346));
    expect(streamSeed("s", "clouds")).toBe(streamSeed("s", "clouds"));
    expect(streamSeed("s", "clouds")).not.toBe(streamSeed("s", "stars"));
  });

  it("hash01 stays in [0,1)", () => {
    for (let i = 0; i < 500; i++) {
      const v = hash01(i, i * 7, 42);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("periodic 1D fBm loops exactly at the loop width", () => {
    const f = makePeriodicFbm1("loop-test", { loopW: 320, cycles: 3, octaves: 4, warp: 0.3, ridged: true, ampMod: true });
    for (let x = 0; x < 320; x += 7) {
      expect(f(x)).toBeCloseTo(f(x + 320), 10);
      const v = f(x);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("periodic 2D fBm loops on x, open on y", () => {
    const f = makePeriodicFbm2("loop2-test", { loopW: 320, cyclesX: 3, wavelengthY: 40, octaves: 4, billow: true });
    for (let i = 0; i < 40; i++) {
      const x = i * 8.3;
      const y = i * 3.7;
      expect(f(x, y)).toBeCloseTo(f(x + 320, y), 10);
      expect(f(x, y)).toBeGreaterThanOrEqual(0);
      expect(f(x, y)).toBeLessThanOrEqual(1);
    }
    expect(f(10, 5)).not.toBe(f(10, 105));
  });
});
