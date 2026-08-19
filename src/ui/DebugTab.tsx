import { useMemo } from "react";
import { GENERATORS } from "../core/gen/registry";
import { defaultParams } from "../core/gen/types";
import { paletteOf, type StyleProfile } from "../core/style/profile";
import { THEME_IDS } from "../core/gen/background/themes";
import type { Palette } from "../core/palette";
import type { PixelBuffer } from "../core/pixelbuffer";
import type { Recipe } from "../export/recipe";
import { Thumb } from "./PreviewCanvas";
import { Workbench, type WorkbenchState } from "./Workbench";

/** Debug workbench (test pattern) + golden gallery: fixed seeds per generator
 *  so algorithm tweaks can be eyeballed for regressions. */
export function DebugTab({
  style,
  state,
  onState,
  onSaveRecipe,
}: {
  style: StyleProfile;
  state: WorkbenchState;
  onState: (next: WorkbenchState) => void;
  onSaveRecipe: (recipe: Recipe) => void;
}) {
  const palette = useMemo(() => paletteOf(style), [style]);

  const gallery = useMemo(() => {
    return GENERATORS.flatMap((gen) => {
      // The sprite generator gets one gallery row per facing.
      const variants: { label: string; params: Record<string, string> }[] =
        gen.id === "character-sprite"
          ? ["front", "side", "back", "overhead"].map((facing) => ({ label: `${gen.name} — ${facing}`, params: { facing } }))
          : gen.id === "parallax-bg"
            ? // One row per theme: a theme can regress on its own without
              // moving any of the others, and that is invisible in one row.
              THEME_IDS.map((theme) => ({ label: `${gen.name} — ${theme}`, params: { theme } }))
            : [{ label: gen.name, params: {} }];
      return variants.map(({ label, params }) => {
        const rows: { seed: string; buffer: PixelBuffer | null; palette: Palette }[] = Array.from({ length: 8 }, (_, i) => {
          const seed = `golden-${i + 1}`;
          try {
            const res = gen.generate(seed, { ...defaultParams(gen), ...params }, style);
            // Generators that derive their own colors (backgrounds re-light
            // the profile per hour) hand back the palette their indices refer
            // to; resolving those against the style's table paints garbage.
            return { seed, buffer: res.composed, palette: res.palette ?? palette };
          } catch {
            return { seed, buffer: null, palette };
          }
        });
        return { key: label, label, rows };
      });
    });
  }, [style, palette]);

  return (
    <div className="debug-tab">
      <Workbench category="debug" style={style} state={state} onState={onState} onSaveRecipe={onSaveRecipe} />
      <div className="card gallery">
        <h3>Golden gallery</h3>
        <p className="hint">Fixed seeds golden-1 … golden-8 at default params. If these drift unexpectedly after a code tweak, something regressed.</p>
        {gallery.map(({ key, label, rows }) => (
          <section key={key}>
            <h4>{label}</h4>
            <div className="gallery-row">
              {rows.map((r) =>
                r.buffer ? <Thumb key={r.seed} buffer={r.buffer} colorTable={r.palette.table} title={r.seed} /> : null,
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
