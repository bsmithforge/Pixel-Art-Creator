import type { Facing } from "../facing";
import type { LimbKey, PoseSpec, Vec } from "../rig";

/** Engine-selected jump poses; translation belongs to the preview/game, not PNG cells. */
export function jumpPoses(facing: Facing): PoseSpec[] {
  const side = facing === "side";
  const hands: Vec[] = side
    ? [[-5, 9], [4, -9], [5, -5], [5, -2], [5, 8], [1, 11]]
    : [[1, 10], [3, -9], [4, -5], [4, -2], [-2, 8], [0, 11]];
  const left: Vec[] = side ? [[-2, 0], [-2, -2], [3, -6], [2, -1], [-2, 0], [0, 0]]
    : [[0, 0], [0, -2], [0, -6], [0, -1], [0, 0], [0, 0]];
  const right: Vec[] = side ? [[-2, 0], [1, -5], [-2, -4], [-1, -2], [-2, 0], [0, 0]]
    : [[0, 0], [0, -4], [0, -4], [0, -2], [0, 0], [0, 0]];
  return ["crouch", "rise", "apex", "fall", "land", "recover"].map((id, i) => {
    const air = i >= 1 && i <= 3;
    const leg = (end: Vec, far: boolean): LimbKey => ({ end, z: side && far ? "far" : "near",
      foot: air ? facing === "back" ? "sole" : "lift" : side ? "flat" : "plant" });
    const arm: LimbKey = { end: hands[i], bend: side ? "back" : "out",
      // Arms intentionally abduct for balance in the air; ordinary gait does not.
      bendProjection: side ? 1 : air ? 0.7 : 0.2 };
    return { id, label: ["Crouch · hips lower · arms draw back", "Takeoff · arms swing overhead · trailing knee folds",
      "Apex · knees tuck · arms open for balance", "Descent · legs reach for landing · arms stay lifted",
      "Landing · knees absorb impact · torso leans forward", "Recover · straighten toward standing"][i],
      ms: [120, 140, 180, 160, 120, 160][i], root: [0, [4, 0, 1, 0, 4, 1][i]],
      chest: [side ? [2, 0, 0, 1, 2, 0][i] : 0, 0], head: [0, [1, -1, 0, 1, 1, 0][i]],
      legL: leg(left[i], false), legR: leg(right[i], true),
      armL: { ...arm, z: "near" }, armR: { ...arm, z: side ? "far" : "near" },
    };
  });
}
