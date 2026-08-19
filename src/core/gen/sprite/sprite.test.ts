import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, paletteOf, roleIndexer } from "../../style/profile";
import { defaultParams, resolveSchema, type GenParams } from "../types";
import { characterSprite, pickLoadout } from "./index";
import { PART_LIBRARY, partsFor } from "./library";
import { frameAnchor, stampToBuffer, viewOf } from "./parts";
import { FACINGS, getSkeleton, HUMANOID_24, SKELETONS, type Facing } from "./skeleton";

const style = STYLE_PRESETS[0];

const POSES_OF = (skeleton: string, facing: Facing): string[] =>
  getSkeleton(skeleton)!.views[facing]!.poses.map((p) => p.id);

/**
 * `defaultParams` uses its argument only to resolve the dynamic schema — the
 * values it returns are always the spec defaults, so `skeleton` comes back as
 * humanoid-24 no matter what was passed in. Re-apply it explicitly.
 */
const recipe = (skeleton: string, extra: GenParams = {}): GenParams => ({
  ...defaultParams(characterSprite, { skeleton }),
  skeleton,
  ...extra,
});

/**
 * Renders a recipe and asserts every frame is a single 8-connected silhouette.
 * A limb, a weapon or a whole torso that has come adrift shows up here as a
 * second island.
 */
function expectOneIsland(params: GenParams, seed: string, tag: string): void {
  const r = characterSprite.generate(seed, params, style);
  r.layers!.forEach((layer, fi) => {
    const buf = layer.buffer;
    const start = buf.data.findIndex((v) => v !== 0);
    expect(start, `${tag} f${fi}: empty frame`).toBeGreaterThanOrEqual(0);
    const seen = new Uint8Array(buf.data.length);
    const stack = [start];
    seen[start] = 1;
    let reached = 0;
    while (stack.length) {
      const p = stack.pop()!;
      reached++;
      const px = p % buf.width;
      const py = (p / buf.width) | 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx;
          const ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= buf.width || ny >= buf.height) continue;
          const n = ny * buf.width + nx;
          if (seen[n] || buf.data[n] === 0) continue;
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    const total = buf.data.reduce<number>((n, v) => n + (v !== 0 ? 1 : 0), 0);
    expect(reached, `${tag} f${fi}: ${total - reached} floating px`).toBe(total);
  });
}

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

describe("weapons are never broken", () => {
  // Brody's explicit complaint. Each of these locks in one failure mode we
  // actually shipped: weapon buried behind the hand, weapon left behind by a
  // swinging arm, weapon over the face, weapon clipped by the cell edge.

  const ITEMS = partsFor("humanoid-24", "item").map((p) => p.id);

  it("there is more than one weapon to check", () => {
    expect(ITEMS.length).toBeGreaterThan(1);
  });

  it("a held weapon is drawn under the head, so it can never cover the face", () => {
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        const view = sk.views[facing];
        if (!view) continue;
        const item = view.anchors.find((a) => a.id === "item");
        const head = view.anchors.find((a) => a.id === "head");
        if (!item || !head) continue;
        expect(item.z, `${sk.id}/${facing}: item z ${item.z} vs head z ${head.z}`).toBeLessThan(
          head.z,
        );
      }
    }
  });

  it("a held weapon is never sandwiched between the torso and the near arm", () => {
    // LPC's rule (z_positions.csv): weapons render either fully in front of the
    // body or fully behind it. Sandwiching is what hid the blade behind the arm.
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        const view = sk.views[facing];
        if (!view) continue;
        const z = (id: string) => view.anchors.find((a) => a.id === id)?.z;
        const item = z("item");
        const torso = z("torso");
        const nearArm = z("armR");
        if (item === undefined || torso === undefined || nearArm === undefined) continue;
        const sandwiched = item > torso && item < nearArm;
        expect(sandwiched, `${sk.id}/${facing}: item z ${item} between torso and arm`).toBe(false);
      }
    }
  });

  it("the grip tracks the swinging arm through every pose frame", () => {
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        const view = sk.views[facing];
        if (!view || !view.anchors.some((a) => a.id === "item")) continue;
        for (const pose of view.poses) {
          pose.frames.forEach((frame, i) => {
            const armDx = frame.overrides.armR?.dx ?? 0;
            const itemDx = frame.overrides.item?.dx ?? 0;
            expect(itemDx, `${sk.id}/${facing}/${pose.id} f${i}: grip drifts off the hand`).toBe(
              armDx,
            );
          });
        }
      }
    }
  });

  it("no part is clipped by the cell edge in any pose frame", () => {
    // The plain bounds test ignores pose offsets; a weapon can sit inside the
    // cell at rest and still get sliced off mid-stride.
    for (const part of PART_LIBRARY) {
      const sk = getSkeleton(part.skeleton)!;
      const slot = sk.slots.find((s) => s.id === part.slot)!;
      const anchorIds =
        part.slot === "legs" ? ["legL", "legR"] : part.slot === "arms" ? ["armL", "armR"] : [slot.anchor];
      for (const facing of FACINGS) {
        const view = sk.views[facing];
        const pv = viewOf(part, facing);
        if (!view || !pv) continue;
        for (const pose of view.poses) {
          pose.frames.forEach((frame, fi) => {
            for (const anchorId of anchorIds) {
              const anchor = view.anchors.find((a) => a.id === anchorId);
              if (!anchor) continue;
              const ov = frame.overrides[anchorId] ?? {};
              if (ov.hidden) return;
              const variant = Math.min(ov.variant ?? 0, pv.frames.length - 1);
              const rows = pv.frames[variant];
              const [ax, ay] = frameAnchor(pv, variant);
              const x0 = anchor.x - ax + (ov.dx ?? 0);
              const y0 = anchor.y - ay + (ov.dy ?? 0);
              const tag = `${part.id}/${facing}/${pose.id} f${fi} @${anchorId}`;
              expect(x0, `${tag} left`).toBeGreaterThanOrEqual(0);
              expect(y0, `${tag} top`).toBeGreaterThanOrEqual(0);
              expect(x0 + rows[0].length, `${tag} right`).toBeLessThanOrEqual(sk.cellW);
              expect(y0 + rows.length, `${tag} bottom`).toBeLessThanOrEqual(sk.cellH);
            }
          });
        }
      }
    }
  });

  it("nothing floats: every armed sprite is one connected silhouette", () => {
    for (const item of ITEMS) {
      for (const facing of FACINGS) {
        for (const pose of POSES_OF("humanoid-24", facing)) {
          expectOneIsland(
            { ...defaultParams(characterSprite), facing, pose, "slot:item": item },
            "float-check",
            `${item}/${facing}/${pose}`,
          );
        }
      }
    }
  });

  it("nothing floats for ANY torso + legs combination, in any pose frame", () => {
    // This is the test that should have caught the v2 waist gap and didn't.
    // The old version pinned one seed, "float-check", which happens to roll
    // torso-robe — the single 11-row torso, and the only one long enough to
    // still reach the legs after the torso-only bob. Every other torso shipped
    // visibly broken while the suite stayed green. Enumerate instead of
    // sampling: a guard test that depends on an RNG draw is not a guard.
    const torsos = partsFor("humanoid-24", "torso").map((p) => p.id);
    const legs = partsFor("humanoid-24", "legs").map((p) => p.id);
    expect(torsos.length).toBeGreaterThan(1);
    expect(legs.length).toBeGreaterThan(1);
    for (const torso of torsos) {
      for (const leg of legs) {
        for (const facing of FACINGS) {
          for (const pose of POSES_OF("humanoid-24", facing)) {
            expectOneIsland(
              {
                ...defaultParams(characterSprite),
                facing,
                pose,
                "slot:torso": torso,
                "slot:legs": leg,
              },
              "connectivity",
              `${torso}+${leg}/${facing}/${pose}`,
            );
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
    expect(characterSprite.generate("s", { ...params, pose: "jump" }, style).layers).toHaveLength(1);
    expect(
      characterSprite.generate("s", { ...params, facing: "overhead", pose: "walk" }, style).layers,
    ).toHaveLength(4);
    expect(characterSprite.generate("s", { ...params, facing: "side", pose: "walk" }, style).layers).toHaveLength(4);
  });

  it("layers are always present, even for a single-frame pose", () => {
    // The frame chips and the sheet export key off `layers`; a generator whose
    // output shape changes with the pose is a trap for every consumer.
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        for (const pose of sk.views[facing]!.poses) {
          const tag = `${sk.id}/${facing}/${pose.id}`;
          const r = characterSprite.generate("s", recipe(sk.id, { facing, pose: pose.id }), style);
          expect(r.layers, tag).toBeDefined();
          expect(r.layers!.length, tag).toBe(pose.frames.length);
        }
      }
    }
  });

  it("every frame of every pose is distinct — no cycle pads itself with duplicates", () => {
    // v2 shipped `{ overrides: bob(-1, ABOVE_LEGS) }` twice in each 4-frame walk,
    // so frames 2 and 4 were byte-identical. Comparing only frames 0 and 1 (as
    // the old test did) can never catch that.
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        for (const pose of sk.views[facing]!.poses) {
          const r = characterSprite.generate(
            "anim-check",
            recipe(sk.id, { facing, pose: pose.id }),
            style,
          );
          const seen = new Map<string, number>();
          r.layers!.forEach((l, i) => {
            const key = l.buffer.data.join(",");
            const prev = seen.get(key);
            expect(
              prev,
              `${sk.id}/${facing}/${pose.id}: frame ${i + 1} is identical to frame ${prev! + 1}`,
            ).toBeUndefined();
            seen.set(key, i);
          });
        }
      }
    }
  });

  it("every pose the schema offers actually exists in the view it is offered for", () => {
    for (const sk of SKELETONS) {
      for (const facing of FACINGS) {
        const specs = resolveSchema(characterSprite, { skeleton: sk.id, facing });
        const offered = specs.find((s) => s.key === "pose")!.options!.map((o) => o.value);
        const real = sk.views[facing]!.poses.map((p) => p.id);
        expect(offered.sort(), `${sk.id}/${facing}`).toEqual([...real].sort());
      }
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
