// Compose the solved mannequin through the shared sprite material pipeline.

import type { Palette } from "../../palette";
import type { StyleProfile } from "../../style/profile";
import { bodyLayers, type BodyPlan, type RasterLayer } from "./body";
import { FORM_IDS, MaterialBuffer } from "./material";
import type { RigFrame } from "./rig";
import { aaPass, contactShade, formShade, outlinePass, resolve, spriteLight } from "./shade";
import type { Facing } from "./facing";
import { tierPalette, type TierSpec } from "./tier";

export interface RiggedRenderResult {
  buffer: ReturnType<typeof resolve>;
  palette: Palette;
}

export function renderRiggedFrame(
  plan: BodyPlan,
  facing: Facing,
  frame: RigFrame,
  style: StyleProfile,
  tier: TierSpec,
): RiggedRenderResult {
  const palette = tierPalette(style, tier);
  const rampNames = style.ramps.map((r) => r.name);
  const rampIndex = new Map(rampNames.map((name, index) => [name, index + 1]));
  const light = spriteLight(style);
  const layers = bodyLayers(plan, facing, frame.pose);
  const composed = new MaterialBuffer(plan.cellW, plan.cellH);

  layers.filter(layer => layer.name !== "eyes").forEach((layer, index) => {
    const part = rasterLayer(layer, index + 1, style, rampIndex);
    formShade(part, { ...tier, minFormWidth: 5 }, light, FORM_IDS[layer.form]);
    composed.blit(part, 0, 0);
  });

  contactShade(composed, tier);
  const inkName = style.roles.ink;
  outlinePass(composed, tier, light, rampIndex.get(inkName) ?? rampIndex.get(style.roles.ink)!);
  aaPass(composed, tier);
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
      const tone = layer.shade?.get(x, y) ? Math.max(0, layer.tone - step) : layer.tone;
      out.set(x, y, ramp, tone, layer.depth, partId, form);
    }
  }
  return out;
}
