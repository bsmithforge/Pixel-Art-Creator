// Starter part library, one view per facing (front / side / back / overhead).
// Stamps are deliberately flat-shaded — the shared style passes do the
// finishing. Side views face RIGHT (engines flip for left). Overhead views
// face SOUTH (toward the viewer's bottom).
//
// Glyphs (per-part legends): S skin · H hair · A outfitA · B outfitB
// P outfitB (legs) · M/L/D metal shades · E earth (leather/wood) · G gem
// I ink (eyes). "." is transparent.

import type { PartDef, PartView } from "./parts";

// ---- heads ---------------------------------------------------------------

const headOverhead: PartView = {
  anchor: [5, 5],
  frames: [
    [
      "..SSSSSS..",
      ".SSSSSSSS.",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      ".SSSSSSSS.",
      "..SSSSSS..",
    ],
  ],
};

const headRound: PartDef = {
  id: "head-round",
  slot: "head",
  skeleton: "humanoid-24",
  legend: { S: ["skin", 2], I: ["ink", 0] },
  views: {
    front: {
      anchor: [6, 10],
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
    },
    side: {
      anchor: [6, 10],
      frames: [
        [
          "..SSSSSSSS..",
          ".SSSSSSSSSS.",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSISS",
          "SSSSSSSSSSSS",
          ".SSSSSSSSSS.",
          "..SSSSSSSS..",
        ],
      ],
    },
    back: {
      anchor: [6, 10],
      frames: [
        [
          "..SSSSSSSS..",
          ".SSSSSSSSSS.",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          ".SSSSSSSSSS.",
          "..SSSSSSSS..",
        ],
      ],
    },
    overhead: headOverhead,
  },
};

const headSquare: PartDef = {
  id: "head-square",
  slot: "head",
  skeleton: "humanoid-24",
  legend: { S: ["skin", 2], I: ["ink", 0] },
  views: {
    front: {
      anchor: [6, 10],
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
    },
    side: {
      anchor: [6, 10],
      frames: [
        [
          "..SSSSSSSS..",
          ".SSSSSSSSSS.",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSISS",
          "SSSSSSSSSSSS",
          ".SSSSSSSSSS.",
          ".SSSSSSSSSS.",
        ],
      ],
    },
    back: {
      anchor: [6, 10],
      frames: [
        [
          "..SSSSSSSS..",
          ".SSSSSSSSSS.",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          "SSSSSSSSSSSS",
          ".SSSSSSSSSS.",
          ".SSSSSSSSSS.",
        ],
      ],
    },
    overhead: headOverhead,
  },
};

// ---- hair ----------------------------------------------------------------

const hairSpiky: PartDef = {
  id: "hair-spiky",
  slot: "hair",
  skeleton: "humanoid-24",
  legend: { H: ["hair", 1] },
  views: {
    front: {
      anchor: [7, 4],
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
    },
    side: {
      anchor: [7, 4],
      frames: [
        [
          "..H..HH..H....",
          ".HHH.HHHH.....",
          "HHHHHHHHHHHH..",
          "HHHHHHHHHHHHH.",
          "HHHHHHHHH.....",
          "HHH...........",
          "HH............",
        ],
      ],
    },
    back: {
      anchor: [7, 4],
      frames: [
        [
          "..H...HH...H..",
          ".HH..HHHH..HH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          ".HHHHHHHHHHHH.",
          "..HHHHHHHHHH..",
        ],
      ],
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "..H.HHHH.H..",
          ".HHHHHHHHHH.",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          ".HHHHHHHHHH.",
          "..HHHHHHHH..",
          "...H.HH.H...",
        ],
      ],
    },
  },
};

const hairBob: PartDef = {
  id: "hair-bob",
  slot: "hair",
  skeleton: "humanoid-24",
  legend: { H: ["hair", 1] },
  views: {
    front: {
      anchor: [7, 3],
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
    },
    side: {
      anchor: [7, 3],
      frames: [
        [
          "...HHHHHHHH...",
          ".HHHHHHHHHHHH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHH..",
          "HHHHHHHHH.....",
          "HHHH..........",
          "HHHH..........",
          "HHHH..........",
          "HHHHH.........",
        ],
      ],
    },
    back: {
      anchor: [7, 3],
      frames: [
        [
          "...HHHHHHHH...",
          ".HHHHHHHHHHHH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          ".HHHHHHHHHHHH.",
          ".HHHHHHHHHHHH.",
        ],
      ],
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...HHHHHH...",
          ".HHHHHHHHHH.",
          ".HHHHHHHHHH.",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          ".HHHHHHHHHH.",
          ".HHHHHHHHHH.",
          "...HHHHHH...",
        ],
      ],
    },
  },
};

const hairLong: PartDef = {
  id: "hair-long",
  slot: "hair",
  skeleton: "humanoid-24",
  legend: { H: ["hair", 1] },
  views: {
    front: {
      anchor: [7, 3],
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
    },
    side: {
      anchor: [7, 3],
      frames: [
        [
          "...HHHHHHHH...",
          ".HHHHHHHHHHHH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHH..",
          "HHHHHHHHH.....",
          "HHHHH.........",
          "HHHHH.........",
          "HHHH..........",
          "HHHH..........",
          "HHHH..........",
          ".HHH..........",
          ".HHH..........",
        ],
      ],
    },
    back: {
      anchor: [7, 3],
      frames: [
        [
          "...HHHHHHHH...",
          ".HHHHHHHHHHHH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          ".HHHHHHHHHHHH.",
          ".HHHHHHHHHHHH.",
          "..HHHHHHHHHH..",
          "..HHHHHHHHHH..",
        ],
      ],
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...HHHHHH...",
          ".HHHHHHHHHH.",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          ".HHHHHHHHHH.",
          ".HHHHHHHHHH.",
          "..HHHHHHHH..",
          "..HHHHHHHH..",
          "..HHHHHHHH..",
          "...HHHHHH...",
          "...HHHHHH...",
          "....HHHH....",
        ],
      ],
    },
  },
};

const hairMohawk: PartDef = {
  id: "hair-mohawk",
  slot: "hair",
  skeleton: "humanoid-24",
  legend: { H: ["hair", 1] },
  views: {
    front: {
      anchor: [2, 5],
      frames: [
        [".HH.", ".HH.", "HHHH", "HHHH", "HHHH", "HHHH", ".HH.", ".HH.", ".HH."],
      ],
    },
    side: {
      anchor: [6, 5],
      frames: [
        [
          "..HH.HH.HH..",
          "..HHHHHHHH..",
          ".HHHHHHHHH..",
          ".HHHHHHH....",
          ".HHHH.......",
          ".HHH........",
        ],
      ],
    },
    back: {
      anchor: [2, 5],
      frames: [
        [".HH.", ".HH.", "HHHH", "HHHH", "HHHH", "HHHH", ".HH.", ".HH.", ".HH."],
      ],
    },
    overhead: {
      anchor: [2, 6],
      frames: [
        [".HH.", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", ".HH."],
      ],
    },
  },
};

const hairPonytail: PartDef = {
  id: "hair-ponytail",
  slot: "hair",
  skeleton: "humanoid-24",
  legend: { H: ["hair", 1] },
  views: {
    front: {
      anchor: [7, 4],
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
    },
    side: {
      anchor: [7, 4],
      frames: [
        [
          "...HHHHHHHH....",
          ".HHHHHHHHHHHH..",
          "HHHHHHHHHHHHH..",
          "HHHHHHHHHHHH...",
          "HHHHHHHHH......",
          "HHHH...........",
          "HHH............",
          ".HHH...........",
          ".HHH...........",
          ".HH............",
          ".HH............",
          "..H............",
        ],
      ],
    },
    back: {
      anchor: [7, 4],
      frames: [
        [
          "...HHHHHHHH...",
          ".HHHHHHHHHHHH.",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          "HHHHHHHHHHHHHH",
          ".HHHHHHHHHHHH.",
          ".....HHHH.....",
          ".....HHHH.....",
          ".....HHHH.....",
          "......HHH.....",
          "......HHH.....",
          "......HH......",
        ],
      ],
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...HHHHHH...",
          ".HHHHHHHHHH.",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          ".HHHHHHHHHH.",
          "....HHHH....",
          "....HHHH....",
          "....HHH.....",
          "....HHH.....",
          "....HH......",
          "....HH......",
        ],
      ],
    },
  },
};

// ---- headwear ------------------------------------------------------------

const hatHelmet: PartDef = {
  id: "hat-helmet",
  slot: "hat",
  skeleton: "humanoid-24",
  covers: ["hair"],
  legend: { M: ["metal", 1], D: ["metal", 0] },
  views: {
    front: {
      anchor: [7, 4],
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
    },
    side: {
      anchor: [7, 4],
      frames: [
        [
          "...MMMMMMMM...",
          ".MMMMMMMMMMMM.",
          "MMMMMMMMMMMMMM",
          "MMMMMMMMMMMMMM",
          "MMMMMMMMMMMMMM",
          "MMMMMMMMMMMMMM",
          "MM.........M..",
          "MM.........M..",
        ],
      ],
    },
    back: {
      anchor: [7, 4],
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
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...MMMMMM...",
          ".MMMMDDMMMM.",
          "MMMMMDDMMMMM",
          "MMMMMDDMMMMM",
          "MMMMMDDMMMMM",
          "MMMMMDDMMMMM",
          "MMMMMDDMMMMM",
          "MMMMMDDMMMMM",
          ".MMMMDDMMMM.",
          "...MMMMMM...",
        ],
      ],
    },
  },
};

const hatCap: PartDef = {
  id: "hat-cap",
  slot: "hat",
  skeleton: "humanoid-24",
  legend: { A: ["outfitA", 1], D: ["outfitA", 0] },
  views: {
    front: {
      anchor: [7, 4],
      frames: [
        [
          "...AAAAAAAA...",
          ".AAAAAAAAAAAA.",
          "AAAAAAAAAAAAAA",
          "AAAAAAAAAAAAAA",
          "DDDDDDDDDDDDDD",
        ],
      ],
    },
    side: {
      anchor: [7, 4],
      frames: [
        [
          "...AAAAAAAA...",
          ".AAAAAAAAAA...",
          "AAAAAAAAAAA...",
          "AAAAAAAAADDDDD",
        ],
      ],
    },
    back: {
      anchor: [7, 4],
      frames: [
        [
          "...AAAAAAAA...",
          ".AAAAAAAAAAAA.",
          "AAAAAAAAAAAAAA",
          "AAAAAAAAAAAAAA",
        ],
      ],
    },
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...AAAAAA...",
          ".AAAAAAAAAA.",
          "AAAAAAAAAAAA",
          "AAAAAAAAAAAA",
          "AAAAAAAAAAAA",
          "AAAAAAAAAAAA",
          "AAAAAAAAAAAA",
          ".AAAAAAAAAA.",
          ".DDDDDDDDDD.",
          "..DDDDDDDD..",
        ],
      ],
    },
  },
};

// ---- torsos --------------------------------------------------------------

function torsoViews(front: string[], side: string[], overhead: PartView): PartDef["views"] {
  return {
    front: { anchor: [5, 0], frames: [front] },
    back: { anchor: [5, 0], frames: [front] },
    side: { anchor: [3, 0], frames: [side] },
    overhead,
  };
}

const torsoTunic: PartDef = {
  id: "torso-tunic",
  slot: "torso",
  skeleton: "humanoid-24",
  legend: { A: ["outfitA", 1], E: ["earth", 1] },
  views: torsoViews(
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
    [
      ".AAAA.",
      "AAAAAA",
      "AAAAAA",
      "AAAAAA",
      "AAAAAA",
      "AAAAAA",
      ".AAAA.",
      ".EEEE.",
      ".AAAA.",
    ],
    {
      anchor: [7, 3],
      frames: [
        [
          "..AAAAAAAAAA..",
          ".AAAAAAAAAAAA.",
          "AAAAAAAAAAAAAA",
          "AAAAAAAAAAAAAA",
          ".AAAAAAAAAAAA.",
          "..AAAAAAAAAA..",
        ],
      ],
    },
  ),
};

const torsoArmor: PartDef = {
  id: "torso-armor",
  slot: "torso",
  skeleton: "humanoid-24",
  legend: { M: ["metal", 1], D: ["metal", 0] },
  views: torsoViews(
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
    [
      ".MMMM.",
      "MMMMMM",
      "MMMMMM",
      "MDMMMM",
      "MMMMMM",
      "MMMMMM",
      ".MMMM.",
      ".MDDM.",
      ".MMMM.",
    ],
    {
      anchor: [7, 3],
      frames: [
        [
          "..MMMMMMMMMM..",
          ".MMMMMMMMMMMM.",
          "MMMDMMMMMMDMMM",
          "MMMDMMMMMMDMMM",
          ".MMMMMMMMMMMM.",
          "..MMMMMMMMMM..",
        ],
      ],
    },
  ),
};

const torsoVest: PartDef = {
  id: "torso-vest",
  slot: "torso",
  skeleton: "humanoid-24",
  legend: { A: ["outfitA", 1], B: ["outfitB", 1], E: ["earth", 1] },
  views: torsoViews(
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
    [
      ".AAAA.",
      "BAAAAB",
      "BAAAAB",
      "BAAAAB",
      "BAAAAB",
      "BAAAAB",
      ".AAAA.",
      ".EEEE.",
      ".AAAA.",
    ],
    {
      anchor: [7, 3],
      frames: [
        [
          "..BBBAAAABBB..",
          ".BBAAAAAAAABB.",
          "BBAAAAAAAAAABB",
          "BBAAAAAAAAAABB",
          ".BBAAAAAAAABB.",
          "..BBBAAAABBB..",
        ],
      ],
    },
  ),
};

const torsoRobe: PartDef = {
  id: "torso-robe",
  slot: "torso",
  skeleton: "humanoid-24",
  legend: { B: ["outfitB", 1], D: ["outfitB", 0] },
  views: torsoViews(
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
    [
      ".BBBB.",
      "BBBBBB",
      "BBBBBB",
      "BBBBBB",
      "BBBBBB",
      "BBBBBB",
      "BBBBBB",
      ".BBBB.",
      ".BBBB.",
      ".BBBB.",
      ".DBBD.",
    ],
    {
      anchor: [8, 3],
      frames: [
        [
          "...BBBBBBBBBB...",
          ".BBBBBBBBBBBBBB.",
          "BBBBBBBBBBBBBBBB",
          "BBBBBBBBBBBBBBBB",
          "BBBBBBBBBBBBBBBB",
          ".BBBBBBBBBBBBBB.",
          "...BBBBBBBBBB...",
        ],
      ],
    },
  ),
};

// ---- legs (variant 0 neutral, 1 forward/planted, 2 lifted/back) -----------

function legViews(front: string[][], side: string[][]): PartDef["views"] {
  return {
    front: { anchor: [1, 0], frames: front },
    back: { anchor: [1, 0], frames: front },
    side: { anchor: [1, 0], frames: side },
    overhead: {
      anchor: [1, 0],
      frames: [
        ["EE.", "EE.", "..."],
        ["EE.", "EE.", "EE."],
        ["EE.", "...", "..."],
      ],
    },
  };
}

const legsPants: PartDef = {
  id: "legs-pants",
  slot: "legs",
  skeleton: "humanoid-24",
  legend: { P: ["outfitB", 1], E: ["earth", 1] },
  views: legViews(
    [
      ["PPP", "PPP", "PPP", "PPP", "PPP", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "PPP", "PPP", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "PPP", "EEE", "EEE", "..."],
    ],
    [
      ["PP..", "PP..", "PP..", "PP..", "PP..", "EE..", "EEE."],
      ["PP..", "PP..", "PP..", ".PP.", ".PP.", ".EE.", ".EEE"],
      ["PP..", "PP..", "P...", "P...", "EE..", "EE..", "...."],
    ],
  ),
};

const legsArmored: PartDef = {
  id: "legs-armored",
  slot: "legs",
  skeleton: "humanoid-24",
  legend: { P: ["outfitB", 1], E: ["metal", 1] },
  views: legViews(
    [
      ["PPP", "PPP", "PPP", "EEE", "EEE", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "EEE", "EEE", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "EEE", "EEE", "EEE", "..."],
    ],
    [
      ["PP..", "PP..", "PP..", "EE..", "EE..", "EE..", "EEE."],
      ["PP..", "PP..", "PP..", ".EE.", ".EE.", ".EE.", ".EEE"],
      ["PP..", "PP..", "P...", "E...", "EE..", "EE..", "...."],
    ],
  ),
};

const legsShorts: PartDef = {
  id: "legs-shorts",
  slot: "legs",
  skeleton: "humanoid-24",
  legend: { P: ["outfitB", 1], S: ["skin", 2], E: ["earth", 1] },
  views: legViews(
    [
      ["PPP", "PPP", "SSS", "SSS", "SSS", "EEE", "EEE"],
      ["PPP", "PPP", "SSS", "SSS", "SSS", "EEE", "EEE"],
      ["PPP", "PPP", "SSS", "SSS", "EEE", "EEE", "..."],
    ],
    [
      ["PP..", "PP..", "SS..", "SS..", "SS..", "EE..", "EEE."],
      ["PP..", "PP..", "SS..", ".SS.", ".SS.", ".EE.", ".EEE"],
      ["PP..", "PP..", "S...", "S...", "EE..", "EE..", "...."],
    ],
  ),
};

// ---- arms (variant 0 neutral, 1 bent, 2 extended) -------------------------

function armViews(frames: string[][]): PartDef["views"] {
  const v: PartView = { anchor: [1, 0], frames };
  return {
    front: v,
    back: v,
    side: v,
    overhead: { anchor: [1, 1], frames: [["SS", "SS"]] },
  };
}

const armsBare: PartDef = {
  id: "arms-bare",
  slot: "arms",
  skeleton: "humanoid-24",
  legend: { S: ["skin", 2] },
  views: armViews([
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS"],
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "..."],
    ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS"],
  ]),
};

const armsSleeved: PartDef = {
  id: "arms-sleeved",
  slot: "arms",
  skeleton: "humanoid-24",
  legend: { A: ["outfitA", 1], S: ["skin", 2] },
  views: armViews([
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "SSS"],
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "..."],
    ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "SSS"],
  ]),
};

// ---- held items (optional slot; configurable; never floating) --------------

function itemViews(upright: PartView, overhead: PartView): PartDef["views"] {
  return {
    front: upright,
    side: upright,
    // Slung across the back: same art, drawn behind everything.
    back: { ...upright, z: 8 },
    overhead,
  };
}

const itemSword: PartDef = {
  id: "item-sword",
  slot: "item",
  skeleton: "humanoid-24",
  legend: { L: ["metal", 2], M: ["metal", 1], E: ["earth", 1], G: ["celestial", 1] },
  views: itemViews(
    {
      anchor: [1, 9],
      frames: [
        [".L.", "LM.", "LM.", "LM.", "LM.", "LM.", "LM.", "LM.", "EEE", ".E.", ".E.", ".G."],
      ],
    },
    {
      anchor: [0, 4],
      frames: [["....L", "...M.", "..M..", ".M...", "E...."]],
    },
  ),
};

const itemStaff: PartDef = {
  id: "item-staff",
  slot: "item",
  skeleton: "humanoid-24",
  legend: { G: ["outfitB", 2], E: ["earth", 1] },
  views: itemViews(
    {
      anchor: [1, 11],
      frames: [
        [".G.", "GGG", ".G.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E.", ".E."],
      ],
    },
    {
      anchor: [0, 5],
      frames: [[".....G", "....E.", "...E..", "..E...", ".E....", "E....."]],
    },
  ),
};

const itemAxe: PartDef = {
  id: "item-axe",
  slot: "item",
  skeleton: "humanoid-24",
  legend: { M: ["metal", 1], E: ["earth", 1] },
  views: itemViews(
    {
      anchor: [1, 9],
      frames: [
        [".MMM", ".MMM", ".MM.", ".E..", ".E..", ".E..", ".E..", ".E..", ".E..", ".E..", ".E..", ".E.."],
      ],
    },
    {
      anchor: [0, 5],
      frames: [["...MMM", "....MM", "...E..", "..E...", ".E....", "E....."]],
    },
  ),
};

// ---- blob-16 (facing-agnostic) --------------------------------------------

function allFacings(view: PartView): PartDef["views"] {
  return { front: view, side: view, back: view, overhead: view };
}

const blobBodyView: PartView = {
  anchor: [7, 9],
  frameAnchors: [null, [8, 7], [6, 11]],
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

const blobBody: PartDef = {
  id: "blob-body",
  slot: "body",
  skeleton: "blob-16",
  legend: { F: ["foliage", 2] },
  views: allFacings(blobBodyView),
};

const blobBodySpiked: PartDef = {
  id: "blob-body-spiked",
  slot: "body",
  skeleton: "blob-16",
  legend: { F: ["outfitA", 1], K: ["outfitA", 0] },
  views: allFacings({
    anchor: [7, 9],
    frameAnchors: [null, [8, 7], [6, 11]],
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
  }),
};

const faceDots: PartDef = {
  id: "face-dots",
  slot: "face",
  skeleton: "blob-16",
  legend: { I: ["ink", 0] },
  views: allFacings({ anchor: [3, 0], frames: [["I....I"]] }),
};

const faceHappy: PartDef = {
  id: "face-happy",
  slot: "face",
  skeleton: "blob-16",
  legend: { I: ["ink", 0] },
  views: allFacings({ anchor: [3, 0], frames: [["I....I", "..II.."]] }),
};

export const PART_LIBRARY: PartDef[] = [
  headRound,
  headSquare,
  hairSpiky,
  hairBob,
  hairLong,
  hairMohawk,
  hairPonytail,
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
