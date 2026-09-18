import { describe, expect, it } from "vitest";
import { BODY_JOINTS, BODY_PLAN, bodyLayers, maskOf, unionMask, validateBodyPlan, type Point3 } from "./body";
import { FACINGS } from "./facing";
import { guidesFor, neutralRig, rigAnimation, RIG_ANIMATION_IDS, solveTwoBone, solveSpatialLimb } from "./rig";
import { expectOneIsland } from "./testUtil";

const plan = BODY_PLAN;
const distance = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y);

describe("two-bone geometry", () => {
  it("preserves both lengths, chooses the bend side and reports unreachable targets", () => {
    for (const sign of [-1, 1]) {
      const result = solveTwoBone([0, 0], [0, 10], 7, 7, sign);
      expect(Math.hypot(...result.joint)).toBeCloseTo(7);
      expect(Math.hypot(result.joint[0], result.joint[1] - 10)).toBeCloseTo(7);
      expect(Math.sign(result.joint[0])).toBe(-sign);
      expect(result.clamped).toBe(0);
    }
    expect(solveTwoBone([0, 0], [0, 20], 7, 7).clamped).toBe(6);
    expect(solveTwoBone([0, 0], [0, 0], 7, 7).joint.every(Number.isFinite)).toBe(true);
    expect(solveTwoBone([0, 0], [0, 1], 7, 3).clamped).toBe(3);
  });
});

it("spatial IK preserves actual segment lengths when the knee bends toward the camera", () => {
  const solved = solveSpatialLimb([1, 13, 4], 9, 9, [0, 0, 1]);
  expect(Math.hypot(...solved.joint)).toBeCloseTo(9);
  expect(Math.hypot(...solved.joint.map((n, i) => n - solved.end[i]))).toBeCloseTo(9);
  expect(solved.joint[2]).toBeGreaterThan(solved.end[2]);
  expect(solved.clamped).toBe(0);
});

describe("mannequin rig", () => {
  it("validates the one body and neutral landmarks", () => {
    expect(validateBodyPlan(plan)).toEqual([]);
    for (const facing of FACINGS) {
      const pose = neutralRig(plan, facing);
      expect(pose.hipL.y).toBe(25); expect(pose.kneeL.y).toBe(34);
      expect(pose.footL.y).toBe(43); expect(pose.toeL.y).toBe(45);
      expect(pose.handL.y).toBe(26);
    }
  });
  for (const facing of FACINGS) for (const id of RIG_ANIMATION_IDS) {
    it(`${facing}/${id}: integral in-cell joints, reachable fixed limbs, connected body and ground contact`, () => {
      for (const frame of rigAnimation(plan, facing, id).frames) {
        const tag = `${facing}/${id}/${frame.key}`, pose = frame.pose;
        for (const joint of BODY_JOINTS) {
          const p = pose[joint];
          expect(Number.isInteger(p.x) && Number.isInteger(p.y), `${tag}/${joint}`).toBe(true);
          expect(p.x, `${tag}/${joint}`).toBeGreaterThanOrEqual(0);
          expect(p.x, `${tag}/${joint}`).toBeLessThan(plan.cellW);
          expect(p.y, `${tag}/${joint}`).toBeGreaterThanOrEqual(0);
          expect(p.y, `${tag}/${joint}`).toBeLessThan(plan.cellH);
        }
        expect(Math.max(...pose.reachErrors), `${tag}: target clamped`).toBeLessThanOrEqual(0.5);
        for (const side of ["L", "R"] as const) for (const kind of ["arm", "leg"] as const) {
          const reach = frame.spec[`${kind}${side}`].reach ?? 1;
          const points = kind === "leg" ? [pose[`hip${side}`], pose[`knee${side}`], pose[`foot${side}`]]
            : [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`hand${side}`]];
          const depths = [0, pose.bendDepth[`${kind === "leg" ? "knee" : "elbow"}${side}`] ?? 0,
            pose.bendDepth[`${kind === "leg" ? "foot" : "hand"}${side}`] ?? 0];
          const lengths = kind === "leg" ? [plan.thighH, plan.shinH] : [plan.upperArmH, plan.forearmH];
          for (let i = 1; i < 3; i++) {
            const length = Math.hypot(distance(points[i - 1], points[i]), depths[i] - depths[i - 1]);
            expect(Math.abs(length - lengths[i - 1] * reach), `${tag}/${kind}${side}`).toBeLessThanOrEqual(1);
          }
        }
        const layers = bodyLayers(plan, facing, pose), mask = maskOf(plan);
        for (const layer of layers) unionMask(mask, layer.mask);
        expectOneIsland(mask, tag);
        for (const side of ["L", "R"] as const) {
          if (["lift", "sole"].includes(pose.feet[side])) continue;
          const foot = layers.find(l => l.name === `foot-${side}`)!.mask;
          expect([...foot.data.slice(plan.soleY * plan.cellW, (plan.soleY + 1) * plan.cellW)].some(Boolean), tag).toBe(true);
          expect(frame.spec.root[1], tag).toBeGreaterThanOrEqual(0);
        }
        expect(guidesFor(pose, plan).points).toHaveLength(BODY_JOINTS.length);
      }
    });
  }
  it("uses view-specific eyes, heel/toe rotation, soles and arm overlap", () => {
    for (const facing of FACINGS) {
      const neutral = neutralRig(plan, facing);
      const eyes = bodyLayers(plan, facing, neutral).find(l => l.name === "eyes");
      expect(eyes ? [...eyes.mask.data].filter(Boolean).length : 0).toBe(facing === "front" ? 2 : facing === "side" ? 1 : 0);
    }
    for (const facing of ["front", "back"] as const) {
      const frame = rigAnimation(plan, facing, "walk").frames[0];
      expect(frame.pose.handL.z).toBe(facing === "front" ? -1 : 1);
      expect(frame.pose.handR.z).toBe(-frame.pose.handL.z);
      expect(frame.pose.feet.R).toBe(facing === "back" ? "sole" : "lift");
    }
    const frames = rigAnimation(plan, "side", "walk").frames;
    for (const [index, heel] of [[0, true], [3, false]] as const) {
      const frame = frames[index], x = frame.pose.footL.x;
      const foot = bodyLayers(plan, "side", frame.pose).find(l => l.name === "foot-L")!.mask;
      expect(Boolean(foot.get(x - 1, plan.soleY))).toBe(heel);
      expect(Boolean(foot.get(x + 2, plan.soleY))).toBe(!heel);
    }
  });
  it("keeps the walk ground path moving backward evenly, independent of bob", () => {
    const frames = rigAnimation(plan, "side", "walk").frames;
    for (const side of ["L", "R"] as const) {
      const shift = side === "L" ? 0 : 4;
      const feet = Array.from({ length: 5 }, (_, i) => frames[(i + shift) % 8].pose[`foot${side}`]);
      for (let i = 1; i < feet.length; i++) expect(feet[i].x - feet[i - 1].x).toBe(-3);
      expect(feet.slice(0, 4).every(p => p.y === 43)).toBe(true);
    }
  });
  it("uses the same walk bob in all facings, with passing at neutral and down lowest", () => {
    for (const facing of FACINGS) {
      const frames = rigAnimation(plan, facing, "walk").frames;
      expect(frames.map(f => f.pose.pelvis.y)).toEqual([26, 27, 25, 26, 26, 27, 25, 26]);
      for (const i of [0, 4]) {
        const pose = frames[i].pose;
        // Forward swing projects up in front/back and forward in side view.
        if (facing === "side") for (const side of ["L", "R"] as const) {
          expect(Math.sign(pose[`hand${side}`].x - pose[`shoulder${side}`].x)).toBe(-Math.sign(pose[`foot${side}`].x - pose[`hip${side}`].x));
        } else {
          const stance = i === 0 ? "L" : "R", swing = i === 0 ? "R" : "L";
          expect(pose[`hand${swing}`].y).toBeLessThan(pose[`hand${stance}`].y);
        }
      }
    }
  });
  it("mirrors front/back second-half joints and swaps limb depth and attitudes", () => {
    for (const facing of ["front", "back"] as const) for (const id of ["walk", "run"] as const) {
      const frames = rigAnimation(plan, facing, id).frames;
      for (let i = 0; i < 4; i++) for (const joint of BODY_JOINTS) {
        const other = joint.endsWith("L") ? joint.slice(0, -1) + "R" : joint.endsWith("R") ? joint.slice(0, -1) + "L" : joint;
        const a = frames[i].pose[joint], b = frames[i + 4].pose[other as typeof joint];
        expect(b, `${facing}/${id}/${i}/${joint}`).toEqual({ x: 2 * plan.centerX - a.x, y: a.y, z: a.z });
      }
    }
  });
  it("flight has both feet up; jump stays pose-only and never loops", () => {
    for (const facing of FACINGS) {
      for (const frame of rigAnimation(plan, facing, "run").frames.filter(f => f.key.startsWith("flight"))) {
        expect(frame.spec.root[1]).toBe(-2);
        expect(frame.pose.toeL.y).toBeLessThan(plan.soleY);
        expect(frame.pose.toeR.y).toBeLessThan(plan.soleY);
      }
      const jump = rigAnimation(plan, facing, "jump");
      expect(jump.loop).toBe(false);
      expect(jump.frames).toHaveLength(6);
      expect(jump.frames.every(f => f.spec.root[1] >= 0)).toBe(true);
    }
  });
  it("front/back gait bends into depth and hands oppose the stepping leg", () => {
    for (const facing of ["front", "back"] as const) for (const id of ["walk", "run"] as const) {
      for (const frame of rigAnimation(plan, facing, id).frames) for (const side of ["L", "R"] as const) {
        const { pose } = frame;
        // Regresses the sideways knees/elbows which previously passed length tests.
        expect(Math.abs(pose[`knee${side}`].x - pose[`hip${side}`].x)).toBeLessThanOrEqual(1);
        expect(Math.abs(pose[`elbow${side}`].x - pose[`shoulder${side}`].x)).toBeLessThanOrEqual(1);
        if (frame.key.startsWith("contact")) {
          const forwardFoot = frame.spec[`leg${side}`].forward ?? 0;
          const forwardHand = frame.spec[`arm${side}`].forward ?? 0;
          if (forwardFoot !== 0) expect(Math.sign(forwardHand)).toBe(-Math.sign(forwardFoot));
        }
      }
    }
  });
  it("walk passing lifts the swing foot, and jump separates takeoff from landing", () => {
    for (const facing of FACINGS) {
      const walk = rigAnimation(plan, facing, "walk").frames;
      expect(walk[2].pose.footL.y).toBe(43);
      expect(walk[2].pose.footR.y).toBeLessThanOrEqual(39);
      const jump = rigAnimation(plan, facing, "jump").frames;
      expect(jump[1].pose.handL.y).toBeLessThan(jump[1].pose.head.y);
      expect(jump[2].pose.footL.y).toBeLessThan(jump[3].pose.footL.y);
      expect(jump[4].pose.pelvis.y - neutralRig(plan, facing).pelvis.y).toBeGreaterThanOrEqual(4);
    }
  });
  it("retains essential walk/run keys and total duration during reduction", () => {
    for (const facing of FACINGS) for (const id of ["walk", "run"] as const) {
      const full = rigAnimation(plan, facing, id);
      for (const count of [6, 4] as const) {
        const reduced = rigAnimation(plan, facing, id, count);
        expect(reduced.frames).toHaveLength(count);
        expect(reduced.frames.reduce((n, f) => n + f.ms, 0)).toBe(full.frames.reduce((n, f) => n + f.ms, 0));
        for (const key of id === "walk" ? ["contact-L", "pass-L", "contact-R", "pass-R"] : ["flight-L", "contact-L", "flight-R", "contact-R"]) {
          expect(reduced.frames.some(f => f.key === key)).toBe(true);
        }
      }
    }
  });
});
