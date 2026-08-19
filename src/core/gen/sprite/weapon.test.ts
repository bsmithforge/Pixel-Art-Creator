import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../../pixelbuffer";
import { BODY_PLANS, type BodyPlan, type Point3, type RasterLayer } from "./body";
import { rigAnimation, type WeaponVector } from "./rig";
import { FACINGS } from "./skeleton";
import { fitWeaponVector, weaponLayers, WEAPON_SPECS, type WeaponId } from "./weapon";

function composite(plan: BodyPlan, layers: RasterLayer[]): PixelBuffer {
  return PixelBuffer.composite(layers.map((layer) => layer.mask), plan.cellW, plan.cellH);
}

function expectOneIsland(buffer: PixelBuffer, tag: string): void {
  const start = buffer.data.findIndex((value) => value !== 0);
  expect(start, `${tag}: empty`).toBeGreaterThanOrEqual(0);
  const seen = new Uint8Array(buffer.data.length);
  const stack = [start];
  seen[start] = 1;
  let reached = 0;
  while (stack.length) {
    const at = stack.pop()!;
    reached++;
    const x = at % buffer.width;
    const y = (at / buffer.width) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!buffer.inBounds(nx, ny)) continue;
        const next = ny * buffer.width + nx;
        if (seen[next] || buffer.data[next] === 0) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
  }
  const total = buffer.data.reduce<number>((sum, value) => sum + (value !== 0 ? 1 : 0), 0);
  expect(reached, `${tag}: ${total - reached} detached px`).toBe(total);
}

function onBorder(buffer: PixelBuffer): boolean {
  for (let x = 0; x < buffer.width; x++) {
    if (buffer.get(x, 0) || buffer.get(x, buffer.height - 1)) return true;
  }
  for (let y = 0; y < buffer.height; y++) {
    if (buffer.get(0, y) || buffer.get(buffer.width - 1, y)) return true;
  }
  return false;
}

describe("weapon construction data", () => {
  it("keeps the range and mass hierarchy explicit at both scales", () => {
    for (const band of ["chibi", "heroic"] as const) {
      expect(WEAPON_SPECS.spear[band].restLength).toBeGreaterThan(WEAPON_SPECS.sword[band].restLength);
      expect(WEAPON_SPECS.staff[band].restLength).toBeGreaterThan(WEAPON_SPECS.sword[band].restLength);
      expect(WEAPON_SPECS.bow[band].bowHalfSpan).toBeGreaterThanOrEqual(4);
      for (const spec of Object.values(WEAPON_SPECS)) {
        expect(spec[band].thickness, `${spec.id}/${band}`).toBeGreaterThanOrEqual(1);
        expect(spec[band].restLength, `${spec.id}/${band}`).toBeGreaterThan(spec[band].buttLength);
      }
    }
  });

  it("shortens out-of-cell vectors without changing their intended direction", () => {
    const plan = BODY_PLANS["heroic-32"];
    const grip: Point3 = { x: 16, y: 24, z: 1 };
    for (const tip of [
      { x: 50, y: 36, z: 1 },
      { x: -20, y: 8, z: 1 },
      { x: 28, y: -30, z: 1 },
      { x: 6, y: 80, z: 1 },
    ]) {
      const source: WeaponVector = { grip, tip };
      const fitted = fitWeaponVector(plan, source, 2);
      expect(fitted.tip.x).toBeGreaterThanOrEqual(2);
      expect(fitted.tip.x).toBeLessThan(plan.cellW - 2);
      expect(fitted.tip.y).toBeGreaterThanOrEqual(2);
      expect(fitted.tip.y).toBeLessThan(plan.cellH - 2);
      const a = [tip.x - grip.x, tip.y - grip.y];
      const b = [fitted.tip.x - grip.x, fitted.tip.y - grip.y];
      const cosine = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b));
      expect(cosine).toBeGreaterThan(0.99);
    }
  });
});

describe("weapon raster and animation contracts", () => {
  const CASES: readonly [WeaponId, "slash" | "thrust" | "shoot", number][] = [
    ["sword", "slash", 3],
    ["spear", "thrust", 5],
    ["staff", "slash", 3],
    ["bow", "shoot", 8],
  ];

  it("keeps every compatible action connected to its grip and away from cell clipping", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        for (const [item, animationId, frameIndex] of CASES) {
          const frame = rigAnimation(plan, facing, animationId).frames[frameIndex];
          const layers = weaponLayers(plan, facing, frame, item);
          const mask = composite(plan, layers);
          const tag = `${plan.id}/${facing}/${item}/${animationId}/f${frameIndex}`;
          expect(layers.every((layer) => layer.mask.data.some((value) => value !== 0)), tag).toBe(true);
          expect(mask.get(frame.weapon!.grip.x, frame.weapon!.grip.y), `${tag}: grip`).not.toBe(0);
          expect(onBorder(mask), `${tag}: touches export edge`).toBe(false);
          expectOneIsland(mask, tag);
        }
      }
    }
  });

  it("renders a two-tone angular smear only on slash strike frames", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      const slash = rigAnimation(plan, "side", "slash");
      slash.frames.forEach((frame, index) => {
        const smear = weaponLayers(plan, "side", frame, "sword").filter((layer) => layer.name.startsWith("weapon-smear"));
        if (index >= 1 && index <= 3) {
          expect(smear.map((layer) => layer.name)).toEqual(["weapon-smear-outer", "weapon-smear-core"]);
          expect(new Set(smear.map((layer) => layer.tone)).size).toBe(2);
        } else expect(smear).toHaveLength(0);
      });
    }
  });

  it("uses the draw hand as the bow-string nock, then removes the arrow on release", () => {
    for (const plan of Object.values(BODY_PLANS)) {
      for (const facing of FACINGS) {
        const shoot = rigAnimation(plan, facing, "shoot");
        const aimed = shoot.frames[8];
        const aimLayers = weaponLayers(plan, facing, aimed, "bow");
        const string = aimLayers.find((layer) => layer.name === "bow-string")!;
        expect(string.mask.get(aimed.pose.handR.x, aimed.pose.handR.y), `${plan.id}/${facing}: nock`).not.toBe(0);
        expect(aimLayers.some((layer) => layer.name === "arrow-shaft")).toBe(true);

        const released = weaponLayers(plan, facing, shoot.frames[9], "bow");
        expect(released.some((layer) => layer.name.startsWith("arrow-"))).toBe(false);
      }
    }
  });

  it("renders handles below the gripping hand instead of painting over it", () => {
    const plan = BODY_PLANS["heroic-32"];
    const frame = rigAnimation(plan, "side", "slash").frames[3];
    const layers = weaponLayers(plan, "side", frame, "sword");
    expect(Math.max(...layers.map((layer) => layer.depth))).toBeLessThan(46);
  });

  it("does not force incompatible weapons through another weapon's action geometry", () => {
    const plan = BODY_PLANS["heroic-32"];
    const slash = rigAnimation(plan, "side", "slash").frames[3];
    const bow = weaponLayers(plan, "side", slash, "bow");
    expect(bow.some((layer) => layer.name.startsWith("arrow-"))).toBe(false);
    expect(bow.some((layer) => layer.name.startsWith("weapon-smear"))).toBe(false);
  });
});
