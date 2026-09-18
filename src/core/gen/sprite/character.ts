// A character is what the seed rolls and the sliders override.
//
// Every field here is a knob on the body plan, the raster or the palette —
// nothing is a stored drawing. `rollCharacter` is deterministic per seed, so
// a seed IS a character; `resolveCharacter` lets any recipe pin individual
// fields on top of that roll, which is what makes a preset "designed":
// a seed plus a handful of chosen overrides, still fully manipulable.

import { Rng } from "../../rng";
import { bool, num, str, type GenParams } from "../types";
import { HAIR_COLORS, SKIN_TONES } from "./appearance";

export const HAIR_STYLES = [
  { id: "short", label: "Short crop" },
  { id: "swept", label: "Swept back" },
  { id: "spiky", label: "Spiky" },
  { id: "long", label: "Long" },
  { id: "ponytail", label: "Ponytail" },
  { id: "mohawk", label: "Mohawk" },
  { id: "bald", label: "Bald" },
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number]["id"];

/**
 * Face marks at a 9×8 head, per the small-sprite references (Sandro Maglione
 * "Pixel art eyes", Pixnote character guide, Derek Yu): eyes are a single
 * pixel, a two-pixel vertical stack (the 16-bit standard), a 2×2 with a light
 * top row, or a two-pixel horizontal line (reads older / unimpressed); a brow
 * is one dark pixel above the eye; a mouth is at most a straight 1–2px line
 * (never a curve); there is no nose; hair carries identity, so the eye line
 * sits in the same place on every head.
 */
export const EYE_STYLES = ["dot", "stacked", "lit", "line"] as const;
export const BROW_STYLES = ["none", "flat"] as const;
export const MOUTH_STYLES = ["none", "line"] as const;
export const JAW_STYLES = ["square", "narrow"] as const;

export interface Face {
  eyes: (typeof EYE_STYLES)[number];
  brow: (typeof BROW_STYLES)[number];
  mouth: (typeof MOUTH_STYLES)[number];
  jaw: (typeof JAW_STYLES)[number];
}

export interface Character {
  skinTone: string;
  skinCustomColor: string;
  hairColor: string;
  hairCustomColor: string;
  hairStyle: HairStyle;
  femaleBody: boolean;
  /** Figure height in pixels (feet stay on the shared ground row). */
  height: number;
  /** 0 = slight, 1 = heavy. Scales every muscle mass. */
  muscleSize: number;
  /** 0 = smooth, 1 = every placed definition pixel at full strength. */
  muscleDefinition: number;
  /** Chest depth and width; on a female frame also the bust. 0–1. */
  chestSize: number;
  /** Belly: 0 hollow waist, 0.5 straight, 1 a gut past the chest. 0–1. */
  gutSize: number;
  /** Seat swell behind and pelvis width. 0–1. */
  buttSize: number;
  /** Multiplier on both arm segments; 1 = wrists level with the crotch. */
  armLength: number;
  /** Multiplier on the legs' share of the height; the trunk absorbs the difference. */
  legLength: number;
  /** Multiplier on shoulder span; 1 = 16px on a 40px figure. */
  shoulderWidth: number;
  /** Multiplier on head height; 1 = 8 rows on a 40px figure (5 heads). */
  headSize: number;
  /** 0 slouch … 1 proud. */
  posture: number;
  face: Face;
}

export const RANGES = {
  height: { min: 34, max: 44 },
  muscleSize: { min: 0, max: 1 },
  muscleDefinition: { min: 0, max: 1 },
  chestSize: { min: 0, max: 1 },
  gutSize: { min: 0, max: 1 },
  buttSize: { min: 0, max: 1 },
  armLength: { min: 0.85, max: 1.15 },
  legLength: { min: 0.85, max: 1.15 },
  shoulderWidth: { min: 0.85, max: 1.15 },
  headSize: { min: 0.9, max: 1.45 },
  posture: { min: 0, max: 1 },
} as const;

const clamp = (v: number, { min, max }: { min: number; max: number }): number => Math.min(max, Math.max(min, v));
const roundTo = (v: number, step: number): number => Math.round(v / step) * step;

/** The character a seed produces before any override. */
export function rollCharacter(seed: string): Character {
  const rng = new Rng(`${seed}/character`);
  const pick = <T,>(items: readonly T[], label: string): T => rng.sub(label).pick(items as T[]);
  const female = rng.sub("frame").chance(0.5);
  // Muscle and shoulders lean with the frame; every other ratio is independent
  // so lanky, stocky and long-legged builds all show up in a cast.
  const muscle = clamp(rng.sub("muscle").float(0, 1) * (female ? 0.85 : 1), RANGES.muscleSize);
  return {
    skinTone: pick(SKIN_TONES, "skin").id,
    skinCustomColor: "#c78960",
    hairColor: pick(HAIR_COLORS, "hairColor").id,
    hairCustomColor: "#5a3b32",
    hairStyle: pick(HAIR_STYLES, "hairStyle").id,
    femaleBody: female,
    height: rng.sub("height").int(RANGES.height.min, RANGES.height.max),
    muscleSize: roundTo(muscle, 0.05),
    muscleDefinition: roundTo(rng.sub("definition").float(0.2, 1), 0.05),
    chestSize: roundTo(clamp(rng.sub("chest").float(0.3, 0.8) + (female ? 0.15 : 0) + (muscle - 0.5) * 0.2, RANGES.chestSize), 0.05),
    gutSize: roundTo(clamp(rng.sub("gut").float(0, 0.7) - (muscle - 0.5) * 0.3, RANGES.gutSize), 0.05),
    buttSize: roundTo(clamp(rng.sub("butt").float(0.2, 0.8) + (female ? 0.2 : 0), RANGES.buttSize), 0.05),
    armLength: roundTo(rng.sub("arms").float(RANGES.armLength.min, RANGES.armLength.max), 0.05),
    legLength: roundTo(rng.sub("legs").float(RANGES.legLength.min, RANGES.legLength.max), 0.05),
    shoulderWidth: roundTo(clamp(rng.sub("shoulders").float(0.9, 1.1) + (female ? -0.05 : 0.03), RANGES.shoulderWidth), 0.05),
    // Well above the 5-head reference: a 16-bit hero head is ~4 heads' worth
    // of stature (Slynyrd's 26×32 dummy, Chrono Trigger), so the roll lives
    // between 1.15 and 1.35 (9–11 rows on a 40px figure).
    headSize: roundTo(rng.sub("head").float(1.15, 1.35), 0.05),
    posture: roundTo(rng.sub("posture").float(0.35, 0.9), 0.05),
    face: {
      eyes: pick(EYE_STYLES, "eyes"),
      brow: pick(BROW_STYLES, "brow"),
      mouth: rng.sub("mouth").chance(0.35) ? "line" : "none",
      jaw: female ? (rng.sub("jaw").chance(0.7) ? "narrow" : "square") : pick(JAW_STYLES, "jaw"),
    },
  };
}

/** Seed roll with explicit recipe params pinned on top. */
export function resolveCharacter(seed: string, params: GenParams): Character {
  const base = rollCharacter(seed);
  const has = (key: string): boolean => params[key] !== undefined && params[key] !== "auto";
  const numeric = <K extends keyof typeof RANGES>(key: K): number =>
    has(key) ? clamp(num(params[key], base[key]), RANGES[key]) : base[key];
  const choice = <T extends string>(key: string, options: readonly T[], fallback: T): T =>
    has(key) && options.includes(str(params[key]) as T) ? (str(params[key]) as T) : fallback;
  return {
    skinTone: choice("skinTone", [...SKIN_TONES.map((s) => s.id), "custom"], base.skinTone),
    skinCustomColor: has("skinCustomColor") ? str(params.skinCustomColor) : base.skinCustomColor,
    hairColor: choice("hairColor", [...HAIR_COLORS.map((h) => h.id), "custom"], base.hairColor),
    hairCustomColor: has("hairCustomColor") ? str(params.hairCustomColor) : base.hairCustomColor,
    hairStyle: choice("hairStyle", HAIR_STYLES.map((h) => h.id), base.hairStyle),
    femaleBody: has("femaleBody") ? bool(params.femaleBody) : base.femaleBody,
    height: Math.round(numeric("height")),
    muscleSize: numeric("muscleSize"),
    muscleDefinition: numeric("muscleDefinition"),
    chestSize: numeric("chestSize"),
    gutSize: numeric("gutSize"),
    buttSize: numeric("buttSize"),
    armLength: numeric("armLength"),
    legLength: numeric("legLength"),
    shoulderWidth: numeric("shoulderWidth"),
    headSize: numeric("headSize"),
    posture: numeric("posture"),
    face: {
      eyes: choice("eyes", EYE_STYLES, base.face.eyes),
      brow: choice("brow", BROW_STYLES, base.face.brow),
      mouth: choice("mouth", MOUTH_STYLES, base.face.mouth),
      jaw: choice("jaw", JAW_STYLES, base.face.jaw),
    },
  };
}

/** Recipe params that reproduce a character exactly (every field pinned). */
export function characterParams(c: Character): GenParams {
  return {
    skinTone: c.skinTone, skinCustomColor: c.skinCustomColor, hairColor: c.hairColor,
    hairCustomColor: c.hairCustomColor, hairStyle: c.hairStyle, femaleBody: c.femaleBody,
    height: c.height, muscleSize: c.muscleSize, muscleDefinition: c.muscleDefinition,
    chestSize: c.chestSize, gutSize: c.gutSize, buttSize: c.buttSize, armLength: c.armLength, legLength: c.legLength,
    shoulderWidth: c.shoulderWidth, headSize: c.headSize, posture: c.posture, eyes: c.face.eyes, brow: c.face.brow, mouth: c.face.mouth, jaw: c.face.jaw,
  };
}

/** Keys the character owns; the UI clears exactly these on "reset look". */
export const CHARACTER_PARAM_KEYS = Object.keys(characterParams(rollCharacter("keys"))) as (keyof ReturnType<typeof characterParams>)[];

/**
 * Designed starting points: a seed plus the few overrides that make the
 * archetype. Everything else still comes from the seed and every field stays
 * editable, so a preset is a head start, not a fixed drawing.
 */
export interface CharacterPreset {
  id: string;
  label: string;
  seed: string;
  params: GenParams;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  { id: "knight", label: "Knight", seed: "knight-oath", params: { femaleBody: false, muscleSize: 0.8, chestSize: 0.8, gutSize: 0.15, shoulderWidth: 1.1, hairStyle: "short", jaw: "square", eyes: "stacked" } },
  { id: "ranger", label: "Ranger", seed: "ranger-pine", params: { femaleBody: true, muscleSize: 0.45, legLength: 1.1, armLength: 1.05, hairStyle: "ponytail", eyes: "line" } },
  { id: "brawler", label: "Brawler", seed: "brawler-iron", params: { femaleBody: false, muscleSize: 1, chestSize: 0.9, gutSize: 0.7, buttSize: 0.5, shoulderWidth: 1.15, height: 42, hairStyle: "bald", brow: "flat", mouth: "line" } },
  { id: "rogue", label: "Rogue", seed: "rogue-ash", params: { muscleSize: 0.3, chestSize: 0.35, gutSize: 0.2, height: 38, armLength: 1.1, hairStyle: "swept", eyes: "line", mouth: "line" } },
  { id: "sage", label: "Sage", seed: "sage-silver", params: { muscleSize: 0.15, muscleDefinition: 0.2, chestSize: 0.3, gutSize: 0.55, height: 40, hairColor: "silver", hairStyle: "long", brow: "flat" } },
  { id: "berserker", label: "Berserker", seed: "berserker-red", params: { femaleBody: false, muscleSize: 0.9, chestSize: 0.85, gutSize: 0.45, buttSize: 0.6, height: 44, hairColor: "auburn", hairStyle: "mohawk", brow: "flat" } },
];
