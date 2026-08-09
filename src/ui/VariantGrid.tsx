import { useMemo } from "react";
import type { GenParams, Generator } from "../core/gen/types";
import { paletteOf, type StyleProfile } from "../core/style/profile";
import type { PixelBuffer } from "../core/pixelbuffer";
import { Thumb } from "./PreviewCanvas";

/** Reroll grid: 12 seed variations of the current recipe; click one to adopt it. */
export function VariantGrid({
  gen,
  params,
  baseSeed,
  style,
  onPick,
}: {
  gen: Generator;
  params: GenParams;
  baseSeed: string;
  style: StyleProfile;
  onPick: (seed: string) => void;
}) {
  const palette = useMemo(() => paletteOf(style), [style]);
  const paramsKey = JSON.stringify(params);

  const variants = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const seed = `${baseSeed}~${i + 1}`;
      let buffer: PixelBuffer | null = null;
      try {
        buffer = gen.generate(seed, params, style).composed;
      } catch {
        buffer = null;
      }
      return { seed, buffer };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen, paramsKey, baseSeed, style]);

  return (
    <div className="variant-grid">
      {variants.map((v) =>
        v.buffer ? (
          <div key={v.seed} className="variant" onClick={() => onPick(v.seed)} title={`Use seed ${v.seed}`}>
            <Thumb buffer={v.buffer} colorTable={palette.table} />
            <span className="variant-seed">{v.seed}</span>
          </div>
        ) : null,
      )}
    </div>
  );
}
