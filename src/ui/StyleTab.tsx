import type { DitherMode, OutlineMode, StyleProfile } from "../core/style/profile";

export interface StyleTweaks {
  outline?: OutlineMode;
  dither?: DitherMode;
  lightDir?: { x: number; y: number };
}

const DIRS: { x: number; y: number; label: string }[] = [
  { x: -1, y: -1, label: "↖" },
  { x: 0, y: -1, label: "↑" },
  { x: 1, y: -1, label: "↗" },
  { x: -1, y: 0, label: "←" },
  { x: 0, y: 0, label: "•" },
  { x: 1, y: 0, label: "→" },
  { x: -1, y: 1, label: "↙" },
  { x: 0, y: 1, label: "↓" },
  { x: 1, y: 1, label: "↘" },
];

export function StyleTab({
  styles,
  activeId,
  onSelect,
  onTweak,
}: {
  styles: StyleProfile[];
  activeId: string;
  onSelect: (id: string) => void;
  onTweak: (styleId: string, patch: StyleTweaks) => void;
}) {
  const active = styles.find((s) => s.id === activeId) ?? styles[0];

  return (
    <div className="style-tab">
      <div className="style-cards">
        {styles.map((s) => (
          <div
            key={s.id}
            className={`card style-card ${s.id === activeId ? "active" : ""}`}
            onClick={() => onSelect(s.id)}
          >
            <h3>
              {s.name}
              {s.id === activeId && <span className="badge">active</span>}
            </h3>
            <div className="swatches">
              {s.ramps.map((ramp) => (
                <div key={ramp.name} className="swatch-row" title={ramp.name}>
                  {ramp.colors.map((c, i) => (
                    <span key={i} className="swatch" style={{ background: c }} />
                  ))}
                  <span className="swatch-name">{ramp.name}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card style-settings">
        <h3>Style passes — {active.name}</h3>
        <p className="hint">
          These apply identically to every generator. Change them and every recipe re-renders in the new
          look — that's the point.
        </p>
        <div className="param-row">
          <label>Outline</label>
          <select
            value={active.outline}
            onChange={(e) => onTweak(active.id, { outline: e.target.value as OutlineMode })}
          >
            <option value="none">none</option>
            <option value="selective">selective (darken edges)</option>
            <option value="full">full (ink ring)</option>
          </select>
        </div>
        <div className="param-row">
          <label>Dither</label>
          <select
            value={active.dither}
            onChange={(e) => onTweak(active.id, { dither: e.target.value as DitherMode })}
          >
            <option value="none">none (hard bands)</option>
            <option value="checker">checker</option>
            <option value="bayer4">bayer 4×4</option>
          </select>
        </div>
        <div className="param-row">
          <label>Light from</label>
          <div className="lightdir-grid">
            {DIRS.map((d) => (
              <button
                key={d.label}
                className={`lightdir-btn ${
                  active.lightDir.x === d.x && active.lightDir.y === d.y ? "active" : ""
                }`}
                title={d.x === 0 && d.y === 0 ? "no auto-shading" : `light from ${d.label}`}
                onClick={() => onTweak(active.id, { lightDir: { x: d.x, y: d.y } })}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">Ramp editing (colors, hue-shift) arrives in Phase 5 with the part editor.</p>
      </div>
    </div>
  );
}
