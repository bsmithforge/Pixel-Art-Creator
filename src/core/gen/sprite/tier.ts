// Fidelity tiers for sprites — the same vocabulary terrain uses
// (`gen/terrain/texture.ts` TIERS), so a project's 8-bit tileset and its 8-bit
// characters agree about what "8-bit" means.
//
// A tier is not "16-bit with fewer colours". The shade budget is the headline
// number, but the *rules* change with it: below about four shades there is no
// room for a highlight, a base, a shadow AND an outline, so the 8-bit tier
// spends its budget on the silhouette (hard outline, chunky clusters) and the
// 16-bit tier spends it on form (selective outline, interior anti-aliasing).

import { Palette, resampleRamp } from "../../palette";
import type { StyleProfile } from "../../style/profile";

export type SpriteTier = "8bit" | "16bit";

export interface TierSpec {
  /** Shades per material ramp. */
  shades: number;
  /**
   * Dark outline only on the silhouette edges facing away from the light, with
   * the lit edges left to the form pass. False = uniform dark keyline.
   */
  selout: boolean;
  /** Insert an intermediate shade at interior staircase corners. */
  aa: boolean;
  /** Darken a part where a nearer part overlaps it, so overlaps read. */
  contact: boolean;
  /**
   * Runs narrower than this get no form shading — a 2px limb has no room for a
   * light side and a dark side, and trying gives you two stripes of noise.
   * (`docs/background-craft.md`: keep small objects to ~2 values.)
   */
  minFormWidth: number;
}

export const SPRITE_TIERS: Record<SpriteTier, TierSpec> = {
  "8bit": { shades: 3, selout: false, aa: false, contact: false, minFormWidth: 5 },
  "16bit": { shades: 5, selout: true, aa: true, contact: true, minFormWidth: 3 },
};

export const tierOf = (id: string): TierSpec => SPRITE_TIERS[id as SpriteTier] ?? SPRITE_TIERS["16bit"];

/**
 * The style's ramps resampled to the tier's shade count.
 *
 * `resampleRamp` interpolates in HSL along the ramp, so a preset authored at
 * four shades keeps its hues at three or five — this is what lets one style
 * preset serve every tier instead of minting a palette per tier. Single-colour
 * ramps (ink) are left alone; stretching a keyline into five identical entries
 * only wastes indices.
 */
export function tierPalette(style: StyleProfile, tier: TierSpec): Palette {
  return new Palette(
    style.ramps.map((r) =>
      r.colors.length <= 1 ? r : { name: r.name, colors: resampleRamp(r.colors, tier.shades) },
    ),
  );
}
