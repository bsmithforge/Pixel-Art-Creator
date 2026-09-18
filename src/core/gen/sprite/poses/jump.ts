import type { FootAttitude } from "../body";
import type { Facing } from "../facing";
import type { LimbKey, PoseSpec, Vec } from "../rig";

/**
 * Pose-only jump states (Pedro Medeiros: anticipation → going up → invert →
 * fall → contact). The engine translates the sprite, so the figure never
 * rises inside the cell: `root[1] >= 0` on every frame and the airborne
 * frames only lift the feet.
 *
 * Squash compresses the trunk one row (chest +1) over a lowered root: +2 for
 * the crouch, +4 on contact (front/back legs foreshorten so they never bow).
 * Stretch pulls the trunk one row taller (chest −1), lifting the head with it.
 */
interface Key { root: number; chest: Vec; head: number; legL: LimbKey; legR: LimbKey; arm: LimbKey }

const IDS = ["crouch", "rise", "apex", "fall", "land", "recover"];
const MS = [120, 140, 180, 160, 120, 160];
const LABELS = [
  "Crouch · squash · knees bent · arms drawn back",
  "Rise · stretch · arms overhead · trailing knee folds",
  "Apex · relaxed · knees tucked · arms open for balance",
  "Fall · head looks down · arms up · legs extend to land",
  "Land · squash · knees bent · arms forward",
  "Recover · straighten toward standing",
];

function sideKeys(): Key[] {
  const plant = (end: Vec, reach: LimbKey["reach"] = 1): LimbKey => ({ end, foot: "flat", reach });
  const lift = (end: Vec, reach: LimbKey["reach"] = 1): LimbKey => ({ end, foot: "lift", reach });
  return [
    // Crouch: root +2 folds the knee ~4px forward; arms swept straight back.
    { root: 2, chest: [1, 1], head: 0, legL: plant([0, 0]), legR: plant([0, 0]),
      arm: { end: [-6, 12], bend: "back" } },
    // Rise: near leg straight down just off the ground, far knee folds back;
    // arms thrown up and back with the elbow behind the head. The head rides
    // the stretched trunk (head −1 on its own detaches it from the neck raster).
    { root: 0, chest: [0, -1], head: 0, legL: lift([0, -1], "fit"), legR: lift([-1, -4]),
      arm: { end: [-6, -12], bend: "fwd" } },
    // Apex: both knees tucked up and forward, arms bent slightly back.
    { root: 1, chest: [0, 0], head: 0, legL: lift([1, -5]), legR: lift([-1, -3]),
      arm: { end: [-3, 8], reach: 0.8, bend: "back" } },
    // Fall: head looks down, arms up in front, near leg reaching straight down.
    { root: 0, chest: [1, 0], head: 1, legL: lift([1, -2], "fit"), legR: lift([-1, -3], 0.9),
      arm: { end: [7, -8], reach: "fit" } },
    // Land: same squash as the crouch, torso leaning in, forearms braced forward.
    { root: 4, chest: [2, 1], head: 0, legL: plant([0, 0]), legR: plant([0, 0]),
      arm: { end: [6, 6], bend: "back" } },
    // Recover: half way up, knees easing, arms settling slightly forward.
    { root: 1, chest: [1, 0], head: 0, legL: plant([0, 0], 0.95), legR: plant([0, 0], 0.95),
      arm: { end: [2, 12], reach: "fit" } },
  ];
}

function frontKeys(facing: "front" | "back"): Key[] {
  const back = facing === "back";
  const up: FootAttitude = back ? "sole" : "lift";
  const plant = (reach: LimbKey["reach"]): LimbKey => ({ end: [0, 0], foot: "plant", reach, bend: "out" });
  const lift = (dy: number, reach: LimbKey["reach"]): LimbKey => ({ end: [0, dy], foot: up, reach, bend: "out" });
  // "Toward the camera" is drawn near/light in front view and far/dark from behind.
  const toward: LimbKey["z"] = back ? "far" : "near";
  const away: LimbKey["z"] = back ? "near" : "far";
  return [
    // Crouch: 12px leg with a 1px knee-out; arms drawn back, short and behind the trunk.
    { root: 2, chest: [0, 1], head: 0, legL: plant(0.88), legR: plant(0.88),
      arm: { end: [3, 10], reach: "fit", z: away } },
    // Rise: legs stretch straight down, one foot just off the ground, the other
    // folding with its knee kicked out; arms straight overhead in a V.
    { root: 0, chest: [0, -1], head: 0, legL: lift(-1, "fit"), legR: lift(-3, 0.82),
      arm: { end: [3, -13], reach: "fit", z: "near" } },
    // Apex: knees tucked toward the camera (short legs, feet 6px up, knees 2px out);
    // arms open out for balance with a soft elbow.
    { root: 1, chest: [0, 0], head: 0, legL: lift(-6, 0.6), legR: lift(-6, 0.6),
      arm: { end: [6, 8], reach: 0.75, bend: "out", z: "near" } },
    // Fall: head looks down, elbows at shoulder height with the forearms up,
    // legs extending toward the ground.
    { root: 0, chest: [0, 0], head: 1, legL: lift(-2, 0.9), legR: lift(-3, 0.85),
      arm: { end: [5, -5], reach: 0.7, bend: "in", z: "near" } },
    // Land: deepest squash (root +4, the rig test's floor) with the legs foreshortened
    // and the knees 2px out; arms foreshortened forward, hands over the belly.
    { root: 4, chest: [0, 1], head: 0, legL: plant(0.75), legR: plant(0.75),
      arm: { end: [-4, 7], reach: "fit", z: toward } },
    // Recover: half way up on straight legs, arms settling.
    { root: 1, chest: [0, 0], head: 0, legL: plant("fit"), legR: plant("fit"),
      arm: { end: [1, 13], reach: "fit", z: "near" } },
  ];
}

/** Engine-selected jump poses; translation belongs to the preview/game, not PNG cells. */
export function jumpPoses(facing: Facing): PoseSpec[] {
  const side = facing === "side";
  const keys = side ? sideKeys() : frontKeys(facing);
  return keys.map((k, i) => ({
    id: IDS[i], label: LABELS[i], ms: MS[i],
    root: [0, k.root], chest: k.chest, head: [0, k.head],
    legL: { ...k.legL, z: "near" }, legR: { ...k.legR, z: side ? "far" : "near" },
    armL: { ...k.arm, z: k.arm.z ?? "near" }, armR: { ...k.arm, z: side ? "far" : k.arm.z ?? "near" },
  }));
}
