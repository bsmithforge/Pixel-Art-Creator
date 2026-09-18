import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../style/profile";
import { defaultParams, resolveSchema } from "../types";
import { characterSprite } from "./index";
import { FACINGS } from "./facing";
import { rigAnimation, RIG_ANIMATION_IDS } from "./rig";
import { expectOneIsland } from "./testUtil";
import { bodyLayers, bodyPlanFor, maskOf, unionMask } from "./body";
import { CHARACTER_PRESETS, characterParams, RANGES, resolveCharacter, rollCharacter } from "./character";
import { buildSheetAtlas } from "../../../export/spritesheet";
import { customColorRamp, HAIR_COLORS, SKIN_TONES } from "./appearance";

const style = STYLE_PRESETS[0];
describe("mannequin generator", () => {
  for (const facing of FACINGS) for (const animation of RIG_ANIMATION_IDS) {
    it(`${facing}/${animation}: deterministic, distinct frames, correct counts and atlas metadata`, () => {
      for (const frames of [8, 6, 4]) {
        const params = { facing, animation, frames };
        const a = characterSprite.generate("test", params, style), b = characterSprite.generate("test", params, style);
        expect([a.width, a.height]).toEqual([32, 48]);
        expect(a.layers!.length).toBe(animation === "idle" ? 4 : animation === "jump" ? 6 : frames);
        const signatures = new Set<string>();
        for (let i = 0; i < a.layers!.length; i++) {
          const frame = a.layers![i];
          expect(frame.buffer.data).toEqual(b.layers![i].buffer.data);
          signatures.add(frame.buffer.data.join(","));
          expectOneIsland(frame.buffer, `${facing}/${animation}/${i}`);
          expect(Math.max(...frame.buffer.data)).toBeLessThan(a.palette!.size);
          expect(frame.animation).toMatchObject({ id: animation, loop: animation !== "jump" });
          expect(frame.animation!.ms).toBeGreaterThan(0);
          expect(frame.animation!.label.length).toBeGreaterThan(10);
          expect(frame.guides?.lines.length).toBeGreaterThan(10);
        }
        expect(signatures.size, `${facing}/${animation} duplicate poses`).toBe(a.layers!.length);
        const { atlas } = buildSheetAtlas([{ animation, facing, frames: a.layers! }]);
        expect(atlas.frames.map(f => f.animation)).toEqual(a.layers!.map(f => f.animation));
      }
    });
  }
  it("offers only the reduced scope and hides locomotion frame counts for idle/jump", () => {
    expect(Object.keys(defaultParams(characterSprite))).toEqual([
      "skinTone", "hairStyle", "hairColor", "femaleBody", "chestSize", "gutSize", "buttSize", "height", "muscleSize",
      "muscleDefinition", "shoulderWidth", "headSize", "posture", "armLength", "legLength", "eyes", "brow", "mouth", "jaw",
      "facing", "animation", "frames",
    ]);
    // Basics stay short: everything about build and face is tucked under Advanced.
    const basics = resolveSchema(characterSprite, {}, "s").filter(p => !p.advanced && p.group !== "Animation").map(p => p.key);
    expect(basics).toEqual(["skinTone", "hairStyle", "hairColor", "femaleBody", "chestSize", "gutSize", "buttSize"]);
    for (const animation of ["idle", "jump"]) expect(resolveSchema(characterSprite, { animation }).some(p => p.key === "frames")).toBe(false);
  });
  it("ignores removed recipe parameters and falls back safely", () => {
    const legacy = characterSprite.generate("s", { skeleton: "rigged-chibi-24", "slot:item": "sword", pose: "slash", facing: "overhead" }, style);
    const normal = characterSprite.generate("s", { animation: "walk", facing: "front" }, style);
    expect(legacy.composed.data).toEqual(normal.composed.data);
    expect(characterSprite.generate("s", { pose: "idle" }, style).layers).toHaveLength(4);
    expect(defaultParams(characterSprite, { pose: "jump" }).animation).toBe("jump");
    expect(defaultParams(characterSprite, { animation: "bad", pose: "jump" }).animation).toBe("walk");
    expect(characterSprite.generate("s", { animation: "bad", frames: "bad" }, style).layers).toHaveLength(8);
  });
  it("renders every style with its own valid palette", () => {
    for (const preset of STYLE_PRESETS) {
      const result = characterSprite.generate("s", {}, preset);
      for (const frame of result.layers!) expect(Math.max(...frame.buffer.data)).toBeLessThan(result.palette!.size);
    }
  });
  it("offers visual skin and hair choices and keeps them local to the character", () => {
    const schema = resolveSchema(characterSprite, {});
    const skin = schema.find(param => param.key === "skinTone")!;
    const hair = schema.find(param => param.key === "hairColor")!;
    expect(skin.options).toHaveLength(SKIN_TONES.length + 1);
    expect(hair.options).toHaveLength(HAIR_COLORS.length + 1);
    expect(skin.options?.at(-1)).toMatchObject({ value: "custom", custom: true });
    expect(hair.options?.at(-1)).toMatchObject({ value: "custom", custom: true });
    expect([...skin.options!, ...hair.options!].every(option => /^#[0-9a-f]{6}$/i.test(option.color ?? ""))).toBe(true);

    const before = JSON.stringify(style);
    const base = characterSprite.generate("s", { skinTone: "medium", hairColor: "espresso" }, style);
    const changed = characterSprite.generate("s", { skinTone: "dark", hairColor: "golden" }, style);
    // Colour choices re-map ramps only: identical indices, different table.
    expect(changed.composed.data).toEqual(base.composed.data);
    expect(changed.palette!.table).not.toEqual(base.palette!.table);
    expect(JSON.stringify(style)).toBe(before);

    // An unknown choice falls back to what the seed rolled, not to a fixed default.
    const fallback = characterSprite.generate("s", { skinTone: "not-a-tone", hairColor: "not-a-colour" }, style);
    expect(fallback.palette!.table).toEqual(characterSprite.generate("s", {}, style).palette!.table);

    const customSchema = resolveSchema(characterSprite, { skinTone: "custom", hairColor: "custom" });
    expect(customSchema.find(param => param.key === "skinCustomColor")?.type).toBe("color");
    expect(customSchema.find(param => param.key === "hairCustomColor")?.type).toBe("color");
    const custom = characterSprite.generate("s", {
      skinTone: "custom", skinCustomColor: "#3690cc", hairColor: "custom", hairCustomColor: "#64b34c",
    }, style);
    expect(custom.palette!.table).not.toEqual(base.palette!.table);
    expect(customColorRamp("#3690cc", "#000000")).toHaveLength(4);
    expect(customColorRamp("invalid", "#123456").every(color => /^#[0-9a-f]{6}$/i.test(color))).toBe(true);
  });
  it("separates muscle size from muscle definition", () => {
    const schema = resolveSchema(characterSprite, {});
    const sizeSpec = schema.find(param => param.key === "muscleSize")!;
    const definitionSpec = schema.find(param => param.key === "muscleDefinition")!;
    expect(sizeSpec).toMatchObject({ type: "float", min: 0, max: 1, step: 0.05, advanced: true });
    expect(definitionSpec).toMatchObject({ type: "float", min: 0, max: 1, step: 0.05, advanced: true });

    const soft = characterSprite.generate("s", { animation: "idle", muscleDefinition: 0 }, style);
    const defined = characterSprite.generate("s", { animation: "idle", muscleDefinition: 1 }, style);
    expect(defined.composed.data).not.toEqual(soft.composed.data);
    for (let i = 0; i < soft.layers!.length; i++) {
      const softFilled = [...soft.layers![i].buffer.data].map(Boolean);
      const definedFilled = [...defined.layers![i].buffer.data].map(Boolean);
      expect(definedFilled).toEqual(softFilled);
    }

    const lean = characterSprite.generate("s", { animation: "idle", muscleSize: 0 }, style);
    const muscular = characterSprite.generate("s", { animation: "idle", muscleSize: 1 }, style);
    const filled = (data: ArrayLike<number>) => Array.from(data).filter(Boolean).length;
    expect(filled(muscular.composed.data)).toBeGreaterThan(filled(lean.composed.data));
    expect(muscular.composed.data).not.toEqual(lean.composed.data);
  });
  it("offers grounded integer height without changing the export cell", () => {
    const spec = resolveSchema(characterSprite, {}).find(param => param.key === "height")!;
    expect(spec).toMatchObject({ type: "int", min: 34, max: 44, step: 1, advanced: true });
    const short = characterSprite.generate("s", { animation: "idle", height: 34 }, style);
    const tall = characterSprite.generate("s", { animation: "idle", height: 44 }, style);
    expect([short.width, short.height]).toEqual([32, 48]);
    expect([tall.width, tall.height]).toEqual([32, 48]);
    const yBounds = (data: ArrayLike<number>) => {
      const ys = Array.from(data, (pixel, index) => pixel ? Math.floor(index / 32) : -1).filter(y => y >= 0);
      return [Math.min(...ys), Math.max(...ys)];
    };
    const shortBounds = yBounds(short.composed.data);
    const tallBounds = yBounds(tall.composed.data);
    expect(tallBounds[0]).toBeLessThan(shortBounds[0]);
    expect(shortBounds[1]).toBe(tallBounds[1]);
  });
  it("offers explicit male/female body-shape states", () => {
    const spec = resolveSchema(characterSprite, {}).find(param => param.key === "femaleBody")!;
    expect(spec).toMatchObject({
      type: "toggle", toggleLabels: { off: "Male", on: "Female" },
      toggleIcons: { off: "mars", on: "venus" },
    });
    const male = characterSprite.generate("s", { animation: "idle", femaleBody: false }, style);
    const female = characterSprite.generate("s", { animation: "idle", femaleBody: true }, style);
    expect(female.composed.data).not.toEqual(male.composed.data);
  });
  it("rolls a different character per seed, pins overrides on top, and re-targets poses for every build", () => {
    const seeds = Array.from({ length: 24 }, (_, i) => `cast-${i}`);
    const rolls = seeds.map(rollCharacter);
    expect(new Set(rolls.map(c => JSON.stringify(c))).size).toBe(seeds.length);
    expect(new Set(rolls.map(c => c.hairStyle)).size).toBeGreaterThan(3);
    expect(new Set(rolls.map(c => c.height)).size).toBeGreaterThan(3);
    expect(rollCharacter("cast-1")).toEqual(rollCharacter("cast-1"));
    // Untouched controls follow the seed; a touched one is pinned.
    expect(defaultParams(characterSprite, {}, "cast-1").hairStyle).toBe(rollCharacter("cast-1").hairStyle);
    expect(resolveCharacter("cast-1", { hairStyle: "bald", legLength: 1.15 })).toMatchObject({ hairStyle: "bald", legLength: 1.15 });
    expect(resolveCharacter("cast-1", { legLength: 9 }).legLength).toBe(RANGES.legLength.max);
    for (const preset of CHARACTER_PRESETS) {
      expect(characterParams(resolveCharacter(preset.seed, preset.params))).toMatchObject(preset.params);
    }
    // Every rolled build keeps every pose reachable and its body in one piece.
    for (const seed of seeds.slice(0, 12)) for (const facing of FACINGS) for (const animation of RIG_ANIMATION_IDS) {
      const c = resolveCharacter(seed, {});
      const plan = bodyPlanFor(c);
      for (const frame of rigAnimation(plan, facing, animation).frames) {
        // Contact frames are authored at the reach limit; on re-targeted builds
        // the integer bob can leave them up to a pixel over, which rounds away.
        expect(Math.max(...frame.pose.reachErrors), `${seed}/${facing}/${animation}/${frame.key}`).toBeLessThanOrEqual(1);
        const mask = maskOf(plan);
        for (const layer of bodyLayers(plan, facing, frame.pose, c)) unionMask(mask, layer.mask);
        expectOneIsland(mask, `${seed}/${facing}/${animation}/${frame.key}`);
      }
    }
  });
});
