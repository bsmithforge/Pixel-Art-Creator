import { describe, expect, it } from "vitest";
import type { PixelBuffer } from "../../pixelbuffer";
import { STYLE_PRESETS } from "../../style/profile";
import { defaultParams, resolveSchema, type GenParams } from "../types";
import { characterSprite, pickRiggedRoleMap } from "./index";
import { RIG_ANIMATION_IDS } from "./rig";
import { FACINGS } from "./skeleton";
import { equipForAnimation, pickWardrobe } from "./wardrobe";

const style = STYLE_PRESETS[0];
const RIGGED = [
  { id: "rigged-chibi-24", width: 24, height: 32 },
  { id: "rigged-heroic-32", width: 32, height: 48 },
] as const;

const FRAME_COUNTS = {
  idle: 3,
  walk: 9,
  run: 8,
  jump: 5,
  climb: 6,
  spellcast: 7,
  thrust: 8,
  slash: 6,
  shoot: 13,
  hurt: 6,
} as const;

function recipe(skeleton: string, extra: GenParams = {}): GenParams {
  return { ...defaultParams(characterSprite, { skeleton }), skeleton, ...extra };
}

function expectOneIsland(buf: PixelBuffer, tag: string): void {
  const start = buf.data.findIndex((value) => value !== 0);
  expect(start, `${tag}: empty frame`).toBeGreaterThanOrEqual(0);
  const seen = new Uint8Array(buf.data.length);
  const stack = [start];
  seen[start] = 1;
  let reached = 0;
  while (stack.length) {
    const at = stack.pop()!;
    reached++;
    const x = at % buf.width;
    const y = (at / buf.width) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!buf.inBounds(nx, ny)) continue;
        const next = ny * buf.width + nx;
        if (seen[next] || buf.data[next] === 0) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
  }
  const total = buf.data.reduce<number>((sum, value) => sum + (value !== 0 ? 1 : 0), 0);
  expect(reached, `${tag}: ${total - reached} floating px`).toBe(total);
}

describe("procedural wardrobe", () => {
  it("is deterministic and does not depend on facing", () => {
    expect(pickWardrobe("wardrobe-4")).toEqual(pickWardrobe("wardrobe-4"));
  });

  it("honours every locked slot", () => {
    const wardrobe = pickWardrobe("locked", {
      "slot:torso": "plate",
      "slot:outerwear": "cloak",
      "slot:hair": "spiky",
      "slot:headwear": "none",
      "slot:hands": "gloves",
      "slot:feet": "boots",
      "slot:item": "spear",
    });
    expect(wardrobe).toEqual({
      garment: "plate",
      outerwear: "cloak",
      hair: "spiky",
      headwear: "none",
      handwear: "gloves",
      footwear: "boots",
      item: "spear",
    });
  });

  it("makes a coverer yield to user-locked visible hair", () => {
    const wardrobe = pickWardrobe("covered", {
      "slot:hair": "long",
      "slot:headwear": "helmet",
    });
    expect(wardrobe.hair).toBe("long");
    expect(wardrobe.headwear).toBe("none");
  });

  it("auto-equips the matching attack weapon but never overrides an explicit choice", () => {
    const rolled = pickWardrobe("actions");
    expect(equipForAnimation(rolled, "slash", {}).item).toBe("sword");
    expect(equipForAnimation(rolled, "thrust", {}).item).toBe("spear");
    expect(equipForAnimation(rolled, "shoot", {}).item).toBe("bow");
    expect(equipForAnimation(rolled, "shoot", { "slot:item": "none" }).item).toBe(rolled.item);
  });
});

describe("rigged character generator", () => {
  it("publishes both body plans, the full animation set and wardrobe controls", () => {
    const root = resolveSchema(characterSprite, {});
    const skeletons = root.find((spec) => spec.key === "skeleton")!.options!.map((option) => option.value);
    expect(skeletons).toEqual(expect.arrayContaining(RIGGED.map((entry) => entry.id)));

    const schema = resolveSchema(characterSprite, { skeleton: "rigged-chibi-24" });
    const animations = schema.find((spec) => spec.key === "pose")!.options!.map((option) => option.value);
    expect(animations).toEqual([...RIG_ANIMATION_IDS]);
    expect(schema.map((spec) => spec.key)).toEqual(
      expect.arrayContaining([
        "slot:torso",
        "slot:outerwear",
        "slot:hair",
        "slot:headwear",
        "slot:hands",
        "slot:feet",
        "slot:item",
      ]),
    );
  });

  it("renders the right cell and frame count for every plan, facing and animation", () => {
    for (const spec of RIGGED) {
      for (const facing of FACINGS) {
        for (const pose of RIG_ANIMATION_IDS) {
          const result = characterSprite.generate(
            "matrix",
            recipe(spec.id, { facing, pose, "slot:item": "none" }),
            style,
          );
          const tag = `${spec.id}/${facing}/${pose}`;
          expect([result.width, result.height], tag).toEqual([spec.width, spec.height]);
          expect(result.layers, tag).toHaveLength(FRAME_COUNTS[pose]);
          expect(result.palette, tag).toBeDefined();
          const maxIndex = result.layers!.reduce(
            (max, layer) => Math.max(max, ...layer.buffer.data),
            0,
          );
          expect(maxIndex, `${tag}: palette index`).toBeLessThan(result.palette!.size);
        }
      }
    }
  });

  it("is byte-deterministic", () => {
    const params = recipe("rigged-heroic-32", { facing: "side", pose: "slash" });
    const a = characterSprite.generate("stable", params, style);
    const b = characterSprite.generate("stable", params, style);
    expect(a.layers!.map((layer) => [...layer.buffer.data])).toEqual(
      b.layers!.map((layer) => [...layer.buffer.data]),
    );
  });

  it("keeps the dressed body connected through every animation", () => {
    for (const spec of RIGGED) {
      for (const facing of FACINGS) {
        for (const pose of RIG_ANIMATION_IDS) {
          const result = characterSprite.generate(
            "connected",
            recipe(spec.id, {
              facing,
              pose,
              "slot:torso": "tunic",
              "slot:outerwear": "none",
              "slot:hair": "short",
              "slot:headwear": "none",
              "slot:hands": "none",
              "slot:feet": "boots",
              "slot:item": "none",
            }),
            style,
          );
          result.layers!.forEach((layer, index) =>
            expectOneIsland(layer.buffer, `${spec.id}/${facing}/${pose}/f${index}`),
          );
        }
      }
    }
  });

  it("keeps each carried weapon attached in every facing", () => {
    for (const spec of RIGGED) {
      for (const facing of FACINGS) {
        for (const item of ["sword", "spear", "staff", "bow"] as const) {
          const result = characterSprite.generate(
            "armed",
            recipe(spec.id, {
              facing,
              pose: item === "bow" ? "shoot" : item === "spear" ? "thrust" : "slash",
              "slot:torso": "plate",
              "slot:outerwear": "none",
              "slot:hair": "none",
              "slot:headwear": "helmet",
              "slot:hands": "gloves",
              "slot:feet": "boots",
              "slot:item": item,
            }),
            style,
          );
          result.layers!.forEach((layer, index) =>
            expectOneIsland(layer.buffer, `${spec.id}/${facing}/${item}/f${index}`),
          );
        }
      }
    }
  });

  it("uses fidelity tiers without changing geometry", () => {
    const base = recipe("rigged-heroic-32", {
      facing: "front",
      pose: "idle",
      "slot:torso": "jerkin",
      "slot:item": "none",
    });
    const eight = characterSprite.generate("tier", { ...base, tier: "8bit" }, style);
    const sixteen = characterSprite.generate("tier", { ...base, tier: "16bit" }, style);
    expect([eight.width, eight.height]).toEqual([sixteen.width, sixteen.height]);
    expect(eight.palette!.size).toBeLessThan(sixteen.palette!.size);
    expect(eight.composed.data).not.toEqual(sixteen.composed.data);
  });

  it("keeps leather boots and belts distinct from remixed trousers", () => {
    for (let index = 0; index < 100; index++) {
      expect(pickRiggedRoleMap(`contrast-${index}`, style, true).outfitB).not.toBe("earth");
    }
  });
});
