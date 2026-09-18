import type { Facing } from "../facing";
import type { CycleSpec, LimbKey, Vec } from "../rig";

export function runCycle(facing: Facing): CycleSpec {
  const side = facing === "side", back = facing === "back";
  const ends: Vec[] = side
    ? [[5, -5], [7, -2], [7, 0], [1, 0], [-6, -8], [-4, -9], [0, -7], [4, -5]]
    : [[0, -5], [1, -2], [1, 0], [0, 0], [0, -7], [0, -8], [-1, -7], [-1, -5]];
  const wrists: Vec[] = side
    ? [[-5, 7], [-4, 8], [-5, 7], [-2, 9], [5, 5], [4, 6], [5, 5], [2, 8]]
    : [[0, 10], [0, 11], [0, 10], [0, 11], [-2, 6], [-2, 7], [-2, 6], [-1, 9]];
  const leg: LimbKey[] = ends.map((end, i) => ({ end, bend: side ? "fwd" : "out",
    foot: i === 2 || i === 3 ? side ? "flat" : "plant" : back ? "sole" : "lift",
    reach: 1, forward: [5, 7, 7, 1, -6, -4, 0, 4][i],
    z: i < 4 ? "near" : "far",
  }));
  return {
    ids: ["flight-L", "fall-L", "contact-L", "recover-L", "flight-R", "fall-R", "contact-R", "recover-R"],
    labels: ["Left knee forward · both feet airborne · highest", "Left leg reaches · widest stride",
      "Left foot strikes · weight drops", "Left stance bends · legs cross · lowest",
      "Right knee forward · both feet airborne · highest", "Right leg reaches · widest stride",
      "Right foot strikes · weight drops", "Right stance bends · legs cross · lowest"],
    ms: 80, root: [-2, 0, 2, 3, -2, 0, 2, 3],
    chest: Array.from({ length: 8 }, () => side ? [2, 0] : [0, 0]), leg,
    arm: wrists.map((end, i) => ({ end, forward: [-5, -4, -5, -2, 5, 4, 5, 2][i], bend: side ? "back" : "out", z: (i < 4) !== back ? "far" : "near" })),
  };
}
