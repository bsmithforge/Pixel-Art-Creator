import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../../pixelbuffer";
import {
  BODY_JOINTS,
  BODY_PLANS,
  bodyLayers,
  validateBodyPlan,
  type BodyPlan,
  type BodyPose,
} from "./body";
import { BOB_TRACKS, RIG_ANIMATION_IDS, neutralRig, rigAnimation } from "./rig";
import { FACINGS, type Facing } from "./skeleton";

const EXPECTED_FRAMES = {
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

function compositeMasks(plan: BodyPlan, pose: BodyPose, facing: Facing): PixelBuffer {
  return PixelBuffer.composite(
    bodyLayers(plan, facing, pose).map((layer) => layer.mask),
    plan.cellW,
    plan.cellH,
  );
}

function expectOneIsland(buf: PixelBuffer, tag: string): void {
  const start = buf.data.findIndex((v) => v !== 0);
  expect(start, `${tag}: empty`).toBeGreaterThanOrEqual(0);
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
  const total = buf.data.reduce<number>((n, v) => n + (v !== 0 ? 1 : 0), 0);
  expect(reached, `${tag}: ${total - reached} floating px`).toBe(total);
}

describe("body plans", () => {
  it("resolve to valid whole-pixel proportions", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      expect(validateBodyPlan(plan), plan.id).toEqual([]);
      expect(Number.isInteger(plan.figureH)).toBe(true);
      expect(Number.isInteger(plan.headH)).toBe(true);
      expect(Number.isInteger(plan.shoulderW)).toBe(true);
    }
  });

  it("keeps the selected 2.5-head and 5-head bands after quantisation", () => {
    expect(BODY_PLANS["chibi-24"].figureH / BODY_PLANS["chibi-24"].headH).toBeCloseTo(2.5, 1);
    expect(BODY_PLANS["heroic-32"].figureH / BODY_PLANS["heroic-32"].headH).toBeCloseTo(5, 1);
  });

  it("draws one connected neutral body in every plan and facing", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        expectOneIsland(compositeMasks(plan, neutralRig(plan, facing), facing), `${plan.id}/${facing}`);
      }
    }
  });
});

describe("joint rig", () => {
  it("places every neutral joint on an integer pixel inside the cell", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        const pose = neutralRig(plan, facing);
        for (const joint of BODY_JOINTS) {
          const point = pose[joint];
          expect(Number.isInteger(point.x), `${plan.id}/${facing}/${joint}.x`).toBe(true);
          expect(Number.isInteger(point.y), `${plan.id}/${facing}/${joint}.y`).toBe(true);
          expect(Number.isInteger(point.z), `${plan.id}/${facing}/${joint}.z`).toBe(true);
          expect(point.x, `${plan.id}/${facing}/${joint}.x`).toBeGreaterThanOrEqual(0);
          expect(point.x, `${plan.id}/${facing}/${joint}.x`).toBeLessThan(plan.cellW);
          expect(point.y, `${plan.id}/${facing}/${joint}.y`).toBeGreaterThanOrEqual(0);
          expect(point.y, `${plan.id}/${facing}/${joint}.y`).toBeLessThan(plan.cellH);
        }
      }
    }
  });

  it("publishes the intended frame count for every animation", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const id of RIG_ANIMATION_IDS) {
          expect(rigAnimation(plan, facing, id).frames, `${plan.id}/${facing}/${id}`).toHaveLength(
            EXPECTED_FRAMES[id],
          );
        }
      }
    }
  });

  it("keeps every animated joint integer and in-cell", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const id of RIG_ANIMATION_IDS) {
          const animation = rigAnimation(plan, facing, id);
          animation.frames.forEach((frame, fi) => {
            for (const joint of BODY_JOINTS) {
              const point = frame.pose[joint];
              const tag = `${plan.id}/${facing}/${id}/f${fi}/${joint}`;
              expect(Number.isInteger(point.x), `${tag}.x integer`).toBe(true);
              expect(Number.isInteger(point.y), `${tag}.y integer`).toBe(true);
              expect(point.x, `${tag}.x left`).toBeGreaterThanOrEqual(0);
              expect(point.x, `${tag}.x right`).toBeLessThan(plan.cellW);
              expect(point.y, `${tag}.y top`).toBeGreaterThanOrEqual(0);
              expect(point.y, `${tag}.y bottom`).toBeLessThan(plan.cellH);
            }
          });
        }
      }
    }
  });

  it("keeps the rasterized body connected through locomotion", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const id of ["walk", "run", "jump", "climb"] as const) {
          rigAnimation(plan, facing, id).frames.forEach((frame, fi) => {
            expectOneIsland(
              compositeMasks(plan, frame.pose, facing),
              `${plan.id}/${facing}/${id}/f${fi}`,
            );
          });
        }
      }
    }
  });

  it("uses contact/down/passing/up key poses and excludes stand from the walk loop", () => {
    const walk = rigAnimation(BODY_PLANS["chibi-24"], "side", "walk");
    expect(walk.loopFrom).toBe(1);
    expect(walk.frames.map((f) => f.key)).toEqual([
      "idle",
      "contact",
      "down",
      "passing",
      "up",
      "contact",
      "down",
      "passing",
      "up",
    ]);
  });

  it("stores explicit asymmetric bob tracks rather than a sampled sine", () => {
    expect(BOB_TRACKS.chibi.walk8.pelvis).toEqual([1, 1, -1, 0, 1, 1, -1, 0]);
    expect(BOB_TRACKS.heroic.walk8.head).not.toEqual(BOB_TRACKS.heroic.walk8.pelvis);
  });

  it("anchors melee weapons to the hand and emits a two-tone slash smear only during the strike", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const id of ["thrust", "slash"] as const) {
          const animation = rigAnimation(plan, facing, id);
          for (const frame of animation.frames) expect(frame.weapon!.grip).toEqual(frame.pose.handR);
        }
        const slash = rigAnimation(plan, facing, "slash");
        expect(slash.frames.map((f) => f.hold)).toEqual([2, 1, 1, 1, 2, 1]);
        expect(slash.frames.map((f) => f.key)).toEqual([
          "windup",
          "strike",
          "strike",
          "strike",
          "followThrough",
          "recovery",
        ]);
        expect(slash.frames.filter((f) => f.smear)).toHaveLength(3);
        for (const frame of slash.frames.filter((f) => f.smear)) expect(frame.smear!.shades).toBe(2);
      }
    }
  });

  it("keeps every authored weapon and smear endpoint inside its export cell", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const id of ["thrust", "slash", "shoot"] as const) {
          const animation = rigAnimation(plan, facing, id);
          animation.frames.forEach((frame, index) => {
            for (const [label, point] of [
              ["grip", frame.weapon?.grip],
              ["tip", frame.weapon?.tip],
              ["smear.from", frame.smear?.from],
              ["smear.to", frame.smear?.to],
            ] as const) {
              if (!point) continue;
              const tag = `${plan.id}/${facing}/${id}/f${index}/${label}`;
              expect(point.x, `${tag}.x`).toBeGreaterThanOrEqual(0);
              expect(point.x, `${tag}.x`).toBeLessThan(plan.cellW);
              expect(point.y, `${tag}.y`).toBeGreaterThanOrEqual(0);
              expect(point.y, `${tag}.y`).toBeLessThan(plan.cellH);
            }
          });
        }
      }
    }
  });

  it("releases the bow on LPC-compatible frame 10", () => {
    const shoot = rigAnimation(BODY_PLANS["heroic-32"], "side", "shoot");
    expect(shoot.frames.findIndex((f) => f.event === "release")).toBe(9);
  });
});
