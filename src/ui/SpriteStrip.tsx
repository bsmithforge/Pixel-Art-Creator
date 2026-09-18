import { useMemo } from "react";
import type { Generator, GenParams, GenResult } from "../core/gen/types";
import { FACINGS } from "../core/gen/sprite/facing";
import { paletteOf, type StyleProfile } from "../core/style/profile";
import { PreviewCanvas } from "./PreviewCanvas";

export function SpriteStrip({ gen, params, seed, style, result, allFacings, selected, onPick }: {
  gen: Generator; params: GenParams; seed: string; style: StyleProfile; result: GenResult;
  allFacings: boolean; selected: string; onPick: (facing: string, frame: string) => void;
}) {
  const rows = useMemo(() => (allFacings ? FACINGS : [String(params.facing ?? "front")]).map(facing => ({
    facing, result: facing === params.facing ? result : gen.generate(seed, { ...params, facing }, style),
  })), [allFacings, gen, params, seed, style, result]);
  return <div className="sprite-strips card" aria-label="Animation frame strips">
    {rows.map(row => <section key={row.facing}>
      <h3>{row.facing}</h3>
      <div className="sprite-strip">
        {row.result.layers?.map((frame, i, frames) => <button key={frame.name}
          className={`sprite-frame ${row.facing === params.facing && frame.name === selected ? "active" : ""}`}
          title={frame.animation?.label} aria-label={`${row.facing} ${frame.animation?.key}`}
          aria-pressed={row.facing === params.facing && frame.name === selected}
          onClick={() => onPick(row.facing, frame.name)}>
          <PreviewCanvas buffer={frame.buffer} colorTable={(row.result.palette ?? paletteOf(style)).table}
            maxWidth={frame.buffer.width * 4} maxHeight={frame.buffer.height * 4} />
          <span>{i + 1}/{frames.length} · {frame.animation?.key}</span>
        </button>)}
      </div>
    </section>)}
  </div>;
}
