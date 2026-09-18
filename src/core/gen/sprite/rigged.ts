// Compose the solved mannequin through the shared sprite material pipeline.

import { Palette, resampleRamp } from "../../palette";
import type { StyleProfile } from "../../style/profile";
import { bodyLayers, type BodyPlan, type RasterLayer } from "./body";
import { FORM_IDS, MaterialBuffer } from "./material";
import type { RigFrame } from "./rig";
import { aaPass, contactShade, formShade, outlinePass, resolve, spriteLight, type SpriteRenderSpec } from "./shade";
import type { Facing } from "./facing";

const RENDER_SPEC: SpriteRenderSpec = {
  shades: 5,
  selout: true,
  aa: true,
  contact: true,
  minFormWidth: 3,
};

export interface RiggedRenderResult {
  buffer: ReturnType<typeof resolve>;
  palette: Palette;
}

export function renderRiggedFrame(
  plan: BodyPlan,
  facing: Facing,
  frame: RigFrame,
  style: StyleProfile,
  muscleSize = 0.6,
  muscleDefinition = 0.6,
  femaleBody = false,
): RiggedRenderResult {
  const palette = new Palette(style.ramps.map(ramp =>
    ramp.colors.length <= 1 ? ramp : { name: ramp.name, colors: resampleRamp(ramp.colors, RENDER_SPEC.shades) },
  ));
  const rampNames = style.ramps.map((r) => r.name);
  const rampIndex = new Map(rampNames.map((name, index) => [name, index + 1]));
  const light = spriteLight(style);
  const layers = bodyLayers(plan, facing, frame.pose, muscleSize, muscleDefinition, femaleBody);
  const composed = new MaterialBuffer(plan.cellW, plan.cellH);

  layers.filter(layer => layer.name !== "eyes").forEach((layer, index) => {
    const part = rasterLayer(layer, index + 1, style, rampIndex);
    formShade(part, { ...RENDER_SPEC, minFormWidth: 5 }, light, FORM_IDS[layer.form]);
    composed.blit(part, 0, 0);
  });

  contactShade(composed, RENDER_SPEC);
  const inkName = style.roles.ink;
  outlinePass(composed, RENDER_SPEC, light, rampIndex.get(inkName) ?? rampIndex.get(style.roles.ink)!);
  aaPass(composed, RENDER_SPEC);
  const buffer = resolve(composed, palette, rampNames);
  // Eyes are marks on skin, not protruding objects casting contact shadows.
  const eyes = layers.find(layer => layer.name === "eyes");
  if (eyes) for (let i = 0; i < eyes.mask.data.length; i++) {
    if (eyes.mask.data[i]) buffer.data[i] = palette.index(style.roles.ink, 0);
  }
  return { buffer, palette };
}

function rasterLayer(
  layer: RasterLayer,
  partId: number,
  style: StyleProfile,
  rampIndex: Map<string, number>,
): MaterialBuffer {
  const out = new MaterialBuffer(layer.mask.width, layer.mask.height);
  const rampName = style.roles[layer.role];
  const ramp = rampIndex.get(rampName) ?? rampIndex.get(style.roles[layer.role])!;
  const form = FORM_IDS[layer.form];
  const step = 0.22;
  for (let y = 0; y < layer.mask.height; y++) {
    for (let x = 0; x < layer.mask.width; x++) {
      if (layer.mask.get(x, y) === 0) continue;
      const shadeStrength = Math.max(0, Math.min(1, layer.shadeStrength ?? 1));
      // Indexed ramps necessarily quantise a continuous slider. A 1.5-step
      // maximum gives it three useful visual bands: soft, defined, and cut.
      const tone = layer.shade?.get(x, y) ? Math.max(0, layer.tone - step * shadeStrength * 1.5) : layer.tone;
      out.set(x, y, ramp, tone, layer.depth, partId, form);
    }
  }
  return out;
}
