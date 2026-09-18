import { str, type Generator, type LayerResult, type ParamSpec } from "../types";
import { characterStyle, HAIR_COLORS, SKIN_TONES } from "./appearance";
import { bodyPlanFor, CELL_HEIGHTS, DEFAULT_CELL_HEIGHT } from "./body";
import {
  BROW_STYLES, EYE_STYLES, HAIR_FRINGES, HAIR_PRESETS, HAIR_TAILS, HAIR_TOPS, JAW_STYLES, MOUTH_STYLES, RANGES,
  resolveCharacter,
} from "./character";
import { FACINGS, type Facing } from "./facing";
import { guidesFor, rigAnimation, RIG_ANIMATION_IDS, type RigAnimationId } from "./rig";
import { renderRiggedFrame } from "./rigged";

const title = (s: string): string => s[0].toUpperCase() + s.slice(1);

export const characterSprite: Generator = {
  id: "character-sprite", name: "Character Sprite", category: "sprite",
  // Defaults come from the RESOLVED character (the seed's roll with the
  // params already pinned on top), so an untouched control follows the seed
  // and dependent controls follow a pinned choice — picking a hair preset
  // makes every hair field default to that preset, not to the seed's hair.
  // The UI merges every default into the params it renders with, so
  // defaults must never disagree with what the generator would resolve.
  schema: (params, seed): ParamSpec[] => {
    const c = resolveCharacter(seed, params);
    const ratio = (key: keyof typeof RANGES, label: string, help: string, step = 0.05): ParamSpec => ({
      key, label, type: "float", group: "Build", advanced: true, help,
      min: RANGES[key].min, max: RANGES[key].max, step, default: c[key],
    });
    const choice = (key: string, label: string, options: readonly string[], value: string): ParamSpec => ({
      key, label, type: "enum", group: "Face", advanced: true, default: value,
      options: options.map((v) => ({ value: v, label: title(v) })),
    });
    return [
      { key: "skinTone", label: "Skin tone", type: "enum", group: "Look", default: c.skinTone,
        options: [...SKIN_TONES.map(({ id: value, label, swatch: color }) => ({ value, label, color })),
          { value: "custom", label: "Custom", color: str(params.skinCustomColor, c.skinCustomColor), custom: true }] },
      ...(str(params.skinTone) === "custom" ? [{ key: "skinCustomColor", label: "Custom skin colour", type: "color" as const,
        group: "Look", default: c.skinCustomColor }] : []),
      { key: "hairStyle", label: "Hair", type: "enum", group: "Look", default: c.hairStyle,
        options: HAIR_PRESETS.map(({ id: value, label }) => ({ value, label })) },
      { key: "hairColor", label: "Hair colour", type: "enum", group: "Look", default: c.hairColor,
        options: [...HAIR_COLORS.map(({ id: value, label, swatch: color }) => ({ value, label, color })),
          { value: "custom", label: "Custom", color: str(params.hairCustomColor, c.hairCustomColor), custom: true }] },
      ...(str(params.hairColor) === "custom" ? [{ key: "hairCustomColor", label: "Custom hair colour", type: "color" as const,
        group: "Look", default: c.hairCustomColor }] : []),
      { key: "femaleBody", label: "Body frame", type: "toggle", group: "Look", default: c.femaleBody,
        toggleLabels: { off: "Male", on: "Female" }, toggleIcons: { off: "mars", on: "venus" },
        help: "Sets the chest and seat silhouette; muscle size remains independent." },
      { key: "chestSize", label: "Chest", type: "float", group: "Body", min: 0, max: 1, step: 0.05, default: c.chestSize },
      { key: "gutSize", label: "Gut", type: "float", group: "Body", min: 0, max: 1, step: 0.05, default: c.gutSize },
      { key: "buttSize", label: "Butt", type: "float", group: "Body", min: 0, max: 1, step: 0.05, default: c.buttSize },
      { key: "height", label: "Height", type: "int", group: "Build", advanced: true,
        min: RANGES.height.min, max: RANGES.height.max, step: 1, default: c.height,
        help: "Figure height in pixels; feet stay on the shared ground line." },
      ratio("muscleSize", "Muscle size", "Mass across neck, torso, arms and legs."),
      ratio("muscleDefinition", "Muscle definition", "Strength of the placed definition pixels."),

      ratio("shoulderWidth", "Shoulder width", "Span the arms hang from."),
      ratio("headSize", "Head size", "1 = five heads tall; 16-bit heroes sit a little above."),
      ratio("posture", "Posture", "Slouch ← → proud: head and chest carriage in profile."),
      ratio("armLength", "Arm length", "1 = wrists level with the crotch."),
      ratio("legLength", "Leg length", "Legs' share of the height; the trunk absorbs the rest."),
      ...(c.hair ? [
        { key: "hairLength", label: "Hair length", type: "int" as const, group: "Hair", advanced: true, min: 0, max: 4, step: 1, default: c.hair.length,
          help: "0 crop · 1 above the ears · 2 jaw · 3 shoulder · 4 long" },
        { key: "hairVolume", label: "Volume", type: "int" as const, group: "Hair", advanced: true, min: 0, max: 2, step: 1, default: c.hair.volume },
        { key: "hairFringe", label: "Bangs", type: "enum" as const, group: "Hair", advanced: true, default: c.hair.fringe,
          options: HAIR_FRINGES.map((v) => ({ value: v, label: title(v) })) },
        { key: "hairFringeDrop", label: "Bangs length", type: "int" as const, group: "Hair", advanced: true, min: 0, max: 3, step: 1, default: c.hair.fringeDrop },
        { key: "hairSweep", label: "Sweep", type: "int" as const, group: "Hair", advanced: true, min: -1, max: 1, step: 1, default: c.hair.sweep,
          help: "-1 left · 0 centre · 1 right" },
        { key: "hairTop", label: "Crown", type: "enum" as const, group: "Hair", advanced: true, default: c.hair.top,
          options: HAIR_TOPS.map((v) => ({ value: v, label: title(v) })) },
        { key: "hairSideLocks", label: "Side locks", type: "int" as const, group: "Hair", advanced: true, min: 0, max: 2, step: 1, default: c.hair.sideLocks },
        { key: "hairTail", label: "Tail", type: "enum" as const, group: "Hair", advanced: true, default: c.hair.tail,
          options: HAIR_TAILS.map((v) => ({ value: v, label: title(v) })) },
        { key: "hairShine", label: "Shine", type: "toggle" as const, group: "Hair", advanced: true, default: c.hair.shine },
      ] : []),
      choice("eyes", "Eyes", EYE_STYLES, c.face.eyes),
      choice("brow", "Brow", BROW_STYLES, c.face.brow),
      choice("mouth", "Mouth", MOUTH_STYLES, c.face.mouth),
      choice("jaw", "Jaw", JAW_STYLES, c.face.jaw),
      { key: "cellHeight", label: "Cell height", type: "enum", group: "Export", advanced: true, default: String(DEFAULT_CELL_HEIGHT),
        options: CELL_HEIGHTS.map((h) => ({ value: String(h), label: `32 × ${h}` })),
        help: "Rows per frame. Smaller cells squash big hair on airborne frames of tall builds." },
      { key: "facing", label: "Facing", type: "enum", group: "Animation", default: "front",
        options: FACINGS.map(value => ({ value, label: value === "side" ? "Side (faces right)" : value })) },
      { key: "animation", label: "Animation", type: "enum", group: "Animation",
        default: params.animation === undefined && RIG_ANIMATION_IDS.includes(params.pose as RigAnimationId) ? params.pose : "walk",
        options: RIG_ANIMATION_IDS.map(value => ({ value, label: title(value) })) },
      ...(["idle", "jump"].includes(str(params.animation, str(params.pose))) ? [] : [{
        key: "frames", label: "Frames per cycle", type: "enum" as const, group: "Animation", default: "8",
        options: [8, 6, 4].map(n => ({ value: String(n), label: String(n) })),
      }]),
    ];
  },
  generate(seed, params, style) {
    const requestedFacing = str(params.facing) as Facing;
    const facing = FACINGS.includes(requestedFacing) ? requestedFacing : "front";
    const requested = str(params.animation, str(params.pose, "walk")) as RigAnimationId;
    const id = RIG_ANIMATION_IDS.includes(requested) ? requested : "walk";
    const count = Number(params.frames);
    const c = resolveCharacter(seed, params);
    const plan = bodyPlanFor({ ...c, cellH: Number(params.cellHeight) });
    const animation = rigAnimation(plan, facing, id, count === 4 || count === 6 ? count : 8);
    const appearanceStyle = characterStyle(style, {
      skinTone: c.skinTone, skinCustomColor: c.skinCustomColor, hairColor: c.hairColor, hairCustomColor: c.hairCustomColor,
    });
    const rendered = animation.frames.map(frame => renderRiggedFrame(plan, facing, frame, appearanceStyle, {
      muscleSize: c.muscleSize, muscleDefinition: c.muscleDefinition, femaleBody: c.femaleBody,
      chestSize: c.chestSize, gutSize: c.gutSize, buttSize: c.buttSize, hair: c.hair, face: c.face,
    }));
    const layers: LayerResult[] = animation.frames.map((frame, i) => ({
      name: `${id}-${String(i + 1).padStart(2, "0")}-${frame.key}`, buffer: rendered[i].buffer,
      animation: { id, key: frame.key, label: frame.label, ms: frame.ms, loop: animation.loop },
      guides: guidesFor(frame.pose, plan),
    }));
    return { width: plan.cellW, height: plan.cellH, composed: layers[0].buffer, layers, palette: rendered[0].palette };
  },
};
