// Rendering bridge for the procedural body/rig/wardrobe path.

import type { Palette } from "../../palette";
import type { Role, StyleProfile } from "../../style/profile";
import { bodyLayers, type BodyPlan, type RasterLayer } from "./body";
import { FORM_IDS, MaterialBuffer } from "./material";
import type { RigFrame } from "./rig";
import { aaPass, contactShade, formShade, outlinePass, resolve, spriteLight } from "./shade";
import type { Facing } from "./skeleton";
import { tierPalette, type TierSpec } from "./tier";
import { wardrobeLayers, type WardrobeLoadout } from "./wardrobe";

export interface RiggedRenderResult {
  buffer: ReturnType<typeof resolve>;
  palette: Palette;
}

export function renderRiggedFrame(
  plan: BodyPlan,
  facing: Facing,
  frame: RigFrame,
  loadout: WardrobeLoadout,
  style: StyleProfile,
  tier: TierSpec,
  roleMap: Partial<Record<Role, string>> = {},
): RiggedRenderResult {
  const palette = tierPalette(style, tier);
  const rampNames = style.ramps.map((r) => r.name);
  const rampIndex = new Map(rampNames.map((name, index) => [name, index + 1]));
  const light = spriteLight(style);
  const layers = [...bodyLayers(plan, facing, frame.pose), ...wardrobeLayers(plan, facing, frame, loadout)].sort(
    (a, b) => a.depth - b.depth,
  );
  const composed = new MaterialBuffer(plan.cellW, plan.cellH);

  layers.forEach((layer, index) => {
    const part = rasterLayer(layer, index + 1, roleMap, style, rampIndex);
    formShade(part, tier, light, FORM_IDS[layer.form]);
    composed.blit(part, 0, 0);
  });

  contactShade(composed, tier);
  const inkName = roleMap.ink ?? style.roles.ink;
  outlinePass(composed, tier, light, rampIndex.get(inkName) ?? rampIndex.get(style.roles.ink)!);
  aaPass(composed, tier);
  return { buffer: resolve(composed, palette, rampNames), palette };
}

function rasterLayer(
  layer: RasterLayer,
  partId: number,
  roleMap: Partial<Record<Role, string>>,
  style: StyleProfile,
  rampIndex: Map<string, number>,
): MaterialBuffer {
  const out = new MaterialBuffer(layer.mask.width, layer.mask.height);
  const rampName = roleMap[layer.role] ?? style.roles[layer.role];
  const ramp = rampIndex.get(rampName) ?? rampIndex.get(style.roles[layer.role])!;
  const form = FORM_IDS[layer.form];
  for (let y = 0; y < layer.mask.height; y++) {
    for (let x = 0; x < layer.mask.width; x++) {
      if (layer.mask.get(x, y) === 0) continue;
      out.set(x, y, ramp, layer.tone, layer.depth, partId, form);
    }
  }
  return out;
}
