// Skeletons: named anchor layouts + pose frames, LPC-style but procedural.
//
// LPC's insight (adopted): every part is authored against one universal
// template with a global z-order, so any combination composites correctly.
// Our improvement: instead of redrawing every part for every animation frame,
// a pose frame is per-anchor offsets + a part frame-variant index — parts are
// authored once (plus small stride variants for limbs) and the assembler
// re-composites them per frame.

export interface Anchor {
  id: string;
  /** Attachment point on the cell, in pixels. */
  x: number;
  y: number;
  /** Default draw order — higher draws on top (LPC zPos). */
  z: number;
}

/** Per-anchor overrides for one animation frame. */
export interface FrameOverride {
  dx?: number;
  dy?: number;
  z?: number;
  /** Which frame-variant of the attached part to draw (default 0). */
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
  /** Optional slots roll this chance of being filled at all. */
  chance?: number;
}

export interface Skeleton {
  id: string;
  name: string;
  cellW: number;
  cellH: number;
  anchors: Anchor[];
  slots: SlotSpec[];
  poses: Pose[];
}

// ---- humanoid-24: front-facing chibi on a 24×32 cell (flip in-engine) ------

const bob = (dy: number, anchors: string[]): Record<string, FrameOverride> =>
  Object.fromEntries(anchors.map((a) => [a, { dy }]));

const ABOVE_LEGS = ["torso", "head", "armL", "armR", "item", "hair", "hat"];

export const HUMANOID_24: Skeleton = {
  id: "humanoid-24",
  name: "Humanoid 24×32",
  cellW: 24,
  cellH: 32,
  anchors: [
    { id: "legL", x: 9, y: 24, z: 20 },
    { id: "legR", x: 14, y: 24, z: 22 },
    { id: "armL", x: 6, y: 16, z: 12 }, // far arm, behind torso
    { id: "torso", x: 12, y: 15, z: 30 },
    { id: "item", x: 19, y: 21, z: 45 },
    { id: "armR", x: 18, y: 16, z: 50 }, // near arm, in front
    { id: "head", x: 12, y: 16, z: 60 },
    { id: "hair", x: 12, y: 6, z: 70 },
    { id: "hat", x: 12, y: 6, z: 80 },
  ],
  slots: [
    { id: "legs", anchor: "legL" }, // legs part is drawn at both leg anchors
    { id: "torso", anchor: "torso" },
    { id: "arms", anchor: "armL" }, // arms part drawn at both arm anchors
    { id: "head", anchor: "head" },
    { id: "hair", anchor: "hair" },
    { id: "hat", anchor: "hat", chance: 0.35 },
    { id: "item", anchor: "item", chance: 0.65 },
  ],
  poses: [
    {
      id: "idle",
      name: "Idle",
      frames: [
        { overrides: {} },
        { overrides: bob(1, ["head", "hair", "hat"]) },
      ],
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
  ],
};

// ---- blob-16: simple enemy on a 16×16 cell -------------------------------

export const BLOB_16: Skeleton = {
  id: "blob-16",
  name: "Blob 16×16",
  cellW: 16,
  cellH: 16,
  anchors: [
    { id: "body", x: 8, y: 14, z: 10 },
    { id: "face", x: 8, y: 10, z: 20 },
  ],
  slots: [
    { id: "body", anchor: "body" },
    { id: "face", anchor: "face" },
  ],
  poses: [
    {
      id: "idle",
      name: "Idle",
      frames: [
        { overrides: {} },
        { overrides: { body: { variant: 1 }, face: { dy: 1 } } },
      ],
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

export const SKELETONS: Skeleton[] = [HUMANOID_24, BLOB_16];

export function getSkeleton(id: string): Skeleton | undefined {
  return SKELETONS.find((s) => s.id === id);
}
