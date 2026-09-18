import type { Facing } from "../facing";
import type { LimbKey, PoseSpec } from "../rig";

/**
 * Pedro Medeiros' bouncy idle. The body drops one pixel with the knees
 * softening and the arms opening, holds, and comes back up. The head is one
 * frame behind the body (down late, up late) and the arms are still open on
 * the way up, so the loop never repeats a frame.
 *
 * Frame 0 is the rig's neutral pose (`neutralRig`): relaxed arm, straight leg.
 */
export function idlePoses(facing: Facing): PoseSpec[] {
  const side = facing === "side";
  return ["rest", "sink", "low", "rise"].map((id, i) => {
    const low = i === 1 || i === 2;
    const open = i >= 1;
    // Side: a 1px sink bends the knee forward by about 1px (reach .95), not
    // the 3px a full-length two-bone solve would kick. Front/back: the knee
    // bends toward the camera, which on screen is a straight leg one row
    // shorter — never bow legs.
    const leg: LimbKey = side
      ? { end: [0, 0], foot: "flat", reach: low ? 0.95 : 1 }
      : { end: [0, 0], foot: "plant", reach: "fit" };
    // A relaxed arm is never a ruler-straight shoulder-to-fist column. In the
    // front/back views the elbow sits one pixel out while the hand tucks one
    // pixel toward the hip; the breathing frames release that tuck. In
    // profile the same explicit elbow gives the hanging arm a soft bend.
    // Keeping the 14px drop preserves the established wrist/crotch landmark.
    const arm: LimbKey = {
      end: [side ? (open ? -1 : 0) : (open ? 0 : -1), 14],
      joint: [1, 7],
    };
    return {
      id,
      label: ["Rest · standing height", "Sink · knees soften · arms open", "Low hold · head settles late", "Rise · head still low · arms closing"][i],
      ms: i % 2 === 0 ? 400 : 200,
      root: [0, low ? 1 : 0],
      // Head absolute rows 9, 10, 11, 10: it keeps settling through the hold
      // and is still low on the way up — one frame behind the body's 29, 30, 30, 29.
      head: [0, [0, 0, 1, 1][i]],
      legL: { ...leg, z: "near" }, legR: { ...leg, z: side ? "far" : "near" },
      armL: { ...arm, z: "near" }, armR: { ...arm, z: side ? "far" : "near" },
    };
  });
}
