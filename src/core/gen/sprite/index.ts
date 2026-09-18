import { str, type Generator, type LayerResult, type ParamSpec } from "../types";
import { BODY_PLAN } from "./body";
import { FACINGS, type Facing } from "./facing";
import { guidesFor, rigAnimation, RIG_ANIMATION_IDS, type RigAnimationId } from "./rig";
import { renderRiggedFrame } from "./rigged";
import { tierOf } from "./tier";

export const characterSprite: Generator = {
  id: "character-sprite", name: "Character Sprite", category: "sprite",
  schema: (params): ParamSpec[] => [
    { key: "facing", label: "Facing", type: "enum", default: "front",
      options: FACINGS.map(value => ({ value, label: value === "side" ? "Side (faces right)" : value })) },
    { key: "animation", label: "Animation", type: "enum", default: params.animation === undefined && RIG_ANIMATION_IDS.includes(params.pose as RigAnimationId) ? params.pose : "walk",
      options: RIG_ANIMATION_IDS.map(value => ({ value, label: value })) },
    ...(["idle", "jump"].includes(str(params.animation, str(params.pose))) ? [] : [{
      key: "frames", label: "Frames per cycle", type: "enum" as const, default: "8",
      options: [8, 6, 4].map(n => ({ value: String(n), label: String(n) })),
    }]),
    { key: "tier", label: "Fidelity", type: "enum", default: "16bit", options: [
      { value: "16bit", label: "16-bit (5 shades)" }, { value: "8bit", label: "8-bit (3 shades)" },
    ] },
  ],
  generate(_seed, params, style) {
    const requestedFacing = str(params.facing) as Facing;
    const facing = FACINGS.includes(requestedFacing) ? requestedFacing : "front";
    const requested = str(params.animation, str(params.pose, "walk")) as RigAnimationId;
    const id = RIG_ANIMATION_IDS.includes(requested) ? requested : "walk";
    const count = Number(params.frames);
    const animation = rigAnimation(BODY_PLAN, facing, id, count === 4 || count === 6 ? count : 8);
    const tier = tierOf(str(params.tier, "16bit"));
    const rendered = animation.frames.map(frame => renderRiggedFrame(BODY_PLAN, facing, frame, style, tier));
    const layers: LayerResult[] = animation.frames.map((frame, i) => ({
      name: `${id}-${String(i + 1).padStart(2, "0")}-${frame.key}`, buffer: rendered[i].buffer,
      animation: { id, key: frame.key, label: frame.label, ms: frame.ms, loop: animation.loop },
      guides: guidesFor(frame.pose, BODY_PLAN),
    }));
    return { width: BODY_PLAN.cellW, height: BODY_PLAN.cellH, composed: layers[0].buffer, layers, palette: rendered[0].palette };
  },
};
