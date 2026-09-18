import type { Facing } from "../facing";
import type { LimbKey, PoseSpec } from "../rig";

export function idlePoses(facing: Facing): PoseSpec[] {
  return ["rest", "sink", "low", "rise"].map((id, i) => {
    const low = i === 1 || i === 2;
    const leg: LimbKey = { end: [0, 0], foot: facing === "side" ? "flat" : "plant" };
    const arm: LimbKey = { end: [0, low ? 11 : 12] };
    return { id, label: ["Rest · standing height", "Knees soften · arms open", "Low hold · head settles", "Body rises · head follows"][i],
      ms: i % 2 === 0 ? 400 : 200, root: [0, low ? 1 : 0], head: [0, i >= 2 ? 1 : 0],
      legL: { ...leg, z: "near" }, legR: { ...leg, z: facing === "side" ? "far" : "near" },
      armL: { ...arm, z: "near" }, armR: { ...arm, z: facing === "side" ? "far" : "near" },
    };
  });
}
