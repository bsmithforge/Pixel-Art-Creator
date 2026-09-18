import type { Facing } from "../facing";
import type { LimbKey, PoseSpec } from "../rig";

export function idlePoses(facing: Facing): PoseSpec[] {
  return ["rest", "sink", "low", "rise"].map((id, i) => {
    const low = i === 1 || i === 2;
    // A 1px sink bends the knees TOWARD the camera in front/back, which on
    // screen is a straight leg one row shorter — never bow legs.
    const leg: LimbKey = { end: [0, 0], foot: facing === "side" ? "flat" : "plant", reach: facing === "side" ? 1 : "fit" };
    const arm: LimbKey = { end: [low ? 1 : 0, low ? 13 : 14], reach: facing === "side" ? 1 : "fit" };
    return { id, label: ["Rest · standing height", "Knees soften · arms open", "Low hold · head settles", "Body rises · head follows"][i],
      ms: i % 2 === 0 ? 400 : 200, root: [0, low ? 1 : 0], head: [0, i >= 2 ? 1 : 0],
      legL: { ...leg, z: "near" }, legR: { ...leg, z: facing === "side" ? "far" : "near" },
      armL: { ...arm, z: "near" }, armR: { ...arm, z: facing === "side" ? "far" : "near" },
    };
  });
}
