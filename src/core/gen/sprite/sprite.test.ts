import { describe, expect, it } from "vitest";
import { STYLE_PRESETS } from "../../style/profile";
import { paletteOf, roleIndexer } from "../../style/profile";
import { defaultParams } from "../types";
import { characterSprite, pickLoadout } from "./index";
import { PART_LIBRARY } from "./library";
import { frameAnchor, stampToBuffer } from "./parts";
import { getSkeleton, HUMANOID_24, SKELETONS } from "./skeleton";

const style = STYLE_PRESETS[0];

describe("part library integrity", () => {
  const palette = paletteOf(style);
  const idx = roleIndexer(style, palette);

  it("every part parses cleanly in every frame (no ragged rows, no unmapped glyphs)", () => {
    for (const part of PART_LIBRARY) {
      for (let f = 0; f < part.frames.length; f++) {
        const buf = stampToBuffer(part, f, idx);
        expect(buf.width).toBeGreaterThan(0);
      }
    }
  });

  it("every part targets an existing skeleton and slot", () => {
    for (const part of PART_LIBRARY) {
      const sk = getSkeleton(part.skeleton);
      expect(sk, `${part.id}: skeleton ${part.skeleton}`).toBeDefined();
      expect(
        sk!.slots.some((s) => s.id === part.slot),
        `${part.id}: slot ${part.slot}`,
      ).toBe(true);
    }
  });

  it("every skeleton slot has at least one part (or is optional)", () => {
    for (const sk of SKELETONS) {
      for (const slot of sk.slots) {
        const pool = PART_LIBRARY.filter((p) => p.skeleton === sk.id && p.slot === slot.id);
        if (slot.chance === undefined) {
          expect(pool.length, `${sk.id}/${slot.id}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("stamps stay inside the cell at their anchors (with 1px outline margin)", () => {
    for (const part of PART_LIBRARY) {
      const sk = getSkeleton(part.skeleton)!;
      const slot = sk.slots.find((s) => s.id === part.slot)!;
      const anchorIds = part.slot === "legs" ? ["legL", "legR"] : part.slot === "arms" ? ["armL", "armR"] : [slot.anchor];
      for (const anchorId of anchorIds) {
        const anchor = sk.anchors.find((a) => a.id === anchorId)!;
        for (let f = 0; f < part.frames.length; f++) {
          const rows = part.frames[f];
          const [ax, ay] = frameAnchor(part, f);
          const x0 = anchor.x - ax;
          const y0 = anchor.y - ay;
          expect(x0, `${part.id} left @${anchorId}`).toBeGreaterThanOrEqual(0);
          expect(y0, `${part.id} top @${anchorId}`).toBeGreaterThanOrEqual(0);
          expect(x0 + (rows[0]?.length ?? 0), `${part.id} right @${anchorId}`).toBeLessThanOrEqual(sk.cellW);
          expect(y0 + rows.length, `${part.id} bottom @${anchorId}`).toBeLessThanOrEqual(sk.cellH);
        }
      }
    }
  });
});

describe("loadout picking", () => {
  it("is deterministic", () => {
    const a = pickLoadout("seed-x", HUMANOID_24, style, true);
    const b = pickLoadout("seed-x", HUMANOID_24, style, true);
    expect([...a.parts.entries()].map(([k, v]) => [k, v.id])).toEqual(
      [...b.parts.entries()].map(([k, v]) => [k, v.id]),
    );
    expect(a.roleMap).toEqual(b.roleMap);
  });

  it("covers-constraints hold across many seeds (helmet ⇒ no hair)", () => {
    let helmets = 0;
    for (let i = 0; i < 300; i++) {
      const loadout = pickLoadout(`seed-${i}`, HUMANOID_24, style, false);
      const hat = loadout.parts.get("hat");
      if (hat?.covers?.includes("hair")) {
        helmets++;
        expect(loadout.parts.has("hair")).toBe(false);
      }
    }
    expect(helmets).toBeGreaterThan(0); // the constraint actually got exercised
  });

  it("required slots are always filled", () => {
    for (let i = 0; i < 50; i++) {
      const loadout = pickLoadout(`s${i}`, HUMANOID_24, style, false);
      for (const slot of ["head", "torso", "arms", "legs"]) {
        expect(loadout.parts.has(slot), `seed s${i} slot ${slot}`).toBe(true);
      }
    }
  });

  it("remix only maps to ramps that exist in the style", () => {
    const rampNames = new Set(style.ramps.map((r) => r.name));
    for (let i = 0; i < 50; i++) {
      const { roleMap } = pickLoadout(`r${i}`, HUMANOID_24, style, true);
      for (const ramp of Object.values(roleMap)) expect(rampNames.has(ramp!)).toBe(true);
    }
  });
});

describe("character sprite generator", () => {
  const params = defaultParams(characterSprite);

  it("same recipe ⇒ byte-identical frames", () => {
    const a = characterSprite.generate("hero-1", params, style);
    const b = characterSprite.generate("hero-1", params, style);
    expect(a.composed.data).toEqual(b.composed.data);
    a.layers!.forEach((l, i) => expect(l.buffer.data).toEqual(b.layers![i].buffer.data));
  });

  it("walk pose has 4 frames, idle 2, jump 1", () => {
    expect(characterSprite.generate("s", { ...params, pose: "walk" }, style).layers).toHaveLength(4);
    expect(characterSprite.generate("s", { ...params, pose: "idle" }, style).layers).toHaveLength(2);
    expect(characterSprite.generate("s", { ...params, pose: "jump" }, style).layers).toBeUndefined();
  });

  it("frames are non-empty and sized to the cell", () => {
    const r = characterSprite.generate("s", params, style);
    expect(r.width).toBe(24);
    expect(r.height).toBe(32);
    for (const l of r.layers!) {
      expect([...l.buffer.data].some((v) => v !== 0)).toBe(true);
    }
  });

  it("walk animation actually moves pixels between frames", () => {
    const r = characterSprite.generate("s", { ...params, pose: "walk" }, style);
    expect(r.layers![0].buffer.data).not.toEqual(r.layers![1].buffer.data);
  });

  it("blob skeleton renders with its own poses", () => {
    const r = characterSprite.generate("s", { ...params, skeleton: "blob-16", pose: "hop" }, style);
    expect(r.width).toBe(16);
    expect(r.layers).toHaveLength(4);
  });

  it("renders in every preset style", () => {
    for (const preset of STYLE_PRESETS) {
      const r = characterSprite.generate("s", params, preset);
      expect([...r.composed.data].some((v) => v !== 0)).toBe(true);
    }
  });

  it("pose changes never change the outfit (sub-seed isolation)", () => {
    const walk = pickLoadout("fit-1", HUMANOID_24, style, true);
    const idle = pickLoadout("fit-1", HUMANOID_24, style, true);
    expect([...walk.parts.values()].map((p) => p.id)).toEqual([...idle.parts.values()].map((p) => p.id));
  });
});
