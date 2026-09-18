import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../style/profile";
import { defaultParams, resolveSchema } from "../types";
import { characterSprite } from "./index";
import { FACINGS } from "./facing";
import { neutralRig, rigAnimation, RIG_ANIMATION_IDS } from "./rig";
import { expectOneIsland } from "./testUtil";
import { bodyLayers, bodyPlanFor, maskOf, unionMask } from "./body";
import { CHARACTER_PRESETS, characterParams, HAIR_PRESETS, RANGES, resolveCharacter, rollCharacter } from "./character";
import { buildSheetAtlas } from "../../../export/spritesheet";
import { customColorRamp, HAIR_COLORS, SKIN_TONES } from "./appearance";

const style = STYLE_PRESETS[0];
describe("mannequin generator", () => {
  for (const facing of FACINGS) for (const animation of RIG_ANIMATION_IDS) {
    it(`${facing}/${animation}: deterministic, distinct frames, correct counts and atlas metadata`, () => {
      for (const frames of [8, 6, 4]) {
        const params = { facing, animation, frames };
        const a = characterSprite.generate("test", params, style), b = characterSprite.generate("test", params, style);
        expect([a.width, a.height]).toEqual([32, 64]);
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
      "cellHeight", "facing", "animation", "frames",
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
    expect([short.width, short.height]).toEqual([32, 64]);
    expect([tall.width, tall.height]).toEqual([32, 64]);
    for (const cellHeight of ["48", "56", "64"]) {
      const res = characterSprite.generate("s", { animation: "idle", cellHeight }, style);
      expect(res.height, cellHeight).toBe(Number(cellHeight));
      // Bottom-anchored: the boots end on the sole row, three above the cell floor.
      const ys = [...res.composed.data].map((v, i) => v ? Math.floor(i / 32) : -1).filter(y => y >= 0);
      expect(Math.max(...ys), cellHeight).toBe(Number(cellHeight) - 3);
    }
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
    expect(new Set(rolls.map(c => c.hairStyle)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(rolls.map(c => JSON.stringify(c.hair))).size).toBeGreaterThan(new Set(rolls.map(c => c.hairStyle)).size);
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
  it("draws every hair preset as one connected mass that obeys its length, bangs and crown", () => {
    for (const preset of HAIR_PRESETS) for (const facing of FACINGS) for (const seed of ["hair-a", "hair-b"]) {
      const c = resolveCharacter(seed, { hairStyle: preset.id });
      const plan = bodyPlanFor(c);
      const pose = neutralRig(plan, facing);
      const layers = bodyLayers(plan, facing, pose, c);
      const tag = `${preset.id}/${facing}/${seed}`;
      const all = maskOf(plan);
      for (const layer of layers) unionMask(all, layer.mask);
      expectOneIsland(all, tag);
      const hair = layers.find(l => l.name === "hair")?.mask;
      if (!preset.hair) { expect(hair, tag).toBeUndefined(); continue; }
      expect(hair, tag).toBeDefined();
      const ys = [...hair!.data].map((v, i) => v ? Math.floor(i / plan.cellW) : -1).filter(y => y >= 0);
      expect(Math.min(...ys), `${tag}: inside the cell`).toBeGreaterThanOrEqual(1);
      const shoulder = pose.shoulderL.y;
      if (c.hair!.length >= 3) expect(Math.max(...ys), `${tag}: long hair reaches past the shoulders`).toBeGreaterThan(shoulder);
      else if (c.hair!.tail === "none") expect(Math.max(...ys), `${tag}: short hair stays above the shoulders`).toBeLessThanOrEqual(shoulder + 1);
      const top = pose.head.y - Math.floor((plan.headH - 1) / 2);
      if (facing === "front" && c.hair!.fringe !== "none" && c.hair!.fringeDrop > 0) {
        const forehead = [...Array(plan.cellW).keys()].some(x => hair!.get(x, top + 2));
        expect(forehead, `${tag}: bangs on the forehead`).toBe(true);
      }
      if (c.hair!.top === "spiky") {
        const aboveCrown = ys.filter(y => y < top - c.hair!.volume).length;
        expect(aboveCrown, `${tag}: a jagged crown`).toBeGreaterThanOrEqual(8);
      }
      // The eyes are never buried: the face layer's pixels stay on skin.
      const face = layers.find(l => l.name === "face")?.mask;
      const head = layers.find(l => l.name === "head")!.mask;
      if (face) for (let i = 0; i < face.data.length; i++) if (face.data[i]) expect(head.data[i], `${tag}: eye on skin`).toBe(1);
    }
    // Pinned hair fields sit on top of the preset.
    expect(resolveCharacter("hair-a", { hairStyle: "bob", hairFringe: "jagged", hairLength: 4 }).hair).toMatchObject({ fringe: "jagged", length: 4, sideLocks: 2 });
    expect(resolveCharacter("hair-a", { hairStyle: "bald" }).hair).toBeNull();
    expect(resolveCharacter("hair-a", { hairStyle: "bald", hairTop: "spiky" }).hair).toMatchObject({ top: "spiky" });
  });
  it("renders a pinned hair preset even when the UI merges every schema default into the params", () => {
    const seed = "gilded-wolf-21";
    const plain = characterSprite.generate(seed, { animation: "idle" }, style);
    for (const hairStyle of ["bob", "spiky", "bald"]) {
      // Exactly what Workbench does: defaults resolved against the pinned params, then the pins.
      const merged = { ...defaultParams(characterSprite, { hairStyle }, seed), hairStyle, animation: "idle" };
      const viaUi = characterSprite.generate(seed, merged, style);
      const direct = characterSprite.generate(seed, { hairStyle, animation: "idle" }, style);
      expect(viaUi.composed.data, hairStyle).toEqual(direct.composed.data);
      if (hairStyle !== resolveCharacter(seed, {}).hairStyle) expect(viaUi.composed.data, hairStyle).not.toEqual(plain.composed.data);
    }
  });
  it("never clips hair at the cell top, even on airborne frames of the tallest build", () => {
    for (const hairStyle of ["wild", "mohawk", "spiky", "long"]) for (const facing of FACINGS) for (const animation of ["run", "jump"] as const) {
      const res = characterSprite.generate("tall-hair", { hairStyle, height: 44, headSize: 1.45, hairVolume: 2, animation, facing, cellHeight: "48" }, style);
      for (const frame of res.layers!) {
        const topRow = [...frame.buffer.data].findIndex(Boolean);
        expect(topRow >= 0 ? Math.floor(topRow / 32) : 99, `${hairStyle}/${facing}/${frame.name}`).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
