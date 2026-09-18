import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl, type Ramp } from "../../palette";
import type { StyleProfile } from "../../style/profile";
import type { GenParams } from "../types";
import { str } from "../types";

export interface CharacterColor {
  id: string;
  label: string;
  swatch: string;
  colors: string[];
}

export const SKIN_TONES: CharacterColor[] = [
  { id: "porcelain", label: "Porcelain", swatch: "#f2c6ad", colors: ["#6e3734", "#a75f50", "#d88f72", "#f2c6ad"] },
  { id: "light", label: "Light", swatch: "#e6ad83", colors: ["#68382d", "#9d5b45", "#ca8060", "#e6ad83"] },
  { id: "medium", label: "Medium", swatch: "#c78960", colors: ["#563528", "#81513a", "#a96b49", "#c78960"] },
  { id: "tan", label: "Tan", swatch: "#aa7048", colors: ["#492d24", "#684331", "#89583d", "#aa7048"] },
  { id: "deep", label: "Deep", swatch: "#805138", colors: ["#321f1c", "#4a3026", "#63402f", "#805138"] },
  { id: "dark", label: "Dark", swatch: "#60402f", colors: ["#25191a", "#352522", "#493127", "#60402f"] },
];

export const HAIR_COLORS: CharacterColor[] = [
  { id: "raven", label: "Raven", swatch: "#302d3d", colors: ["#13121b", "#1e1d29", "#302d3d", "#4a465b"] },
  { id: "espresso", label: "Espresso", swatch: "#5a3b32", colors: ["#211719", "#362522", "#5a3b32", "#805848"] },
  { id: "chestnut", label: "Chestnut", swatch: "#87513c", colors: ["#321d20", "#563026", "#87513c", "#b97855"] },
  { id: "auburn", label: "Auburn", swatch: "#a75338", colors: ["#3b1d22", "#682d28", "#a75338", "#d47b50"] },
  { id: "copper", label: "Copper", swatch: "#d2793e", colors: ["#512622", "#8b4429", "#d2793e", "#efa65c"] },
  { id: "golden", label: "Golden", swatch: "#e2b85b", colors: ["#564126", "#8c6b32", "#c99a45", "#e2c66f"] },
  { id: "silver", label: "Silver", swatch: "#b8b6c2", colors: ["#393842", "#62616d", "#8f8e99", "#c5c3cd"] },
];

function pick(options: CharacterColor[], requested: string, fallback: string): CharacterColor {
  return options.find(option => option.id === requested)
    ?? options.find(option => option.id === fallback)!;
}

const validHex = (value: string): boolean => /^#[0-9a-f]{6}$/i.test(value);

/** Build an ordered four-shade ramp around a user-picked base colour. */
export function customColorRamp(base: string, fallback: string): string[] {
  const safe = validHex(base) ? base : fallback;
  const [h, s, rawL] = rgbToHsl(...hexToRgb(safe));
  // Preserve hue while keeping enough room for readable shadows/highlights,
  // even when the native picker is dragged to pure black or white.
  const l = Math.max(0.12, Math.min(0.78, rawL));
  const lightness = [Math.max(0.03, l * 0.38), Math.max(0.07, l * 0.68), l, Math.min(0.95, l + 0.2)];
  return lightness.map((level, index) => rgbToHex(...hslToRgb(
    h + (index - 1.5) * 4,
    Math.max(0, Math.min(1, s + (1.5 - index) * 0.035)),
    level,
  )));
}

/** Adds character-only ramps without mutating the shared project style. */
export function characterStyle(style: StyleProfile, params: GenParams): StyleProfile {
  const skin = pick(SKIN_TONES, str(params.skinTone), "medium");
  const hair = pick(HAIR_COLORS, str(params.hairColor), "espresso");
  const skinColors = str(params.skinTone) === "custom"
    ? customColorRamp(str(params.skinCustomColor), "#c78960") : skin.colors;
  const hairColors = str(params.hairColor) === "custom"
    ? customColorRamp(str(params.hairCustomColor), "#5a3b32") : hair.colors;
  const custom: Ramp[] = [
    { name: "character-skin", colors: skinColors },
    { name: "character-hair", colors: hairColors },
  ];
  return {
    ...style,
    ramps: [...style.ramps.filter(ramp => !custom.some(item => item.name === ramp.name)), ...custom],
    roles: { ...style.roles, skin: "character-skin", hair: "character-hair" },
  };
}
