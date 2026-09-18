// The generator contract. Each generator declares its params as a schema so
// the UI auto-builds controls and recipes validate — adding a generator never
// means writing new UI.

import type { PixelBuffer } from "../pixelbuffer";
import type { Palette } from "../palette";
import type { StyleProfile } from "../style/profile";

export type ParamValue = number | string | boolean;
export type GenParams = Record<string, ParamValue>;

export interface ParamSpec {
  key: string;
  label: string;
  type: "int" | "float" | "enum" | "toggle" | "color";
  /** Optional UI grouping; generators without groups keep the compact legacy layout. */
  group?: string;
  /** Short supporting copy shown under a control label. */
  help?: string;
  /** Tucked under a collapsed "Advanced" section; the basics stay short. */
  advanced?: boolean;
  min?: number;
  max?: number;
  step?: number;
  /** `color` turns an enum into an accessible visual swatch picker. */
  options?: { value: string; label: string; color?: string; custom?: boolean }[];
  /** Optional state names turn a boolean into a two-choice segmented control. */
  toggleLabels?: { off: string; on: string };
  /** Optional artwork for the two choices in a large segmented control. */
  toggleIcons?: { off: "mars" | "venus"; on: "mars" | "venus" };
  default: ParamValue;
}

/** Engine-facing parallax metadata, exported alongside layer PNGs. */
export interface LayerMeta {
  /** Scroll factor relative to the camera (0 static … 1 gameplay). */
  scrollX: number;
  scrollY: number;
  /** Whether the layer tiles seamlessly on X. */
  loop: boolean;
  /** Suggested self-scroll in px/sec at 1× (drifting clouds/fog). */
  autoScrollX?: number;
}

export interface FrameGuides {
  points: { x: number; y: number; label?: string }[];
  lines: [readonly [number, number], readonly [number, number]][];
}

export interface LayerResult {
  name: string;
  buffer: PixelBuffer;
  meta?: LayerMeta;
  /** Optional animation semantics preserved in spritesheet atlas exports. */
  animation?: { id: string; key: string; label: string; ms: number; loop: boolean };
  guides?: FrameGuides;
}

export interface GenResult {
  width: number;
  height: number;
  composed: PixelBuffer;
  /** Present when the asset exports as separate layers (e.g. parallax). */
  layers?: LayerResult[];
  /**
   * Palette the indices in this result refer to. Present when a generator
   * derives its own colors from the style (e.g. backgrounds re-light the
   * profile for time of day); callers must prefer it over `paletteOf(style)`
   * or the render will resolve indices against the wrong table.
   */
  palette?: Palette;
}

export type Category = "background" | "terrain" | "sprite" | "debug";

export interface Generator {
  id: string;
  name: string;
  category: Category;
  /**
   * Static, or computed from current params and the seed — seed-aware
   * defaults are how a character's sliders track its roll until touched.
   */
  schema: ParamSpec[] | ((params: GenParams, seed: string) => ParamSpec[]);
  generate(seed: string, params: GenParams, style: StyleProfile): GenResult;
}

export function resolveSchema(gen: Generator, params: GenParams, seed = ""): ParamSpec[] {
  return typeof gen.schema === "function" ? gen.schema(params, seed) : gen.schema;
}

export function defaultParams(gen: Generator, params: GenParams = {}, seed = ""): GenParams {
  const out: GenParams = {};
  for (const spec of resolveSchema(gen, params, seed)) out[spec.key] = spec.default;
  return out;
}

// Loose-typed params come from recipes/UI state; these coerce safely.
export function num(v: ParamValue | undefined, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function str(v: ParamValue | undefined, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

export function bool(v: ParamValue | undefined, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}
