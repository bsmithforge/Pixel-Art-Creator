import { useMemo, useState } from "react";
import { byCategory, getGenerator } from "../core/gen/registry";
import type { Category } from "../core/gen/types";
import { STYLE_PRESETS, type StyleProfile } from "../core/style/profile";
import type { Recipe } from "../export/recipe";
import { DebugTab } from "./DebugTab";
import { useLocalJson } from "./hooks";
import { LibraryTab } from "./LibraryTab";
import { randomSeed } from "./seeds";
import { StyleTab, type StyleTweaks } from "./StyleTab";
import { Workbench, type WorkbenchState } from "./Workbench";

type Tab = "backgrounds" | "terrain" | "sprites" | "style" | "library" | "debug";

const TABS: { id: Tab; label: string }[] = [
  { id: "backgrounds", label: "Backgrounds" },
  { id: "terrain", label: "Terrain" },
  { id: "sprites", label: "Sprites" },
  { id: "style", label: "Style" },
  { id: "library", label: "Library" },
  { id: "debug", label: "Debug" },
];

const TAB_CATEGORY: Partial<Record<Tab, Category>> = {
  backgrounds: "background",
  terrain: "terrain",
  sprites: "sprite",
  debug: "debug",
};

const CATEGORY_TAB: Record<Category, Tab> = {
  background: "backgrounds",
  terrain: "terrain",
  sprite: "sprites",
  debug: "debug",
};

function initialWorkbenches(): Record<Category, WorkbenchState> {
  const make = (cat: Category): WorkbenchState => ({
    genId: byCategory(cat)[0]?.id ?? "",
    seed: randomSeed(),
    params: {},
  });
  return { background: make("background"), terrain: make("terrain"), sprite: make("sprite"), debug: make("debug") };
}

function initialTab(): Tab {
  const hash = window.location.hash.slice(1) as Tab;
  return TABS.some((t) => t.id === hash) ? hash : "backgrounds";
}

export function App() {
  const [tab, setTabState] = useState<Tab>(initialTab);
  const setTab = (t: Tab) => {
    setTabState(t);
    window.location.hash = t;
  };
  const [styleId, setStyleId] = useLocalJson<string>("pac.style.v1", STYLE_PRESETS[0].id);
  const [tweaks, setTweaks] = useLocalJson<Record<string, StyleTweaks>>("pac.styletweaks.v1", {});
  const [recipes, setRecipes] = useLocalJson<Recipe[]>("pac.recipes.v1", []);
  const [workbenches, setWorkbenches] = useLocalJson<Record<Category, WorkbenchState>>(
    "pac.workbench.v1",
    initialWorkbenches,
  );

  const styles: StyleProfile[] = useMemo(
    () => STYLE_PRESETS.map((p) => ({ ...p, ...tweaks[p.id] })),
    [tweaks],
  );
  const activeStyle = styles.find((s) => s.id === styleId) ?? styles[0];

  const setWorkbench = (cat: Category) => (next: WorkbenchState) =>
    setWorkbenches((prev) => ({ ...prev, [cat]: next }));

  const saveRecipe = (recipe: Recipe) => setRecipes((prev) => [...prev, recipe]);

  const loadRecipe = (recipe: Recipe) => {
    const gen = getGenerator(recipe.generator);
    if (!gen) return;
    setWorkbenches((prev) => ({
      ...prev,
      [gen.category]: { genId: gen.id, seed: recipe.seed, params: recipe.params },
    }));
    if (styles.some((s) => s.id === recipe.styleId)) setStyleId(recipe.styleId);
    setTab(CATEGORY_TAB[gen.category]);
  };

  const importRecipes = (incoming: Recipe[]) =>
    setRecipes((prev) => {
      const seen = new Set(prev.map((r) => r.id));
      return [...prev, ...incoming.filter((r) => !seen.has(r.id))];
    });

  const workbenchFor = (t: Tab) => {
    const cat = TAB_CATEGORY[t];
    if (!cat) return null;
    return (
      <Workbench
        category={cat}
        style={activeStyle}
        state={workbenches[cat] ?? { genId: "", seed: randomSeed(), params: {} }}
        onState={setWorkbench(cat)}
        onSaveRecipe={saveRecipe}
      />
    );
  };

  return (
    <div className="app">
      <header className="app-header">
        <span className="brand">▦ Pixel Art Creator</span>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="header-style">
          <label>Style</label>
          <select value={activeStyle.id} onChange={(e) => setStyleId(e.target.value)}>
            {styles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="app-main">
        {tab === "backgrounds" || tab === "terrain" || tab === "sprites" ? (
          workbenchFor(tab)
        ) : tab === "style" ? (
          <StyleTab
            styles={styles}
            activeId={activeStyle.id}
            onSelect={setStyleId}
            onTweak={(id, patch) => setTweaks((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))}
          />
        ) : tab === "library" ? (
          <LibraryTab
            recipes={recipes}
            styles={styles}
            activeStyle={activeStyle}
            onLoad={loadRecipe}
            onDelete={(id) => setRecipes((prev) => prev.filter((r) => r.id !== id))}
            onImport={importRecipes}
          />
        ) : (
          <DebugTab
            style={activeStyle}
            state={workbenches.debug ?? { genId: "", seed: "golden-1", params: {} }}
            onState={setWorkbench("debug")}
            onSaveRecipe={saveRecipe}
          />
        )}
      </main>
    </div>
  );
}
