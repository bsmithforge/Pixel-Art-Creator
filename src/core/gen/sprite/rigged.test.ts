import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../style/profile";
import { defaultParams, resolveSchema } from "../types";
import { characterSprite } from "./index";
import { FACINGS } from "./facing";
import { RIG_ANIMATION_IDS } from "./rig";
import { expectOneIsland } from "./testUtil";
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
      "skinTone", "hairColor", "femaleBody", "height", "muscleSize", "muscleDefinition", "facing", "animation", "frames",
    ]);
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
    expect(changed.composed.data).toEqual(base.composed.data);
    expect(changed.palette!.table).not.toEqual(base.palette!.table);
    expect(JSON.stringify(style)).toBe(before);

    const fallback = characterSprite.generate("s", { skinTone: "not-a-tone", hairColor: "not-a-colour" }, style);
    expect(fallback.palette!.table).toEqual(base.palette!.table);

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
    expect(sizeSpec).toMatchObject({ type: "float", min: 0, max: 1, step: 0.05, default: 0.6 });
    expect(definitionSpec).toMatchObject({ type: "float", min: 0, max: 1, step: 0.05, default: 0.6 });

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
    expect(spec).toMatchObject({ type: "int", min: 34, max: 44, step: 1, default: 40 });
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
      type: "toggle", default: false, toggleLabels: { off: "Male", on: "Female" },
      toggleIcons: { off: "mars", on: "venus" },
    });
    const male = characterSprite.generate("s", { animation: "idle", femaleBody: false }, style);
    const female = characterSprite.generate("s", { animation: "idle", femaleBody: true }, style);
    expect(female.composed.data).not.toEqual(male.composed.data);
  });
});
