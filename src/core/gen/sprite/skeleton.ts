// Skeletons: per-facing anchor layouts + pose frames.
//
// LPC's universal-template idea, made explicit: a skeleton exposes named
// VIEWS (front/side/back/overhead), each with its own anchor layout and pose
// set. Parts author a stamp per view; the same loadout renders in any facing.
// A pose frame is per-anchor offsets + a part frame-variant index.

export type Facing = "front" | "side" | "back" | "overhead";

export const FACINGS: Facing[] = ["front", "side", "back", "overhead"];

export interface Anchor {
  id: string;
  x: number;
  y: number;
  /** Draw order — higher on top (LPC zPos). */
  z: number;
}

export interface FrameOverride {
  dx?: number;
  dy?: number;
  z?: number;
  /** Frame-variant of the attached part (default 0). */
  variant?: number;
  hidden?: boolean;
}

export interface PoseFrame {
  overrides: Record<string, FrameOverride>;
}

export interface Pose {
  id: string;
  name: string;
  frames: PoseFrame[];
}

export interface SlotSpec {
  id: string;
  anchor: string;
  /** Optional slots roll this chance of being filled when set to Random. */
  chance?: number;
}

export interface SkeletonView {
  anchors: Anchor[];
  poses: Pose[];
}

export interface Skeleton {
  id: string;
  name: string;
  cellW: number;
  cellH: number;
  slots: SlotSpec[];
  views: Partial<Record<Facing, SkeletonView>>;
}

const bob = (dy: number, anchors: string[]): Record<string, FrameOverride> =>
  Object.fromEntries(anchors.map((a) => [a, { dy }]));

/**
 * Whole-figure vertical offset: EVERY anchor moves together, then per-anchor
 * extras are merged on top (their own dy adds to the lift).
 *
 * v2 bobbed the torso, head and arms but not the legs, which opened an empty
 * row between a 9-row torso and the legs below it and split the sprite into two
 * disconnected islands on two frames of every walk. A figure only ever moves as
 * one piece here; limb motion is expressed as part variants, never as a lift
 * that some anchors are excluded from.
 */
const lift = (
  dy: number,
  anchors: string[],
  extra: Record<string, FrameOverride> = {},
): Record<string, FrameOverride> => {
  const out: Record<string, FrameOverride> = {};
  for (const a of anchors) out[a] = { ...extra[a], dy: (extra[a]?.dy ?? 0) + dy };
  for (const [id, ov] of Object.entries(extra)) if (!(id in out)) out[id] = ov;
  return out;
};

// Held-item depth, following LPC's rule (z_positions.csv): a weapon is never
// sandwiched between torso and arm — it is either fully in front of the body
// (LPC weapon layer zPos 140–150) or fully behind it (`universal_behind`,
// zPos 9, under the body at 10). We deviate from LPC in one way: LPC puts the
// front layer above hair/hat because its weapons sweep across the body during
// attacks; ours have no attack poses, so IN_HAND sits just under the head,
// which makes it structurally impossible for a weapon to cover the face.
const Z_IN_HAND = 55; // above both arms (12/50), below head (60)
const Z_SLUNG = 5; // below torso (30) and both arms — carried on the back

// ---- humanoid-24 (chibi, 16-bit tier): 24×32 cell -------------------------

const ALL_FRONTAL = ["legL", "legR", "armL", "torso", "armR", "item", "head", "hair", "hat"];

// Walk keying follows the published cycle (Slynyrd Pixelblog 50/55): on CONTACT
// the feet are apart and the figure is at its LOWEST; on PASSING the legs cross
// under the body and the figure is at its TALLEST. So the contact frames carry
// the +1 lift and the passing frames sit at the baseline — the bounce comes out
// of the pose structure rather than being sprinkled on afterwards.
//
// In a frontal view there is no depth axis, so a stride reads as (a) the feet
// spreading on contact, (b) the trailing foot lifting on passing, and (c) the
// arms swinging in opposition. All four frames differ; v2's frames 2 and 4 were
// the same expression and rendered byte-identically.
const FRONTAL_POSES: Pose[] = [
  {
    id: "idle",
    name: "Idle",
    frames: [{ overrides: {} }, { overrides: bob(1, ["head", "hair", "hat"]) }],
  },
  {
    id: "walk",
    name: "Walk",
    frames: [
      {
        // Contact, left arm back / right arm forward.
        overrides: lift(1, ALL_FRONTAL, {
          legL: { dx: -1, variant: 1 },
          legR: { dx: 1, variant: 1 },
          armL: { variant: 2 },
          armR: { variant: 1 },
          // armR variant 1 is a pixel shorter — the grip follows the hand.
          item: { dy: -1 },
        }),
      },
      {
        // Passing: right leg swings through, planted left carries the weight.
        overrides: { legL: { variant: 1 }, legR: { variant: 2 } },
      },
      {
        // Contact, arm swing mirrored.
        overrides: lift(1, ALL_FRONTAL, {
          legL: { dx: -1, variant: 1 },
          legR: { dx: 1, variant: 1 },
          armL: { variant: 1 },
          armR: { variant: 2 },
        }),
      },
      {
        // Passing: left leg swings through.
        overrides: { legL: { variant: 2 }, legR: { variant: 1 } },
      },
    ],
  },
  {
    id: "jump",
    name: "Jump",
    frames: [
      {
        overrides: {
          legL: { variant: 2 },
          legR: { variant: 2 },
          armL: { variant: 1 },
          armR: { variant: 1 },
          item: { dy: -1 },
        },
      },
    ],
  },
];

const FRONTAL_ANCHORS: Anchor[] = [
  { id: "legL", x: 9, y: 24, z: 20 },
  { id: "legR", x: 14, y: 24, z: 22 },
  { id: "armL", x: 6, y: 16, z: 12 },
  { id: "torso", x: 12, y: 15, z: 30 },
  { id: "armR", x: 18, y: 16, z: 50 },
  // Grip sits ON the right hand (arm spans x17–19, y16–23) so the weapon
  // occludes the fingers instead of hiding behind them.
  { id: "item", x: 19, y: 22, z: Z_IN_HAND },
  { id: "head", x: 12, y: 16, z: 60 },
  { id: "hair", x: 12, y: 6, z: 70 },
  { id: "hat", x: 12, y: 6, z: 80 },
];

// Back view reuses the frontal layout, but the weapon is carried ACROSS THE
// BACK rather than held out of sight behind the hand: centred on the spine and
// drawn under the whole body, so only the hilt above the shoulder and the tip
// below the opposite hip peek out of the silhouette.
const BACK_ANCHORS: Anchor[] = FRONTAL_ANCHORS.map((a) =>
  a.id === "item" ? { id: "item", x: 12, y: 18, z: Z_SLUNG } : a,
);

const SIDE_POSES: Pose[] = [
  {
    id: "idle",
    name: "Idle",
    frames: [{ overrides: {} }, { overrides: bob(1, ["head", "hair", "hat"]) }],
  },
  {
    id: "walk",
    name: "Walk",
    frames: [
      {
        // Contact: near leg forward, far leg trailing, near arm swung back.
        overrides: lift(1, ALL_FRONTAL, {
          legL: { variant: 2 },
          legR: { variant: 1 },
          armR: { dx: 1, variant: 1 },
          armL: { dx: -1 },
          // The grip tracks the swinging arm exactly — without this the
          // weapon stays put while the hand moves and visibly detaches.
          item: { dx: 1, dy: -1 },
        }),
      },
      {
        // Passing: near leg swings through under the body.
        overrides: { legL: { variant: 0 }, legR: { variant: 2 } },
      },
      {
        // Contact: legs and arm swing reversed.
        overrides: lift(1, ALL_FRONTAL, {
          legL: { variant: 1 },
          legR: { variant: 2 },
          armR: { dx: -1, variant: 1 },
          armL: { dx: 1 },
          item: { dx: -1, dy: -1 },
        }),
      },
      {
        // Passing: far leg swings through. Profile draws both limbs unmirrored,
        // so swapping which leg carries the variant is a real pixel difference.
        overrides: { legL: { variant: 2 }, legR: { variant: 0 } },
      },
    ],
  },
  {
    id: "jump",
    name: "Jump",
    frames: [
      {
        overrides: {
          legL: { variant: 2 },
          legR: { variant: 2 },
          armR: { variant: 1 },
          item: { dy: -1 },
        },
      },
    ],
  },
];

// Facing right; engine flips for left. Legs are spaced so the near and far
// leg never merge into one block, and the near arm hangs at the FRONT edge of
// the torso (2px wide in profile) instead of covering it.
const SIDE_ANCHORS: Anchor[] = [
  { id: "legL", x: 10, y: 24, z: 20 }, // far leg  → x9–11
  { id: "legR", x: 13, y: 24, z: 22 }, // near leg → x12–14
  { id: "armL", x: 10, y: 16, z: 12 }, // far arm, behind the torso
  { id: "torso", x: 12, y: 15, z: 30 }, // 8 wide in profile → x8–15
  { id: "armR", x: 14, y: 16, z: 50 }, // near arm → x13–14, torso reads x8–12
  { id: "item", x: 14, y: 22, z: Z_IN_HAND }, // grip overlaps the near hand (x13–14)
  { id: "head", x: 12, y: 16, z: 60 },
  { id: "hair", x: 12, y: 6, z: 70 },
  { id: "hat", x: 12, y: 6, z: 80 },
];

// 3/4 top-down (Zelda/Pokémon convention), NOT a literal bird's-eye: you look
// down on the crown, but the face stays readable with the eyes pushed low on
// the head. The load-bearing rule is that SHOULDERS READ WIDER THAN THE HEAD
// (torso x4–19 vs head x7–16) — a head as wide as the body is what made this
// view render as a featureless blob.
const OVERHEAD_ANCHORS: Anchor[] = [
  { id: "legL", x: 10, y: 22, z: 20 }, // feet peek out below the torso
  { id: "legR", x: 14, y: 22, z: 20 },
  { id: "torso", x: 12, y: 17, z: 30 }, // 16 wide → x4–19
  { id: "armL", x: 6, y: 19, z: 50 },
  { id: "armR", x: 18, y: 19, z: 50 },
  { id: "item", x: 19, y: 18, z: Z_IN_HAND },
  { id: "head", x: 12, y: 14, z: 60 }, // 10 wide → x7–16
  { id: "hair", x: 12, y: 14, z: 70 },
  { id: "hat", x: 12, y: 14, z: 80 },
];

// Looking down, there is no vertical bounce to read, so the whole cycle lives in
// the feet: each leg runs extended → lifted → mid-stride out of phase with the
// other. Four distinct combinations of the four overhead leg variants; the two
// "both neutral" frames that a naive 4-frame cycle produces would be duplicates.
const OVERHEAD_POSES: Pose[] = [
  {
    id: "idle",
    name: "Idle",
    frames: [{ overrides: {} }, { overrides: bob(1, ["head", "hair", "hat"]) }],
  },
  {
    id: "walk",
    name: "Walk",
    frames: [
      { overrides: { legL: { variant: 1 }, legR: { variant: 2 } } },
      { overrides: { legL: { variant: 0 }, legR: { variant: 3 } } },
      { overrides: { legL: { variant: 2 }, legR: { variant: 1 } } },
      { overrides: { legL: { variant: 3 }, legR: { variant: 0 } } },
    ],
  },
];

export const HUMANOID_24: Skeleton = {
  id: "humanoid-24",
  name: "Chibi 16-bit (24×32)",
  cellW: 24,
  cellH: 32,
  slots: [
    { id: "legs", anchor: "legL" },
    { id: "torso", anchor: "torso" },
    { id: "arms", anchor: "armL" },
    { id: "head", anchor: "head" },
    { id: "hair", anchor: "hair", chance: 0.9 },
    { id: "hat", anchor: "hat", chance: 0.35 },
    { id: "item", anchor: "item", chance: 0.65 },
  ],
  views: {
    front: { anchors: FRONTAL_ANCHORS, poses: FRONTAL_POSES },
    back: { anchors: BACK_ANCHORS, poses: FRONTAL_POSES },
    side: { anchors: SIDE_ANCHORS, poses: SIDE_POSES },
    overhead: { anchors: OVERHEAD_ANCHORS, poses: OVERHEAD_POSES },
  },
};

// ---- blob-16: facing-agnostic enemy on a 16×16 cell -----------------------

const BLOB_VIEW: SkeletonView = {
  anchors: [
    { id: "body", x: 8, y: 14, z: 10 },
    { id: "face", x: 8, y: 10, z: 20 },
  ],
  poses: [
    {
      id: "idle",
      name: "Idle",
      frames: [{ overrides: {} }, { overrides: { body: { variant: 1 }, face: { dy: 1 } } }],
    },
    // Squash-and-stretch hop: crouch (squashed), launch (stretched), apex (round
    // and lifted clear of the ground), fall (round, part-way down). v2 padded the
    // cycle with two identical neutral frames, so the hop read as a twitch.
    {
      id: "hop",
      name: "Hop",
      frames: [
        { overrides: { body: { variant: 1 }, face: { dy: 1 } } },
        { overrides: { body: { variant: 2 }, face: { dy: -1 } } },
        { overrides: { body: { dy: -2 }, face: { dy: -2 } } },
        { overrides: { body: { dy: -1 }, face: { dy: -1 } } },
      ],
    },
  ],
};

export const BLOB_16: Skeleton = {
  id: "blob-16",
  name: "Blob 16×16",
  cellW: 16,
  cellH: 16,
  slots: [
    { id: "body", anchor: "body" },
    { id: "face", anchor: "face" },
  ],
  views: {
    front: BLOB_VIEW,
    side: BLOB_VIEW,
    back: BLOB_VIEW,
    overhead: BLOB_VIEW,
  },
};

export const SKELETONS: Skeleton[] = [HUMANOID_24, BLOB_16];

export function getSkeleton(id: string): Skeleton | undefined {
  return SKELETONS.find((s) => s.id === id);
}
