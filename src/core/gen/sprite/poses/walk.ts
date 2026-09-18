import type { Facing } from "../facing";
import type { CycleSpec, LimbKey, Vec } from "../rig";

export function walkCycle(facing: Facing): CycleSpec {
  const side = facing === "side", back = facing === "back";
  const ends: Vec[] = side
    ? [[6, 0], [3, 0], [0, 0], [-3, 0], [-6, -1], [-3, -3], [1, -4], [4, -2]]
    : [[1, 0], [0, 0], [0, 0], [0, 0], [0, -1], [0, -4], [-1, -5], [0, -2]];
  const wrists: Vec[] = side
    ? [[-4, 11], [-3, 11], [0, 12], [2, 11], [4, 10], [3, 11], [0, 11], [-2, 11]]
    : [[0, 11], [0, 11], [0, 12], [0, 11], [-1, 9], [-1, 10], [0, 11], [0, 11]];
  const leg: LimbKey[] = ends.map((end, i) => ({ end, bend: side ? "fwd" : "out",
    foot: side ? (["heel", "flat", "flat", "toe", "toe", "lift", "lift", "lift"] as const)[i]
      : i < 4 ? "plant" : back ? "sole" : "lift",
    reach: 1, forward: [6, 3, 0, -3, -6, -3, 1, 4][i],
    z: i < 4 ? "near" : "far",
  }));
  const arm: LimbKey[] = wrists.map((end, i) => ({ end, bend: side ? "back" : "out",
    reach: 1, forward: [-4, -3, 0, 2, 4, 3, 0, -2][i],
    z: (i < 4) !== back ? "far" : "near",
  }));
  return {
    ids: ["contact-L", "down-L", "pass-L", "up-L", "contact-R", "down-R", "pass-R", "up-R"],
    labels: ["Left heel strikes · legs widest · arms at extremes · low", "Weight onto left foot · lowest",
      "Right leg swings past · legs together · tallest", "Right leg reaching · left heel lifting",
      "Right heel strikes · legs widest · arms at extremes · low", "Weight onto right foot · lowest",
      "Left leg swings past · legs together · tallest", "Left leg reaching · right heel lifting"],
    ms: 100, root: [1, 2, 0, 1, 1, 2, 0, 1], leg, arm,
  };
}
