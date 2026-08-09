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

// ---- humanoid-24 (chibi, 16-bit tier): 24×32 cell -------------------------

const ABOVE_LEGS = ["torso", "head", "armL", "armR", "item", "hair", "hat"];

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
        overrides: {
          legL: { variant: 1 },
          legR: { variant: 2 },
          armL: { variant: 2 },
          armR: { variant: 1 },
        },
      },
      { overrides: bob(-1, ABOVE_LEGS) },
      {
        overrides: {
          legL: { variant: 2 },
          legR: { variant: 1 },
          armL: { variant: 1 },
          armR: { variant: 2 },
        },
      },
      { overrides: bob(-1, ABOVE_LEGS) },
    ],
  },
  {
    id: "jump",
    name: "Jump",
    frames: [
      {
        overrides: {
          legL: { variant: 2, dy: -1 },
          legR: { variant: 1, dy: -1 },
          armL: { variant: 1 },
          armR: { variant: 1 },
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
  { id: "item", x: 19, y: 21, z: 45 },
  { id: "armR", x: 18, y: 16, z: 50 },
  { id: "head", x: 12, y: 16, z: 60 },
  { id: "hair", x: 12, y: 6, z: 70 },
  { id: "hat", x: 12, y: 6, z: 80 },
];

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
        overrides: {
          legL: { variant: 1 },
          legR: { variant: 2 },
          armR: { dx: 1, variant: 1 },
          armL: { dx: -1 },
        },
      },
      { overrides: bob(-1, ABOVE_LEGS) },
      {
        overrides: {
          legL: { variant: 2 },
          legR: { variant: 1 },
          armR: { dx: -1, variant: 1 },
          armL: { dx: 1 },
        },
      },
      { overrides: bob(-1, ABOVE_LEGS) },
    ],
  },
  {
    id: "jump",
    name: "Jump",
    frames: [
      {
        overrides: {
          legL: { variant: 1, dy: -1 },
          legR: { variant: 2, dy: -1 },
          armR: { variant: 1 },
        },
      },
    ],
  },
];

// Facing right; engine flips for left.
const SIDE_ANCHORS: Anchor[] = [
  { id: "legL", x: 10, y: 24, z: 20 }, // far leg
  { id: "legR", x: 12, y: 24, z: 22 }, // near leg
  { id: "armL", x: 11, y: 16, z: 12 }, // far arm, behind torso
  { id: "torso", x: 12, y: 15, z: 30 },
  { id: "item", x: 16, y: 21, z: 45 },
  { id: "armR", x: 11, y: 16, z: 50 }, // near arm
  { id: "head", x: 12, y: 16, z: 60 },
  { id: "hair", x: 12, y: 6, z: 70 },
  { id: "hat", x: 12, y: 6, z: 80 },
];

const OVERHEAD_ANCHORS: Anchor[] = [
  { id: "legL", x: 10, y: 20, z: 20 },
  { id: "legR", x: 14, y: 20, z: 20 },
  { id: "torso", x: 12, y: 16, z: 30 },
  { id: "item", x: 18, y: 14, z: 45 },
  { id: "armL", x: 7, y: 17, z: 50 },
  { id: "armR", x: 17, y: 17, z: 50 },
  { id: "head", x: 12, y: 15, z: 60 },
  { id: "hair", x: 12, y: 15, z: 70 },
  { id: "hat", x: 12, y: 15, z: 80 },
];

const OVERHEAD_POSES: Pose[] = [
  { id: "idle", name: "Idle", frames: [{ overrides: {} }] },
  {
    id: "walk",
    name: "Walk",
    frames: [
      { overrides: { legL: { variant: 1 }, legR: { variant: 2 } } },
      { overrides: { legL: { variant: 2 }, legR: { variant: 1 } } },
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
    back: { anchors: FRONTAL_ANCHORS, poses: FRONTAL_POSES },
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
    {
      id: "hop",
      name: "Hop",
      frames: [
        { overrides: { body: { variant: 1 }, face: { dy: 1 } } },
        { overrides: {} },
        { overrides: { body: { variant: 2 }, face: { dy: -1 } } },
        { overrides: {} },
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
