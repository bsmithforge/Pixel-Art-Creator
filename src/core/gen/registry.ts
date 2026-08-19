import type { Category, Generator } from "./types";
import { parallaxBackground } from "./background";
import { characterSprite } from "./sprite";
import { terrainTileset } from "./terrain";
import { testPattern } from "./debug/testPattern";

export const GENERATORS: Generator[] = [parallaxBackground, terrainTileset, characterSprite, testPattern];

export function byCategory(category: Category): Generator[] {
  return GENERATORS.filter((g) => g.category === category);
}

export function getGenerator(id: string): Generator | undefined {
  return GENERATORS.find((g) => g.id === id);
}
