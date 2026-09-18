import type { Facing } from "../facing";
import type { CycleSpec, LimbKey, Vec } from "../rig";

/**
 * Eight-frame run, four keys per stride (Pedro Medeiros): FLIGHT (both feet
 * off the ground, body highest, front knee driving, arms alternate with the
 * legs) → FALL (widest — front leg reaching, trailing leg open behind) →
 * CONTACT (front leg straight, foot strikes, body drops) → RECOVER (lowest and
 * thinnest — stance knee bent, swing leg folding under the body). The table
 * authors the LEFT leg and LEFT arm for a whole stride; the right limbs are the
 * same track four frames later (expandCycle).
 *
 * Leg ends are ankle offsets from the neutral ankle in GROUND space, so the
 * root bob never drags a planted foot. Side view: [forward, down]; front/back:
 * [outward, down] where a lifted foot is drawn higher and the leg is
 * foreshortened (`reach` < 1) so the knee kicks out on screen.
 */
interface Key { end: Vec; reach: number | "fit"; foot: LimbKey["foot"] }
interface Arm { end: Vec; reach: number; z: "near" | "far" }

export function runCycle(facing: Facing): CycleSpec {
  const side = facing === "side", back = facing === "back";
  //                       flight-L        fall-L          contact-L       recover-L
  //                       flight-R        fall-R          contact-R       recover-R   (left limb trailing)
  const legs: Key[] = side
    ? [{ end: [5, -6], reach: 1, foot: "lift" }, { end: [8, -3], reach: 1, foot: "lift" },
      { end: [7, 0], reach: 1, foot: "heel" }, { end: [1, 0], reach: 1, foot: "flat" },
      { end: [-6, -7], reach: 1, foot: "lift" }, { end: [-8, -4], reach: 1, foot: "lift" },
      { end: [-4, -9], reach: 1, foot: "lift" }, { end: [-2, -5], reach: 1, foot: "lift" }]
    : back
    // Seen from behind the heel kick is what shows: the trailing foot (4–6)
    // rises toward the camera with its sole out; the driving knee is hidden.
    ? [{ end: [0, -5], reach: 0.82, foot: "lift" }, { end: [1, -3], reach: 0.9, foot: "lift" },
      { end: [1, 0], reach: "fit", foot: "plant" }, { end: [0, 0], reach: 0.85, foot: "plant" },
      { end: [1, -7], reach: 0.75, foot: "sole" }, { end: [1, -5], reach: 0.8, foot: "sole" },
      { end: [0, -6], reach: 0.65, foot: "sole" }, { end: [-1, -4], reach: 0.72, foot: "sole" }]
    // Front: the driving knee (0) is the star — highest foot, knee kicked out;
    // the reaching foot (1) drops toward the camera; planted legs stay straight.
    : [{ end: [1, -7], reach: 0.75, foot: "lift" }, { end: [1, -2], reach: 0.9, foot: "lift" },
      { end: [1, 0], reach: "fit", foot: "plant" }, { end: [0, 0], reach: 0.85, foot: "plant" },
      { end: [1, -4], reach: 0.9, foot: "lift" }, { end: [1, -4], reach: 0.8, foot: "lift" },
      { end: [0, -5], reach: 0.7, foot: "lift" }, { end: [-1, -4], reach: 0.72, foot: "lift" }];
  // Same-side arm: back while its leg is forward (0–3), pumping forward while
  // the leg trails (4–7). Elbows stay bent; the forward hand crosses the chest
  // (front/back: elbow out, forearm across — Slynyrd's top-down run).
  const arms: Arm[] = side
    ? [{ end: [-4, 9], reach: 1, z: "far" }, { end: [-6, 8], reach: 1, z: "far" },
      { end: [-6, 8], reach: 1, z: "far" }, { end: [0, 10], reach: 1, z: "far" },
      { end: [5, 6], reach: 1, z: "near" }, { end: [6, 5], reach: 1, z: "near" },
      { end: [6, 5], reach: 1, z: "near" }, { end: [3, 8], reach: 1, z: "near" }]
    : [{ end: [2, 12], reach: 0.9, z: "far" }, { end: [2, 13], reach: 0.95, z: "far" },
      { end: [2, 13], reach: 0.95, z: "far" }, { end: [2, 11], reach: 0.85, z: "far" },
      { end: [-4, 5], reach: 0.75, z: "near" }, { end: [-5, 4], reach: 0.75, z: "near" },
      { end: [-5, 4], reach: 0.75, z: "near" }, { end: [-2, 7], reach: 0.7, z: "near" }];
  const leg: LimbKey[] = legs.map(({ end, reach, foot }, i) => ({ end, reach, bend: side ? "fwd" : "out",
    foot,
    z: (i < 4) !== back ? "near" : "far",
  }));
  const arm: LimbKey[] = arms.map(({ end, reach, z }) => ({ end, reach, bend: side ? "back" : "out",
    z: back ? (z === "near" ? "far" : "near") : z,
  }));
  return {
    ids: ["flight-L", "fall-L", "contact-L", "recover-L", "flight-R", "fall-R", "contact-R", "recover-R"],
    labels: ["Left knee drives · both feet airborne · highest", "Left leg reaches · trailing leg open · widest",
      "Left foot strikes · leg straight · weight drops", "Left stance knee bends · right leg folds under · lowest",
      "Right knee drives · both feet airborne · highest", "Right leg reaches · trailing leg open · widest",
      "Right foot strikes · leg straight · weight drops", "Right stance knee bends · left leg folds under · lowest"],
    ms: 80, root: [-2, 0, 2, 3, -2, 0, 2, 3],
    chest: Array.from({ length: 8 }, () => side ? [2, 0] : [0, 0]), leg, arm,
  };
}
