// Recipes are the unit of persistence: (generator, seed, params, style) as
// tiny versioned JSON. An asset is never a file you can lose — it's a recipe
// you can always re-run, including after restyling everything.

import type { GenParams } from "../core/gen/types";

export interface Recipe {
  id: string;
  v: 1;
  name: string;
  generator: string;
  seed: string;
  params: GenParams;
  styleId: string;
  createdAt: string;
}

export function makeRecipeId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `r-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function serializeRecipes(recipes: Recipe[]): string {
  return JSON.stringify({ v: 1, recipes }, null, 2);
}

export function parseRecipes(json: string): Recipe[] {
  const obj: unknown = JSON.parse(json);
  if (
    typeof obj !== "object" ||
    obj === null ||
    (obj as { v?: unknown }).v !== 1 ||
    !Array.isArray((obj as { recipes?: unknown }).recipes)
  ) {
    throw new Error("unsupported recipe file (expected { v: 1, recipes: [...] })");
  }
  const list = (obj as { recipes: unknown[] }).recipes;
  return list.map((r) => {
    const rec = r as Partial<Recipe>;
    if (
      typeof rec.id !== "string" ||
      typeof rec.generator !== "string" ||
      typeof rec.seed !== "string" ||
      typeof rec.params !== "object" ||
      rec.params === null
    ) {
      throw new Error("malformed recipe entry");
    }
    return {
      id: rec.id,
      v: 1,
      name: typeof rec.name === "string" ? rec.name : rec.generator,
      generator: rec.generator,
      seed: rec.seed,
      params: rec.params as GenParams,
      styleId: typeof rec.styleId === "string" ? rec.styleId : "verdant-dawn",
      createdAt: typeof rec.createdAt === "string" ? rec.createdAt : new Date().toISOString(),
    };
  });
}
