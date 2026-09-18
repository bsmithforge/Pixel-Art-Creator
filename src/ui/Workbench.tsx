import { useEffect, useMemo, useState } from "react";
import { byCategory, getGenerator } from "../core/gen/registry";
import { defaultParams, resolveSchema, type Category, type GenParams } from "../core/gen/types";
import { paletteOf, type StyleProfile } from "../core/style/profile";
import { bufferToPngBlob, downloadBlob, slug } from "../export/png";
import { downloadLayersZip } from "../export/zip";
import { downloadSheetZip } from "../export/spritesheet";
import { downloadTilesetZip } from "../export/tileset";
import { makeRecipeId, type Recipe } from "../export/recipe";
import { ParamPanel } from "./ParamPanel";
import { PreviewCanvas } from "./PreviewCanvas";
import { JumpPreview } from "./JumpPreview";
import { SpriteStrip } from "./SpriteStrip";
import { VariantGrid } from "./VariantGrid";
import { randomSeed } from "./seeds";

export interface WorkbenchState {
  genId: string;
  seed: string;
  params: GenParams;
}

const PLACEHOLDERS: Partial<Record<Category, { title: string; body: string }>> = {
  terrain: {
    title: "Terrain — Phase 3",
    body: "The autotile tileset builder (full 47-tile blob sets), cave texturing, and decoration sprites land here next. The style pipeline and export path they'll use are already live in Backgrounds.",
  },
  sprite: {
    title: "Sprites — Phase 4",
    body: "The part-based character assembler lands here: skeletons with anchor slots, a starter part library authored against palette roles, and seeded assembly with tag constraints.",
  },
};

export function Workbench({
  category,
  style,
  state,
  onState,
  onSaveRecipe,
}: {
  category: Category;
  style: StyleProfile;
  state: WorkbenchState;
  onState: (next: WorkbenchState) => void;
  onSaveRecipe: (recipe: Recipe) => void;
}) {
  const gens = byCategory(category);
  const gen = useMemo(() => {
    const g = getGenerator(state.genId);
    return g && g.category === category ? g : gens[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.genId, category]);

  const values = useMemo(
    () => {
      if (!gen) return {};
      const merged = { ...defaultParams(gen, state.params), ...state.params };
      if (gen.category === "sprite") {
        // Old recipe controls must show the same fallbacks as the generator.
        for (const spec of resolveSchema(gen, merged)) {
          if (spec.type === "enum" && !spec.options?.some(option => option.value === String(merged[spec.key]))) {
            merged[spec.key] = spec.default;
          }
        }
      }
      return merged;
    },
    [gen, state.params],
  );
  const paramsKey = JSON.stringify(values);

  const result = useMemo(() => {
    if (!gen) return null;
    const t0 = performance.now();
    try {
      const res = gen.generate(state.seed, values, style);
      return { res, ms: performance.now() - t0, error: null as string | null };
    } catch (e) {
      return { res: null, ms: 0, error: e instanceof Error ? e.message : String(e) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gen, state.seed, paramsKey, style]);

  // Generators may re-light the style (backgrounds do, for time of day) and
  // hand back the palette their indices refer to; fall back to the profile's.
  const palette = useMemo(
    () => result?.res?.palette ?? paletteOf(style),
    [result, style],
  );

  const [view, setView] = useState("composed");
  useEffect(() => { setView("composed"); setPlaying(false); }, [gen?.id, values.animation, values.frames]);

  const [playing, setPlaying] = useState(false);
  const [jumpMotion, setJumpMotion] = useState(true);
  const [showBones, setShowBones] = useState(false);
  const [allFacings, setAllFacings] = useState(false);
  const [showVariants, setShowVariants] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [exportScale, setExportScale] = useState(1);
  const [savedFlash, setSavedFlash] = useState(false);

  const res = result?.res ?? null;
  const spriteFrames = category === "sprite" ? res?.layers : undefined;
  const frameIndex = Math.max(0, spriteFrames?.findIndex(frame => frame.name === view) ?? 0);
  const selectedFrame = spriteFrames?.[frameIndex];
  useEffect(() => {
    if (!playing || !spriteFrames?.length) return;
    const frame = spriteFrames[frameIndex];
    const timer = setTimeout(() => {
      if (frameIndex === spriteFrames.length - 1 && !frame.animation?.loop) setPlaying(false);
      else setView(spriteFrames[(frameIndex + 1) % spriteFrames.length].name);
    }, frame.animation?.ms ?? 100);
    return () => clearTimeout(timer);
  }, [playing, spriteFrames, frameIndex]);

  if (!gen) {
    const ph = PLACEHOLDERS[category];
    return (
      <div className="card placeholder">
        <h2>{ph?.title ?? "Coming soon"}</h2>
        <p>{ph?.body ?? "No generators registered in this category yet."}</p>
      </div>
    );
  }

  const shown =
    selectedFrame ? selectedFrame.buffer : view === "composed" || !res
      ? res?.composed
      : (res.layers?.find((l) => l.name === view)?.buffer ?? res.composed);

  const baseName = `${slug(gen.id)}-${slug(state.seed)}`;

  const doExportPng = async () => {
    if (!shown) return;
    const suffix = view !== "composed" ? `-${slug(view)}` : "";
    downloadBlob(await bufferToPngBlob(shown, palette, exportScale), `${baseName}${suffix}.png`);
  };

  const doExportZip = async () => {
    if (!res?.layers) return;
    await downloadLayersZip(baseName, res.composed, res.layers, palette, exportScale);
  };

  const doSave = () => {
    onSaveRecipe({
      id: makeRecipeId(),
      v: 1,
      name: `${gen.name} · ${state.seed}`,
      generator: gen.id,
      seed: state.seed,
      params: values,
      styleId: style.id,
      createdAt: new Date().toISOString(),
    });
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1200);
  };

  return (
    <div className="workbench">
      <aside className="card side">
        {gens.length > 1 && (
          <div className="param-row">
            <label>Generator</label>
            <select
              value={gen.id}
              onChange={(e) => onState({ genId: e.target.value, seed: state.seed, params: {} })}
            >
              {gens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <ParamPanel
          schema={resolveSchema(gen, values)}
          values={values}
          onChange={(key, value) => onState({ ...state, params: { ...state.params, [key]: value } })}
        />
      </aside>

      <section className="stage">
        <div className="toolbar card">
          <input
            className="seed-input"
            value={state.seed}
            spellCheck={false}
            onChange={(e) => onState({ ...state, seed: e.target.value })}
            title="Seed — same seed, same art, forever"
          />
          <button className="btn" onClick={() => onState({ ...state, seed: randomSeed() })} title="New random seed">
            🎲
          </button>
          <button
            className={`btn ${showVariants ? "active" : ""}`}
            onClick={() => setShowVariants(!showVariants)}
            title="Show 12 seed variations"
          >
            Variants
          </button>
          <div className="toolbar-spacer" />
          <button className="btn" onClick={doSave}>
            {savedFlash ? "Saved ✓" : "Save recipe"}
          </button>
          <select value={exportScale} onChange={(e) => setExportScale(Number(e.target.value))} title="Export scale">
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
          <button className="btn primary" onClick={doExportPng}>
            Export PNG
          </button>
          {res?.layers && (
            <button className="btn" onClick={doExportZip} title="All layers as separate PNGs">
              Layers .zip
            </button>
          )}
          {res?.layers && gen.id === "terrain-tileset" && (
            <button
              className="btn"
              onClick={() => res.layers && downloadTilesetZip(baseName, res.layers, state.seed, values, palette, exportScale)}
              title="Tileset + Wang-16 PNGs, with the mask→tile JSON mapping"
            >
              Tileset .zip
            </button>
          )}
          {res?.layers && gen.category === "sprite" && (
            <button
              className="btn"
              onClick={() => res.layers && downloadSheetZip(baseName, res.layers, palette, exportScale)}
              title="Frames packed as a horizontal strip + atlas JSON"
            >
              Sheet .zip
            </button>
          )}
        </div>

        {result?.error ? (
          <div className="card error">Generation failed: {result.error}</div>
        ) : (
          res &&
          shown && (
            <>
              {res.layers && (
                <div className="chips">
                  {!spriteFrames && <button className={`chip ${view === "composed" ? "active" : ""}`} onClick={() => setView("composed")}>
                    composed
                  </button>}
                  {res.layers.map((l) => (
                    <button
                      key={l.name}
                      className={`chip ${(selectedFrame?.name ?? view) === l.name ? "active" : ""}`}
                      onClick={() => { setPlaying(false); setView(l.name); }}
                    >
                      {l.name}
                      {l.animation ? ` · ${l.animation.ms} ms` : ""}
                    </button>
                  ))}
                </div>
              )}
              {spriteFrames && <div className="sprite-controls card">
                <button className="btn" onClick={() => {
                  if (!playing && frameIndex === spriteFrames.length - 1 && !selectedFrame?.animation?.loop) setView(spriteFrames[0].name);
                  setPlaying(!playing);
                }}>{playing ? "Pause" : "Play"}</button>
                <label><input type="checkbox" checked={showBones} onChange={e => setShowBones(e.target.checked)} /> Bones</label>
                <label><input type="checkbox" checked={allFacings} onChange={e => setAllFacings(e.target.checked)} /> All facings</label>
                {selectedFrame?.animation?.id === "jump" && <label>
                  <input type="checkbox" checked={jumpMotion} onChange={e => setJumpMotion(e.target.checked)} /> Jump motion
                </label>}
                <span>{frameIndex + 1}/{spriteFrames.length} · {selectedFrame?.animation?.key} · {selectedFrame?.animation?.ms} ms</span>
                <p>{selectedFrame?.animation?.label}</p>
              </div>}
              <div className="preview-wrap card">
                {selectedFrame?.animation?.id === "jump" && jumpMotion
                  ? <JumpPreview frame={selectedFrame} colorTable={palette.table} playing={playing} showGrid={showGrid} showBones={showBones} />
                  : <PreviewCanvas buffer={shown} colorTable={palette.table} showGrid={showGrid}
                    guides={showBones ? selectedFrame?.guides : undefined} />}
                {selectedFrame?.animation?.id === "jump" && <p className="jump-caption">{jumpMotion ? "Jump motion preview · exported frames stay aligned" : "Pose-only view · movement is supplied by your game"}</p>}
              </div>
              <div className="meta">
                <span>
                  {res.width} × {res.height} px · generated in {result!.ms.toFixed(1)} ms
                </span>
                <label className="grid-toggle">
                  <input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} />
                  pixel grid
                </label>
              </div>
              {spriteFrames && <SpriteStrip gen={gen} params={values} seed={state.seed} style={style}
                result={res} allFacings={allFacings} selected={selectedFrame?.name ?? ""}
                onPick={(facing, frame) => {
                  setPlaying(false); setView(frame);
                  if (facing !== values.facing) onState({ ...state, params: { ...state.params, facing } });
                }} />}
              {showVariants && (
                <VariantGrid
                  gen={gen}
                  params={values}
                  baseSeed={state.seed}
                  style={style}
                  onPick={(seed) => onState({ ...state, seed })}
                />
              )}
            </>
          )
        )}
      </section>
    </div>
  );
}
