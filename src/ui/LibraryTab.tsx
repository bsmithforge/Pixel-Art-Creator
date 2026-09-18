import { useMemo, useRef } from "react";
import { getGenerator } from "../core/gen/registry";
import { paletteOf, type StyleProfile } from "../core/style/profile";
import type { PixelBuffer } from "../core/pixelbuffer";
import { downloadBlob } from "../export/png";
import { parseRecipes, serializeRecipes, type Recipe } from "../export/recipe";
import { Thumb } from "./PreviewCanvas";

export function LibraryTab({
  recipes,
  styles,
  activeStyle,
  onLoad,
  onDelete,
  onImport,
}: {
  recipes: Recipe[];
  styles: StyleProfile[];
  activeStyle: StyleProfile;
  onLoad: (recipe: Recipe) => void;
  onDelete: (id: string) => void;
  onImport: (recipes: Recipe[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const thumbs = useMemo(() => {
    const map = new Map<string, { buffer: PixelBuffer; table: Uint8Array } | null>();
    for (const r of recipes) {
      const gen = getGenerator(r.generator);
      const style = styles.find((s) => s.id === r.styleId) ?? activeStyle;
      if (!gen) {
        map.set(r.id, null);
        continue;
      }
      try {
        const result = gen.generate(r.seed, r.params, style);
        const palette = result.palette ?? paletteOf(style);
        map.set(r.id, { buffer: result.composed, table: palette.table });
      } catch {
        map.set(r.id, null);
      }
    }
    return map;
  }, [recipes, styles, activeStyle]);

  const doExport = () => {
    downloadBlob(
      new Blob([serializeRecipes(recipes)], { type: "application/json" }),
      "pixel-art-recipes.json",
    );
  };

  const doImportFile = async (file: File) => {
    try {
      onImport(parseRecipes(await file.text()));
    } catch (e) {
      alert(`Import failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="library-tab">
      <div className="toolbar card">
        <span className="hint">
          {recipes.length} saved {recipes.length === 1 ? "recipe" : "recipes"} — each is a few hundred
          bytes of JSON that regenerates its art exactly, in any style.
        </span>
        <div className="toolbar-spacer" />
        <button className="btn" onClick={doExport} disabled={recipes.length === 0}>
          Export JSON
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          Import JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void doImportFile(f);
            e.target.value = "";
          }}
        />
      </div>

      {recipes.length === 0 ? (
        <div className="card placeholder">
          <p>Nothing saved yet. Generate something you like and hit “Save recipe”.</p>
        </div>
      ) : (
        <div className="lib-grid">
          {recipes.map((r) => {
            const t = thumbs.get(r.id);
            return (
              <div key={r.id} className="card lib-card">
                {t ? (
                  <Thumb buffer={t.buffer} colorTable={t.table} onClick={() => onLoad(r)} title="Load into workbench" />
                ) : (
                  <div className="thumb-missing">unknown generator</div>
                )}
                <div className="lib-meta">
                  <span className="lib-name">{r.name}</span>
                  <span className="lib-sub">
                    {r.generator} · seed <code>{r.seed}</code>
                  </span>
                </div>
                <div className="lib-actions">
                  <button className="btn" onClick={() => onLoad(r)}>
                    Load
                  </button>
                  <button className="btn danger" onClick={() => onDelete(r.id)}>
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
