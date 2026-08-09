import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, paletteOf, roleIndexer } from "../../style/profile";
import { defaultParams } from "../types";
import { characterSprite, pickLoadout } from "./index";
import { PART_LIBRARY, partsFor } from "./library";
import { frameAnchor, stampToBuffer, viewOf } from "./parts";
import { FACINGS, getSkeleton, HUMANOID_24, SKELETONS, type Facing } from "./skeleton";

const style = STYLE_PRESETS[0];

describe("part library integrity", () => {
  const palette = paletteOf(style);
  const idx = roleIndexer(style, palette);

  it("every part supports every facing (loadouts stay facing-independent)", () => {
    for (const part of PART_LIBRARY) {
      for (const facing of FACINGS) {
        expect(viewOf(part, facing), `${part.id} missing ${facing}`).toBeDefined();
      }
    }
  });

  it("every view of every part parses cleanly in every frame", () => {
    for (const part of PART_LIBRARY) {
      for (const facing of FACINGS) {
        const view = viewOf(part, facing)!;
        for (let f = 0; f < view.frames.length; f++) {
          const buf = stampToBuffer(part, view, f, idx);
          expect(buf.width, `${part.id}/${facing}/f${f}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("every part targets an existing skeleton and slot", () => {
    for (const part of PART_LIBRARY) {
      const sk = getSkeleton(part.skeleton);
      expect(sk, `${part.id}: skeleton ${part.skeleton}`).toBeDefined();
      expect(sk!.slots.some((s) => s.id === part.slot), `${part.id}: slot ${part.slot}`).toBe(true);
    }
  });

  it("stamps stay inside the cell at their anchors, in every facing", () => {
    for (const part of PART_LIBRARY) {
      const sk = getSkeleton(part.skeleton)!;
      const slot = sk.slots.find((s) => s.id === part.slot)!;
      const anchorIds =
        part.slot === "legs" ? ["legL", "legR"] : part.slot === "arms" ? ["armL", "armR"] : [slot.anchor];
      for (const facing of FACINGS) {
        const skView = sk.views[facing];
        const pv = viewOf(part, facing);
        if (!skView || !pv) continue;
        for (const anchorId of anchorIds) {
          const anchor = skView.anchors.find((a) => a.id === anchorId);
          if (!anchor) continue;
          for (let f = 0; f < pv.frames.length; f++) {
            const rows = pv.frames[f];
            const [ax, ay] = frameAnchor(pv, f);
            const x0 = anchor.x - ax;
            const y0 = anchor.y - ay;
            const tag = `${part.id}/${facing}/f${f} @${anchorId}`;
            expect(x0, `${tag} left`).toBeGreaterThanOrEqual(0);
            expect(y0, `${tag} top`).toBeGreaterThanOrEqual(0);
            expect(x0 + (rows[0]?.length ?? 0), `${tag} right`).toBeLessThanOrEqual(sk.cellW);
            expect(y0 + rows.length, `${tag} bottom`).toBeLessThanOrEqual(sk.cellH);
          }
        }
      }
    }
  });
});

describe("loadout picking", () => {
  it("is deterministic", () => {
    const a = pickLoadout("seed-x", HUMANOID_24, style, true, "front");
    const b = pickLoadout("seed-x", HUMANOID_24, style, true, "front");
    expect([...a.parts.entries()].map(([k, v]) => [k, v.id])).toEqual(
      [...b.parts.entries()].map(([k, v]) => [k, v.id]),
    );
    expect(a.roleMap).toEqual(b.roleMap);
  });

  it("is facing-independent: the same seed wears the same outfit in every view", () => {
    const ids = (facing: Facing) =>
      [...pickLoadout("outfit-1", HUMANOID_24, style, true, facing).parts.values()].map((p) => p.id);
    const front = ids("front");
    for (const facing of FACINGS) expect(ids(facing), facing).toEqual(front);
  });

  it("covers-constraints hold across many seeds (helmet ⇒ no hair)", () => {
    let helmets = 0;
    for (let i = 0; i < 300; i++) {
      const loadout = pickLoadout(`seed-${i}`, HUMANOID_24, style, false, "front");
      const hat = loadout.parts.get("hat");
      if (hat?.covers?.includes("hair")) {
        helmets++;
        expect(loadout.parts.has("hair")).toBe(false);
      }
    }
    expect(helmets).toBeGreaterThan(0);
  });

  it("slot overrides: lock a specific part", () => {
    for (let i = 0; i < 20; i++) {
      const loadout = pickLoadout(`s${i}`, HUMANOID_24, style, false, "front", {
        "slot:item": "item-sword",
        "slot:hair": "hair-mohawk",
      });
      expect(loadout.parts.get("item")?.id).toBe("item-sword");
      expect(loadout.parts.get("hair")?.id).toBe("hair-mohawk");
    }
  });

  it("slot overrides: none removes optional slots (weapons are optional)", () => {
    for (let i = 0; i < 20; i++) {
      const loadout = pickLoadout(`s${i}`, HUMANOID_24, style, false, "front", {
        "slot:item": "none",
        "slot:hat": "none",
        "slot:hair": "none",
      });
      expect(loadout.parts.has("item")).toBe(false);
      expect(loadout.parts.has("hat")).toBe(false);
      expect(loadout.parts.has("hair")).toBe(false);
    }
  });

  it("a user-locked covered slot wins over the coverer", () => {
    // Force helmet + locked hair: hair must survive, helmet must yield.
    const loadout = pickLoadout("s1", HUMANOID_24, style, false, "front", {
      "slot:hat": "hat-helmet",
      "slot:hair": "hair-long",
    });
    expect(loadout.parts.get("hair")?.id).toBe("hair-long");
    expect(loadout.parts.has("hat")).toBe(false);
  });

  it("required slots are always filled", () => {
    for (let i = 0; i < 50; i++) {
      const loadout = pickLoadout(`s${i}`, HUMANOID_24, style, false, "front");
      for (const slot of ["head", "torso", "arms", "legs"]) {
        expect(loadout.parts.has(slot), `seed s${i} slot ${slot}`).toBe(true);
      }
    }
  });

  it("remix only maps to ramps that exist in the style", () => {
    const rampNames = new Set(style.ramps.map((r) => r.name));
    for (let i = 0; i < 50; i++) {
      const { roleMap } = pickLoadout(`r${i}`, HUMANOID_24, style, true, "front");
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

  it("renders non-empty in every facing", () => {
    for (const facing of FACINGS) {
      const r = characterSprite.generate("hero-1", { ...params, facing }, style);
      expect([...r.composed.data].some((v) => v !== 0), facing).toBe(true);
    }
  });

  it("facings actually differ", () => {
    const front = characterSprite.generate("hero-2", { ...params, facing: "front" }, style);
    const back = characterSprite.generate("hero-2", { ...params, facing: "back" }, style);
    const overhead = characterSprite.generate("hero-2", { ...params, facing: "overhead" }, style);
    expect(front.composed.data).not.toEqual(back.composed.data);
    expect(front.composed.data).not.toEqual(overhead.composed.data);
  });

  it("frame counts per pose and facing", () => {
    expect(characterSprite.generate("s", { ...params, pose: "walk" }, style).layers).toHaveLength(4);
    expect(characterSprite.generate("s", { ...params, pose: "idle" }, style).layers).toHaveLength(2);
    expect(characterSprite.generate("s", { ...params, pose: "jump" }, style).layers).toBeUndefined();
    expect(
      characterSprite.generate("s", { ...params, facing: "overhead", pose: "walk" }, style).layers,
    ).toHaveLength(2);
    expect(characterSprite.generate("s", { ...params, facing: "side", pose: "walk" }, style).layers).toHaveLength(4);
  });

  it("walk animation moves pixels between frames in every facing", () => {
    for (const facing of ["front", "side", "overhead"] as Facing[]) {
      const r = characterSprite.generate("s", { ...params, facing, pose: "walk" }, style);
      expect(r.layers![0].buffer.data, facing).not.toEqual(r.layers![1].buffer.data);
    }
  });

  it("slot params flow through: no weapon means no metal blade pixels", () => {
    const armed = characterSprite.generate("k9", { ...params, "slot:item": "item-sword", "slot:torso": "torso-tunic", "slot:legs": "legs-pants", "slot:hat": "none" }, style);
    const unarmed = characterSprite.generate("k9", { ...params, "slot:item": "none", "slot:torso": "torso-tunic", "slot:legs": "legs-pants", "slot:hat": "none" }, style);
    expect(armed.composed.data).not.toEqual(unarmed.composed.data);
  });

  it("blob skeleton renders with its own poses in any facing", () => {
    const r = characterSprite.generate("s", { ...params, skeleton: "blob-16", facing: "overhead", pose: "hop" }, style);
    expect(r.width).toBe(16);
    expect(r.layers).toHaveLength(4);
  });

  it("renders in every preset style", () => {
    for (const preset of STYLE_PRESETS) {
      const r = characterSprite.generate("s", params, preset);
      expect([...r.composed.data].some((v) => v !== 0)).toBe(true);
    }
  });

  it("dynamic schema includes slot pickers for the selected skeleton", () => {
    const humanoid = defaultParams(characterSprite, { skeleton: "humanoid-24" });
    expect(Object.keys(humanoid)).toContain("slot:item");
    expect(Object.keys(humanoid)).toContain("slot:hair");
    const blob = defaultParams(characterSprite, { skeleton: "blob-16" });
    expect(Object.keys(blob)).toContain("slot:body");
    expect(Object.keys(blob)).not.toContain("slot:item");
  });
});

describe("skeleton completeness", () => {
  it("every skeleton has all four facing views with at least one pose", () => {
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        const view = sk.views[facing];
        expect(view, `${sk.id}/${facing}`).toBeDefined();
        expect(view!.poses.length).toBeGreaterThan(0);
      }
    }
  });

  it("every required slot has at least one part", () => {
    for (const sk of SKELETONS) {
      for (const slot of sk.slots) {
        if (slot.chance === undefined) {
          expect(partsFor(sk.id, slot.id).length, `${sk.id}/${slot.id}`).toBeGreaterThan(0);
        }
      }
    }
  });
});
