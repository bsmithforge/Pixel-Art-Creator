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

// 3/4 top-down head: 10 wide (narrower than the 16-wide shoulders) and 11 tall,
// with the eyes low in the face — the standard cue that a top-down character is
// facing "down-screen" while you still look down on the crown. Hair covers the
// top ~6 rows, so the face rows below it stay readable.
const headOverhead: PartView = {
  anchor: [5, 6],
  frames: [
    [
      "...SSSS...",
      ".SSSSSSSS.",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      "SSSSSSSSSS",
      ".SISSSSIS.",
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
    // A 1px nose at eye level is what turns a profile from a ball into a face.
    side: {
      anchor: [6, 10],
      frames: [
        [
          "..SSSSSSSS...",
          ".SSSSSSSSSS..",
          "SSSSSSSSSSSS.",
          "SSSSSSSSSSSS.",
          "SSSSSSSSSSSS.",
          "SSSSSSSSSSSS.",
          "SSSSSSSSSISSS",
          "SSSSSSSSSSSS.",
          ".SSSSSSSSSS..",
          "..SSSSSSSS...",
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
    // Crown only — stops above the eye line (cell y16) so the face reads.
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
          "HH.HHHHHH.HH",
          "H..........H",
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
    // Crown plus short side locks that frame the face without covering it.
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
          "HH.HHHHHH.HH",
          "HH........HH",
          "H..........H",
          "H..........H",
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
    // Long hair falls past the shoulders on both sides of an open face.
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
          "HH.HHHHHH.HH",
          "HH........HH",
          "HH........HH",
          "HH........HH",
          "H..........H",
          "H..........H",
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
    // A strip along the crown's midline, stopping short of the face.
    overhead: {
      anchor: [2, 6],
      frames: [[".HH.", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", "HHHH", ".HH."]],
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
    // Crown plus a tail running north — away from the camera, since the
    // 3/4 top-down character faces down-screen.
    overhead: {
      anchor: [6, 8],
      frames: [
        [
          ".....HH.....",
          ".....HH.....",
          "...HHHHHH...",
          ".HHHHHHHHHH.",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HHHHHHHHHHHH",
          "HH.HHHHHH.HH",
          "H..........H",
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
    // A full helm legitimately covers the face from above — the visor slit
    // lands on the eye line so it still reads as a head, not a dome.
    overhead: {
      anchor: [6, 6],
      frames: [
        [
          "...MMMMMM...",
          ".MMMMMMMMMM.",
          "MMMMMMMMMMMM",
          "MMMMMMMMMMMM",
          "MMMMMMMMMMMM",
          "MMMMMMMMMMMM",
          "MMMMMMMMMMMM",
          "MMMMMMMMMMMM",
          ".MMDDDDDDMM.",
          ".MMMMMMMMMM.",
          "..MMMMMMMM..",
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
    // Crown plus a brim thrown forward (south) — from above a cap brim does
    // shade the eyes, which is the correct read rather than a bug.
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

// Side torsos are 8 wide (body depth vs the 10-wide front) anchored at [4,0]:
// wide enough that the 2px near arm hanging at its front edge leaves real
// torso showing. At 6 wide the arm covered all but one column of outfit.
function torsoViews(front: string[], side: string[], overhead: PartView): PartDef["views"] {
  return {
    front: { anchor: [5, 0], frames: [front] },
    back: { anchor: [5, 0], frames: [front] },
    side: { anchor: [4, 0], frames: [side] },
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
      "..AAAA..",
      ".AAAAAA.",
      "AAAAAAAA",
      "AAAAAAAA",
      "AAAAAAAA",
      ".AAAAAA.",
      ".AAAAAA.",
      ".EEEEEE.",
      ".AAAAAA.",
    ],
    {
      anchor: [8, 3],
      frames: [
        [
          "....AAAAAAAA....",
          "..AAAAAAAAAAAA..",
          ".AAAAAAAAAAAAAA.",
          "AAAAAAAAAAAAAAAA",
          "AAAAAAAAAAAAAAAA",
          ".AAAAAAAAAAAAAA.",
          "..AAAAAAAAAAAA..",
          "....AAAAAAAA....",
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
      "..MMMM..",
      ".MMMMMM.",
      "MMMMMMMM",
      "MMDMMMMM",
      "MMMMMMMM",
      ".MMMMMM.",
      ".MDMMMM.",
      ".MMMMMM.",
      ".MMMMMM.",
    ],
    {
      anchor: [8, 3],
      frames: [
        [
          "....MMMMMMMM....",
          "..MMMMMMMMMMMM..",
          ".MMMMMDDDDMMMMM.",
          "MMMMMMDDDDMMMMMM",
          "MMMMMMDDDDMMMMMM",
          ".MMMMMDDDDMMMMM.",
          "..MMMMMMMMMMMM..",
          "....MMMMMMMM....",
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
      "..AAAA..",
      ".BAAAAB.",
      "BBAAAABB",
      "BBAAAABB",
      "BBAAAABB",
      ".BAAAAB.",
      ".BAAAAB.",
      ".EEEEEE.",
      ".AAAAAA.",
    ],
    {
      anchor: [8, 3],
      frames: [
        [
          "....BBBBBBBB....",
          "..BBBAAAAAABBB..",
          ".BBBAAAAAAAABBB.",
          "BBBAAAAAAAAAABBB",
          "BBBAAAAAAAAAABBB",
          ".BBBAAAAAAAABBB.",
          "..BBBAAAAAABBB..",
          "....BBBBBBBB....",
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
      "..BBBB..",
      ".BBBBBB.",
      "BBBBBBBB",
      "BBBBBBBB",
      "BBBBBBBB",
      "BBBBBBBB",
      ".BBBBBB.",
      ".BBBBBB.",
      ".BBBBBB.",
      ".BBBBBB.",
      ".DBBBBD.",
    ],
    {
      anchor: [8, 3],
      frames: [
        [
          "...BBBBBBBBBB...",
          "..BBBBBBBBBBBB..",
          ".BBBBBBBBBBBBBB.",
          "BBBBBBBBBBBBBBBB",
          "BBBBBBBBBBBBBBBB",
          "BBBBBBBBBBBBBBBB",
          ".BBBBBBBBBBBBBB.",
          "..BBBBBBBBBBBB..",
          "...BBBBBBBBBB...",
        ],
      ],
    },
  ),
};

// ---- legs (variant 0 neutral, 1 planted, 2 lifted, 3 mid-stride) ----------
//
// Every variant must differ from every other, in every view. In v2 the front
// variants 0 and 1 were byte-identical for all three leg parts, so the whole
// frontal walk cycle came down to "one leg is a pixel shorter, alternating".
// A frontal stride has no depth axis to work with, so the variants trade rows:
// planted drops the boot a row, lifted raises the whole foot clear.

// Side legs are 3 wide (leg + a toe pointing forward) and sit at x9–11 / x12–14
// so the near and far leg stay separate shapes instead of merging into one
// 6-wide block. Overhead legs are just the feet peeking below the torso.
function legViews(front: string[][], side: string[][], overhead: string[][]): PartDef["views"] {
  return {
    front: { anchor: [1, 0], frames: front },
    back: { anchor: [1, 0], frames: front },
    side: { anchor: [1, 0], frames: side },
    overhead: { anchor: [1, 0], frames: overhead },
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
      ["PPP", "PPP", "PPP", "PPP", "EEE", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "PPP", "EEE", "EEE", "..."],
    ],
    [
      ["PP.", "PP.", "PP.", "PP.", "PP.", "EE.", "EEE"],
      ["PP.", "PP.", ".PP", ".PP", ".PP", ".EE", ".EE"],
      ["PP.", "PP.", "PP.", "P..", "E..", "EE.", "..."],
    ],
    [
      ["EE.", "EE.", "EE."],
      ["EE.", "EE.", "EEE"],
      ["EE.", "EE.", "..."],
      ["EE.", "EEE", "..."],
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
      ["PPP", "PPP", "EEE", "EEE", "EEE", "EEE", "EEE"],
      ["PPP", "PPP", "PPP", "EEE", "EEE", "EEE", "..."],
    ],
    [
      ["PP.", "PP.", "PP.", "EE.", "EE.", "EE.", "EEE"],
      ["PP.", "PP.", ".PP", ".EE", ".EE", ".EE", ".EE"],
      ["PP.", "PP.", "PP.", "E..", "EE.", "EE.", "..."],
    ],
    [
      ["EE.", "EE.", "EE."],
      ["EE.", "EE.", "EEE"],
      ["EE.", "EE.", "..."],
      ["EE.", "EEE", "..."],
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
      ["PPP", "PPP", "SSS", "SSS", "EEE", "EEE", "EEE"],
      ["PPP", "PPP", "SSS", "SSS", "EEE", "EEE", "..."],
    ],
    [
      ["PP.", "PP.", "SS.", "SS.", "SS.", "EE.", "EEE"],
      ["PP.", "PP.", "SS.", ".SS", ".SS", ".EE", ".EE"],
      ["PP.", "PP.", "SS.", "S..", "EE.", "EE.", "..."],
    ],
    [
      ["EE.", "EE.", "EE."],
      ["EE.", "EE.", "EEE"],
      ["EE.", "EE.", "..."],
      ["EE.", "EEE", "..."],
    ],
  ),
};

// ---- arms (variant 0 neutral, 1 raised, 2 swung back) ---------------------
//
// Variant 2 used to be a byte-copy of variant 0, so half the arm swing in every
// walk cycle was a no-op. It now angles the forearm inward from the elbow —
// which mirrors correctly for the opposite arm, so both hands swing toward the
// body's centre line rather than both drifting the same way across the screen.

// A profile arm is 2 wide, not 3: at 3 it covered the whole side torso. The
// overhead arm is a real limb (shoulder → forearm) down the torso's side
// rather than the 2×2 dot that made the top-down view read as a blob.
function armViews(front: string[][], side: string[][], overhead: string[][]): PartDef["views"] {
  const v: PartView = { anchor: [1, 0], frames: front };
  return {
    front: v,
    back: v,
    side: { anchor: [1, 0], frames: side },
    overhead: { anchor: [1, 1], frames: overhead },
  };
}

const armsBare: PartDef = {
  id: "arms-bare",
  slot: "arms",
  skeleton: "humanoid-24",
  legend: { S: ["skin", 2] },
  views: armViews(
    [
      ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS"],
      ["SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "SSS", "..."],
      ["SSS", "SSS", "SSS", "SSS", "SSS", ".SS", ".SS", ".SS"],
    ],
    [
      ["SS", "SS", "SS", "SS", "SS", "SS", "SS", "SS"],
      ["SS", "SS", "SS", "SS", "SS", "SS", "SS", ".."],
      ["SS", "SS", "SS", "SS", "SS", "S.", "S.", "S."],
    ],
    [["SSS", "SSS", ".SS", ".SS", ".SS"]],
  ),
};

const armsSleeved: PartDef = {
  id: "arms-sleeved",
  slot: "arms",
  skeleton: "humanoid-24",
  legend: { A: ["outfitA", 1], S: ["skin", 2] },
  views: armViews(
    [
      ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "SSS"],
      ["AAA", "AAA", "AAA", "SSS", "SSS", "SSS", "SSS", "..."],
      ["AAA", "AAA", "AAA", "SSS", "SSS", ".SS", ".SS", ".SS"],
    ],
    [
      ["AA", "AA", "AA", "SS", "SS", "SS", "SS", "SS"],
      ["AA", "AA", "AA", "SS", "SS", "SS", "SS", ".."],
      ["AA", "AA", "AA", "SS", "SS", "S.", "S.", "S."],
    ],
    [["AAA", "AAA", ".SS", ".SS", ".SS"]],
  ),
};

// ---- held items (optional slot; configurable; never floating) --------------

// Every facing gets purpose-drawn art, because one upright stamp reused for
// all four is what made weapons look broken:
//   front    — held upright at the right hand; the stamp's anchor is the GRIP,
//              which lands on the hand so the weapon occludes the fingers.
//   side     — angled up-and-forward so the blade clears the head entirely
//              (an upright blade collides with a chibi's 12-wide skull).
//   back     — slung diagonally across the spine, drawn under the whole body
//              (LPC's `universal_behind`): only the hilt above one shoulder and
//              the tip below the opposite hip break the silhouette.
//   overhead — foreshortened, seen from above, gripped at the hand.
// Depth comes from the skeleton anchor (Z_IN_HAND / Z_SLUNG), never per-view.
function itemViews(
  front: PartView,
  side: PartView,
  back: PartView,
  overhead: PartView,
): PartDef["views"] {
  return { front, side, back, overhead };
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
      anchor: [1, 7],
      frames: [
        [".....L", "....LM", "...LM.", "..LM..", ".LM...", "EEE...", ".E....", ".E....", ".G...."],
      ],
    },
    {
      anchor: [7, 6],
      frames: [
        [
          "...............G",
          "..............EE",
          ".............EE.",
          "............EE..",
          "..........MMM...",
          "..........MM....",
          ".........MM.....",
          "........MM......",
          ".......MM.......",
          "......MM........",
          ".....MM.........",
          "....MM..........",
          "...MM...........",
          "..MM............",
          ".MM.............",
        ],
      ],
    },
    {
      anchor: [1, 0],
      frames: [[".EE.", ".MM.", ".MM.", ".MM.", ".MM.", "..G."]],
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
      anchor: [1, 7],
      frames: [
        ["....GG", "...EE.", "...E..", "..E...", "..E...", ".E....", ".E....", ".E....", ".E...."],
      ],
    },
    {
      anchor: [7, 6],
      frames: [
        [
          "...............G",
          "..............EE",
          ".............EE.",
          "............EE..",
          "...........EE...",
          "..........EE....",
          ".........EE.....",
          "........EE......",
          ".......EE.......",
          "......EE........",
          ".....EE.........",
          "....EE..........",
          "...EE...........",
          "..EE............",
          ".EE.............",
        ],
      ],
    },
    {
      anchor: [1, 0],
      frames: [[".EE.", ".EE.", ".EE.", ".EE.", ".EE.", ".GG."]],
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
      anchor: [1, 7],
      frames: [
        ["...MMM", "...MMM", "...EM.", "..E...", "..E...", ".E....", ".E....", ".E....", ".E...."],
      ],
    },
    {
      anchor: [7, 6],
      frames: [
        [
          "............MMMM",
          "............MMMM",
          ".............EE.",
          "............EE..",
          "...........EE...",
          "..........EE....",
          ".........EE.....",
          "........EE......",
          ".......EE.......",
          "......EE........",
          ".....EE.........",
          "....EE..........",
          "...EE...........",
          "..EE............",
          ".EE.............",
        ],
      ],
    },
    {
      anchor: [1, 0],
      frames: [[".MM.", "MMMM", ".EE.", ".EE.", ".EE.", ".EE."]],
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
