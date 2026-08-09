// Starter part library. Stamps are deliberately flat-shaded — the shared
// style passes (auto-shade + outline) do the finishing, which is what keeps
// any combination looking like one artist drew it.
//
// Glyph conventions (per-part legends): S skin · H hair · A outfitA
// B outfitB · M/L/D metal shades · E earth (leather/wood) · G accent gem
// I ink (eyes). "." is transparent.

import type { PartDef } from "./parts";

// ---- humanoid-24: heads --------------------------------------------------

const headRound: PartDef = {
  id: "head-round",
  slot: "head",
  skeleton: "humanoid-24",
  anchor: [6, 10],
  legend: { S: ["skin", 2], I: ["ink", 0] },
  frames: [
    [
      "..SSSSSSSS..",
      ".SSSSSSSSSS.",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSISSSSISSS",
      "SSSSSSSSSSSS",
      ".SSSSSSSSSS.",
      "..SSSSSSSS..",
    ],
  ],
};

const headSquare: PartDef = {
  id: "head-square",
  slot: "head",
  skeleton: "humanoid-24",
  anchor: [6, 10],
  legend: { S: ["skin", 2], I: ["ink", 0] },
  frames: [
    [
      "..SSSSSSSS..",
      ".SSSSSSSSSS.",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSSSSSSSSSS",
      "SSSISSSSISSS",
      "SSSSSSSSSSSS",
      ".SSSSSSSSSS.",
      ".SSSSSSSSSS.",
    ],
  ],
};

// ---- humanoid-24: hair ---------------------------------------------------

const hairSpiky: PartDef = {
  id: "hair-spiky",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [7, 4],
  tags: ["hair"],
  legend: { H: ["hair", 1] },
  frames: [
    [
      "..H...HH...H..",
      ".HH..HHHH..HH.",
      "HHHHHHHHHHHHHH",
      "HHHHHHHHHHHHHH",
      "HHHHHHHHHHHHHH",
      "H.HH.HHHH.HH.H",
    ],
  ],
};

const hairBob: PartDef = {
  id: "hair-bob",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [7, 3],
  tags: ["hair"],
  legend: { H: ["hair", 1] },
  frames: [
    [
      "...HHHHHHHH...",
      ".HHHHHHHHHHHH.",
      "HHHHHHHHHHHHHH",
      "HHHHHHHHHHHHHH",
      "HHH.HHHHHH.HHH",
      "HH..........HH",
      "HH..........HH",
      "HH..........HH",
      "HHH........HHH",
    ],
  ],
};

const hairLong: PartDef = {
  id: "hair-long",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [7, 3],
  tags: ["hair"],
  legend: { H: ["hair", 1] },
  frames: [
    [
      "...HHHHHHHH...",
      ".HHHHHHHHHHHH.",
      "HHHHHHHHHHHHHH",
      "HHHHHHHHHHHHHH",
      "HHH.HHHHHH.HHH",
      "HH..........HH",
      "HH..........HH",
      "HHH........HHH",
      "HHH........HHH",
      "HHHH......HHHH",
      ".HHH......HHH.",
      ".HHH......HHH.",
    ],
  ],
};

const hairMohawk: PartDef = {
  id: "hair-mohawk",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [2, 5],
  tags: ["hair"],
  legend: { H: ["hair", 1] },
  frames: [
    [
      ".HH.",
      ".HH.",
      "HHHH",
      "HHHH",
      "HHHH",
      "HHHH",
      ".HH.",
      ".HH.",
      ".HH.",
    ],
  ],
};

const hairPonytail: PartDef = {
  id: "hair-ponytail",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [7, 4],
  tags: ["hair"],
  legend: { H: ["hair", 1] },
  frames: [
    [
      "...HHHHHHHH....",
      ".HHHHHHHHHHHH..",
      "HHHHHHHHHHHHHH.",
      "HHHHHHHHHHHHHHH",
      "HH.HHHHHH.HHHHH",
      "HH.........HHHH",
      "............HHH",
      "............HHH",
      "............HHH",
      ".............HH",
      ".............HH",
      ".............HH",
    ],
  ],
};

const hairBald: PartDef = {
  id: "hair-bald",
  slot: "hair",
  skeleton: "humanoid-24",
  anchor: [0, 0],
  tags: ["hair"],
  legend: {},
  frames: [["."]],
};

// ---- humanoid-24: headwear ----------------------------------------------

const hatHelmet: PartDef = {
  id: "hat-helmet",
  slot: "hat",
  skeleton: "humanoid-24",
  anchor: [7, 4],
  covers: ["hair"],
  legend: { M: ["metal", 1] },
  frames: [
    [
      "...MMMMMMMM...",
      ".MMMMMMMMMMMM.",
      "MMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMM",
      "MMMMMMMMMMMMMM",
      ".M..........M.",
      ".M..........M.",
    ],
  ],
};

const hatCap: PartDef = {
  id: "hat-cap",
  slot: "hat",
  skeleton: "humanoid-24",
  anchor: [7, 4],
  legend: { A: ["outfitA", 1], D: ["outfitA", 0] },
  frames: [
    [
      "...AAAAAAAA...",
      ".AAAAAAAAAAAA.",
      "AAAAAAAAAAAAAA",
      "AAAAAAAAAAAAAA",
      "DDDDDDDDDDDDDD",
    ],
  ],
};

// ---- humanoid-24: torsos -------------------------------------------------

const torsoTunic: PartDef = {
  id: "torso-tunic",
  slot: "torso",
  skeleton: "humanoid-24",
  anchor: [5, 0],
  legend: { A: ["outfitA", 1], E: ["earth", 1] },
  frames: [
    [
      "..AAAAAA..",
      ".AAAAAAAA.",
      "AAAAAAAAAA",
      "AAAAAAAAAA",
      "AAAAAAAAAA",
      ".AAAAAAAA.",
      ".AAAAAAAA.",
      ".EEEEEEEE.",
      ".AAAAAAAA.",
    ],
  ],
};

const torsoArmor: PartDef = {
  id: "torso-armor",
  slot: "torso",
  skeleton: "humanoid-24",
  anchor: [5, 0],
  legend: { M: ["metal", 1], D: ["metal", 0] },
  frames: [
    [
      "..MMMMMM..",
      ".MMMMMMMM.",
      "MMMMMMMMMM",
      "MMDMMMMDMM",
      "MMMMMMMMMM",
      ".MMMMMMMM.",
      ".MDMMMMDM.",
      ".MMMMMMMM.",
      ".MMMMMMMM.",
    ],
  ],
};

const torsoVest: PartDef = {
  id: "torso-vest",
  slot: "torso",
  skeleton: "humanoid-24",
  anchor: [5, 0],
  legend: { A: ["outfitA", 1], B: ["outfitB", 1], E: ["earth", 1] },
  frames: [
    [
      "..AAAAAA..",
      ".BAAAAAAB.",
      "BBAAAAAABB",
      "BBAAAAAABB",
      "BBAAAAAABB",
      ".BAAAAAAB.",
      ".BAAAAAAB.",
      ".EEEEEEEE.",
      ".AAAAAAAA.",
    ],
  ],
};

const torsoRobe: PartDef = {
  id: "torso-robe",
  slot: "torso",
  skeleton: "humanoid-24",
  anchor: [5, 0],
  legend: { B: ["outfitB", 1], D: ["outfitB", 0] },
  frames: [
    [
      "..BBBBBB..",
      ".BBBBBBBB.",
      "BBBBBBBBBB",
      "BBBBBBBBBB",
      "BBBBBBBBBB",
      "BBBBBBBBBB",
      ".BBBBBBBB.",
      ".BBBBBBBB.",
      ".BBBBBBBB.",
      ".BBBBBBBB.",
      ".DBBBBBBD.",
    ],
  ],
};

// ---- humanoid-24: legs (variant 0 neutral, 1 planted, 2 lifted) ----------

const legsPants: PartDef = {
  id: "legs-pants",
  slot: "legs",
  skeleton: "humanoid-24",
  anchor: [1, 0],
  legend: { P: ["outfitB", 1], E: ["earth", 1] },
  frames: [
    ["PPP", "PPP", "PPP", "PPP", "PPP", "EEE", "EEE"],
    ["PPP", "PPP", "PPP", "PPP", "PPP", "EEE", "EEE"],
    ["PPP", "PPP", "PPP", "PPP", "EEE", "EEE", "..."],
  ],
};

const legsArmored: PartDef = {
  id: "legs-armored",
  slot: "legs",
  skeleton: "humanoid-24",
  anchor: [1, 0],
  legend: { P: ["outfitB", 1], M: ["metal", 1] },
  frames: [
    ["PPP", "PPP", "PPP", "MMM", "MMM", "MMM", "MMM"],
    ["PPP", "PPP", "PPP", "MMM", "MMM", "MMM", "MMM"],
    ["PPP", "PPP", "PPP", "MMM", "MMM", "MMM", "..."],
  ],
};

const legsShorts: PartDef = {
  id: "legs-shorts",
  slot: "legs",
  skeleton: "humanoid-24",
  anchor: [1, 0],
  legend: { P: ["outfitB", 1], S: ["skin", 1], E: ["earth", 1] },
  frames: [
    ["PPP", "PPP", "SSS", "SSS", "SSS", "EEE", "EEE"],
    ["PPP", "PPP", "SSS", "SSS", "SSS", "EEE", "EEE"],
    ["PPP", "PPP", "SSS", "SSS", "EEE", "EEE", "..."],
  ],
};

// ---- humanoid-24: arms (variant 0 neutral, 1 bent, 2 extended) -----------

const armsBare: PartDef = {
  id: "arms-bare",
  slot: "arms",
  skeleton: "humanoid-24",
  anchor: [1, 0],
  legend: { S: ["skin", 2] },
  frames: [
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS"],
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "..."],
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS"],
  ],
};

const armsSleeved: PartDef = {
  id: "arms-sleeved",
  slot: "arms",
  skeleton: "humanoid-24",
  anchor: [1, 0],
  legend: { A: ["outfitA", 1], S: ["skin", 2] },
  frames: [
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "SSS"],
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "..."],
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "SSS"],
  ],
};

// ---- humanoid-24: held items --------------------------------------------

const itemSword: PartDef = {
  id: "item-sword",
  slot: "item",
  skeleton: "humanoid-24",
  anchor: [1, 9],
  legend: { L: ["metal", 2], M: ["metal", 1], E: ["earth", 1], G: ["celestial", 1] },
  frames: [
    [
      ".L.",
      "LM.",
      "LM.",
      "LM.",
      "LM.",
      "LM.",
      "LM.",
      "LM.",
      "EEE",
      ".E.",
      ".E.",
      ".G.",
    ],
  ],
};

const itemStaff: PartDef = {
  id: "item-staff",
  slot: "item",
  skeleton: "humanoid-24",
  anchor: [1, 11],
  legend: { G: ["outfitB", 2], E: ["earth", 1] },
  frames: [
    [
      ".G.",
      "GGG",
      ".G.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
      ".E.",
    ],
  ],
};

const itemAxe: PartDef = {
  id: "item-axe",
  slot: "item",
  skeleton: "humanoid-24",
  anchor: [1, 9],
  legend: { M: ["metal", 1], E: ["earth", 1] },
  frames: [
    [
      ".MMM",
      ".MMM",
      ".MM.",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
      ".E..",
    ],
  ],
};

// ---- blob-16 -------------------------------------------------------------

const blobBody: PartDef = {
  id: "blob-body",
  slot: "body",
  skeleton: "blob-16",
  anchor: [7, 9],
  frameAnchors: [null, [8, 7], [6, 11]],
  legend: { F: ["foliage", 2] },
  frames: [
    [
      "....FFFFFF....",
      "..FFFFFFFFFF..",
      ".FFFFFFFFFFFF.",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      ".FFFFFFFFFFFF.",
      "..FFFFFFFFFF..",
    ],
    [
      "...FFFFFFFFFF...",
      ".FFFFFFFFFFFFFF.",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      ".FFFFFFFFFFFFFF.",
    ],
    [
      "..FFFFFFFF..",
      ".FFFFFFFFFF.",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      ".FFFFFFFFFF.",
      "..FFFFFFFF..",
    ],
  ],
};

const blobBodySpiked: PartDef = {
  id: "blob-body-spiked",
  slot: "body",
  skeleton: "blob-16",
  anchor: [7, 9],
  frameAnchors: [null, [8, 7], [6, 11]],
  legend: { F: ["outfitA", 1], K: ["outfitA", 0] },
  frames: [
    [
      "...K...K...K..",
      "..FFFFFFFFFF..",
      ".FFFFFFFFFFFF.",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFF",
      ".FFFFFFFFFFFF.",
      "..FFFFFFFFFF..",
    ],
    [
      "...FFFFFFFFFF...",
      ".FFFFFFFFFFFFFF.",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      "FFFFFFFFFFFFFFFF",
      ".FFFFFFFFFFFFFF.",
    ],
    [
      "..FFFFFFFF..",
      ".FFFFFFFFFF.",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      "FFFFFFFFFFFF",
      ".FFFFFFFFFF.",
      "..FFFFFFFF..",
    ],
  ],
};

const faceDots: PartDef = {
  id: "face-dots",
  slot: "face",
  skeleton: "blob-16",
  anchor: [3, 0],
  legend: { I: ["ink", 0] },
  frames: [["I....I"]],
};

const faceHappy: PartDef = {
  id: "face-happy",
  slot: "face",
  skeleton: "blob-16",
  anchor: [3, 0],
  legend: { I: ["ink", 0] },
  frames: [["I....I", "..II.."]],
};

export const PART_LIBRARY: PartDef[] = [
  headRound,
  headSquare,
  hairSpiky,
  hairBob,
  hairLong,
  hairMohawk,
  hairPonytail,
  hairBald,
  hatHelmet,
  hatCap,
  torsoTunic,
  torsoArmor,
  torsoVest,
  torsoRobe,
  legsPants,
  legsArmored,
  legsShorts,
  armsBare,
  armsSleeved,
  itemSword,
  itemStaff,
  itemAxe,
  blobBody,
  blobBodySpiked,
  faceDots,
  faceHappy,
];

export function partsFor(skeleton: string, slot: string): PartDef[] {
  return PART_LIBRARY.filter((p) => p.skeleton === skeleton && p.slot === slot);
}
