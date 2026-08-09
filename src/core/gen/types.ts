// The generator contract. Each generator declares its params as a schema so
// the UI auto-builds controls and recipes validate — adding a generator never
// means writing new UI.

import type { PixelBuffer } from "../pixelbuffer";
import type { StyleProfile } from "../style/profile";

export type ParamValue = number | string | boolean;
export type GenParams = Record<string, ParamValue>;

export interface ParamSpec {
  key: string;
  label: string;
  type: "int" | "float" | "enum" | "toggle";
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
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

export interface LayerResult {
  name: string;
  buffer: PixelBuffer;
  meta?: LayerMeta;
}

export interface GenResult {
  width: number;
  height: number;
  composed: PixelBuffer;
  /** Present when the asset exports as separate layers (e.g. parallax). */
  layers?: LayerResult[];
}

export type Category = "background" | "terrain" | "sprite" | "debug";

export interface Generator {
  id: string;
  name: string;
  category: Category;
  schema: ParamSpec[];
  generate(seed: string, params: GenParams, style: StyleProfile): GenResult;
}

export function defaultParams(gen: Generator): GenParams {
  const out: GenParams = {};
  for (const spec of gen.schema) out[spec.key] = spec.default;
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
