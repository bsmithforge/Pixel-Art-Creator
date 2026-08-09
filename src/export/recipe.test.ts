import { describe, expect, it } from "vitest";
import { makeRecipeId, parseRecipes, serializeRecipes, type Recipe } from "./recipe";

const sample: Recipe = {
  id: "abc-123",
  v: 1,
  name: "Parallax Background · amber-fox-42",
  generator: "parallax-bg",
  seed: "amber-fox-42",
  params: { size: "320x180", stars: 0.12, haze: true },
  styleId: "verdant-dawn",
  createdAt: "2026-08-09T12:00:00.000Z",
};

describe("recipe serialization", () => {
  it("round-trips", () => {
    const parsed = parseRecipes(serializeRecipes([sample]));
    expect(parsed).toEqual([sample]);
  });

  it("rejects unknown versions", () => {
    expect(() => parseRecipes(JSON.stringify({ v: 99, recipes: [] }))).toThrow();
  });

  it("rejects non-recipe JSON", () => {
    expect(() => parseRecipes(JSON.stringify({ hello: "world" }))).toThrow();
    expect(() => parseRecipes(JSON.stringify({ v: 1, recipes: [{ nope: true }] }))).toThrow();
  });

  it("ids are unique", () => {
    const ids = new Set(Array.from({ length: 100 }, () => makeRecipeId()));
    expect(ids.size).toBe(100);
  });
});
