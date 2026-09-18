import { str, type Generator, type LayerResult, type ParamSpec } from "../types";
import { characterStyle, HAIR_COLORS, SKIN_TONES } from "./appearance";
import { BODY_PLAN } from "./body";
import { FACINGS, type Facing } from "./facing";
import { guidesFor, rigAnimation, RIG_ANIMATION_IDS, type RigAnimationId } from "./rig";
import { renderRiggedFrame } from "./rigged";

export const characterSprite: Generator = {
  id: "character-sprite", name: "Character Sprite", category: "sprite",
  schema: (params): ParamSpec[] => [
    { key: "skinTone", label: "Skin tone", type: "enum", group: "Appearance", default: "medium",
      options: [...SKIN_TONES.map(({ id: value, label, swatch: color }) => ({ value, label, color })),
        { value: "custom", label: "Custom", color: str(params.skinCustomColor, "#c78960"), custom: true }] },
    ...(str(params.skinTone) === "custom" ? [{ key: "skinCustomColor", label: "Custom skin colour", type: "color" as const,
      group: "Appearance", default: "#c78960" }] : []),
    { key: "hairColor", label: "Hair colour", type: "enum", group: "Appearance", default: "espresso",
      options: [...HAIR_COLORS.map(({ id: value, label, swatch: color }) => ({ value, label, color })),
        { value: "custom", label: "Custom", color: str(params.hairCustomColor, "#5a3b32"), custom: true }] },
    ...(str(params.hairColor) === "custom" ? [{ key: "hairCustomColor", label: "Custom hair colour", type: "color" as const,
      group: "Appearance", default: "#5a3b32" }] : []),
    { key: "facing", label: "Facing", type: "enum", group: "Animation", default: "front",
      options: FACINGS.map(value => ({ value, label: value === "side" ? "Side (faces right)" : value })) },
    { key: "animation", label: "Animation", type: "enum", group: "Animation", default: params.animation === undefined && RIG_ANIMATION_IDS.includes(params.pose as RigAnimationId) ? params.pose : "walk",
      options: RIG_ANIMATION_IDS.map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })) },
    ...(["idle", "jump"].includes(str(params.animation, str(params.pose))) ? [] : [{
      key: "frames", label: "Frames per cycle", type: "enum" as const, group: "Animation", default: "8",
      options: [8, 6, 4].map(n => ({ value: String(n), label: String(n) })),
    }]),
  ],
  generate(_seed, params, style) {
    const requestedFacing = str(params.facing) as Facing;
    const facing = FACINGS.includes(requestedFacing) ? requestedFacing : "front";
    const requested = str(params.animation, str(params.pose, "walk")) as RigAnimationId;
    const id = RIG_ANIMATION_IDS.includes(requested) ? requested : "walk";
    const count = Number(params.frames);
    const animation = rigAnimation(BODY_PLAN, facing, id, count === 4 || count === 6 ? count : 8);
    const appearanceStyle = characterStyle(style, params);
    const rendered = animation.frames.map(frame => renderRiggedFrame(BODY_PLAN, facing, frame, appearanceStyle));
    const layers: LayerResult[] = animation.frames.map((frame, i) => ({
      name: `${id}-${String(i + 1).padStart(2, "0")}-${frame.key}`, buffer: rendered[i].buffer,
      animation: { id, key: frame.key, label: frame.label, ms: frame.ms, loop: animation.loop },
      guides: guidesFor(frame.pose, BODY_PLAN),
    }));
    return { width: BODY_PLAN.cellW, height: BODY_PLAN.cellH, composed: layers[0].buffer, layers, palette: rendered[0].palette };
  },
};
