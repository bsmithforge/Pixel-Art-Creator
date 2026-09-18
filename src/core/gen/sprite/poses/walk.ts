import type { Facing } from "../facing";
import type { CycleSpec, LimbKey } from "../rig";

/**
 * Eight-frame walk, authored for the LEFT leg and the LEFT arm over one full
 * cycle; `expandCycle` phase-shifts the same tables by four frames for the
 * right limbs. Frames 0–3 are the left stride (contact → down → pass → up);
 * during frames 4–7 the left leg is the swing leg and the left arm swings
 * forward. Stance foot x steps back 3 px per frame (ground path), the swing
 * foot arcs forward through the air 1–4 px up (flat oval).
 *
 * Side view: [forward, down]. Front/back: [outward, down]. Leg targets are in
 * ground space (the root bob never drags a planted foot); arm targets hang from
 * the shoulder. Negative dy = up. Root bob [+1, +2, 0, +1] per stride.
 */
export function walkCycle(facing: Facing): CycleSpec {
  const side = facing === "side", back = facing === "back";
  const lifted = back ? "sole" : "lift";
  const leg: LimbKey[] = side
    ? [
      // stance: heel strike (straight) → flat, knee bent → under the body → heel lifting
      { end: [6, 0], foot: "heel" },
      { end: [3, 0], foot: "flat" },
      { end: [0, 0], foot: "flat" },
      { end: [-3, 0], foot: "toe" },
      // swing: toe-off behind → heel folds up behind → knee up, foot under the body → reaching
      { end: [-6, -1], foot: "toe" },
      { end: [-3, -3], foot: "lift" },
      { end: [1, -4], foot: "lift" },
      { end: [4, -2], foot: "lift" },
    ]
    : [
      // stance: forward foot 1px lower and 1px outward (near), then straight under the hip
      { end: [1, 1], foot: "plant", z: "near", reach: "fit" },
      { end: [0, 1], foot: "plant", z: "near", reach: "fit" },
      { end: [0, 0], foot: "plant", z: "near", reach: "fit" },
      { end: [0, 0], foot: "plant", z: "near", reach: "fit" },
      // swing (far): toe-off 3px up → heel folded → 4px up at the pass → 2px up reaching,
      // foreshortened so the knee kicks out ~2px on screen (back view shows the sole)
      { end: [0, -3], foot: lifted, z: "far", bend: "out", reach: 0.92 },
      { end: [0, -3], foot: lifted, z: "far", bend: "out", reach: 0.72 },
      { end: [0, -4], foot: lifted, z: "far", bend: "out", reach: 0.75 },
      { end: [1, -2], foot: lifted, z: "far", bend: "out", reach: 0.82 },
    ];
  const arm: LimbKey[] = side
    ? [
      // back swing (opposite the forward left leg): nearly straight, hand behind the hip …
      { end: [-5, 13], bend: "back" },
      { end: [-4, 13], bend: "back" },
      { end: [-1, 14], bend: "back" },
      { end: [4, 12], bend: "back" },
      // … forward swing: elbow bent and ahead of the shoulder, hand in front of the belly
      { end: [7, 11], bend: "back" },
      { end: [5, 12], bend: "back" },
      { end: [1, 14], bend: "back" },
      { end: [-3, 13], bend: "back" },
    ]
    : [
      // back swing: straight arm, hand beside/behind the hip; behind the trunk from the front
      { end: [1, 14], reach: "fit", z: back ? "near" : "far" },
      { end: [1, 14], reach: "fit", z: back ? "near" : "far" },
      { end: [0, 14], reach: "fit", z: back ? "near" : "far" },
      { end: [0, 13], reach: "fit", z: back ? "near" : "far" },
      // forward swing: foreshortened, elbow ~2px out, hand raised 3px across the hip and
      // drawn over the trunk (front) or behind it (back); straightens again through the pass
      { end: [-3, 10], bend: "out", reach: 0.9, z: back ? "far" : "near" },
      { end: [-3, 11], bend: "out", reach: 0.9, z: back ? "far" : "near" },
      { end: [-1, 12], bend: "out", reach: 0.9, z: back ? "far" : "near" },
      { end: [0, 13], reach: "fit", z: back ? "far" : "near" },
    ];
  return {
    ids: ["contact-L", "down-L", "pass-L", "up-L", "contact-R", "down-R", "pass-R", "up-R"],
    labels: [
      "Left heel strikes · legs widest · left arm back, right arm forward · low",
      "Weight onto flat left foot, knee bent · right heel folds up · lowest",
      "Right knee swings past under the body · legs together · arms hanging · tallest",
      "Right foot reaching forward in the air · left heel lifting · mid",
      "Right heel strikes · legs widest · right arm back, left arm forward · low",
      "Weight onto flat right foot, knee bent · left heel folds up · lowest",
      "Left knee swings past under the body · legs together · arms hanging · tallest",
      "Left foot reaching forward in the air · right heel lifting · mid",
    ],
    ms: 100, root: [1, 2, 0, 1, 1, 2, 0, 1], leg, arm,
  };
}
