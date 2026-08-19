// A Palette flattens named ramps into one index table.
// Index 0 is always transparent. A ramp is an *ordered* run of shades,
// dark → light — shading passes move along ramps, never across them.

export interface Ramp {
  name: string;
  /** Hex colors "#rrggbb", ordered dark → light. */
  colors: string[];
}

export interface RampSlot {
  ramp: Ramp;
  shade: number;
}

export class Palette {
  /** 256 × RGBA color table; entry 0 is fully transparent. */
  readonly table: Uint8Array;
  private readonly starts = new Map<string, number>();
  private readonly slots: (RampSlot | null)[] = [null];

  constructor(readonly ramps: readonly Ramp[]) {
    this.table = new Uint8Array(256 * 4);
    let next = 1;
    for (const ramp of ramps) {
      if (this.starts.has(ramp.name)) throw new Error(`duplicate ramp name: ${ramp.name}`);
      this.starts.set(ramp.name, next);
      for (let s = 0; s < ramp.colors.length; s++) {
        if (next > 255) throw new Error("palette overflow: more than 255 colors");
        const [r, g, b] = hexToRgb(ramp.colors[s]);
        const o = next * 4;
        this.table[o] = r;
        this.table[o + 1] = g;
        this.table[o + 2] = b;
        this.table[o + 3] = 255;
        this.slots[next] = { ramp, shade: s };
        next++;
      }
    }
  }

  get size(): number {
    return this.slots.length;
  }

  /** Index of a ramp shade; shade clamps to the ramp's range. */
  index(rampName: string, shade: number): number {
    const start = this.starts.get(rampName);
    if (start === undefined) throw new Error(`unknown ramp: ${rampName}`);
    const len = this.slots[start]!.ramp.colors.length;
    const s = Math.max(0, Math.min(len - 1, Math.round(shade)));
    return start + s;
  }

  /** Which ramp/shade an index belongs to; null for transparent/unknown. */
  slot(index: number): RampSlot | null {
    return this.slots[index] ?? null;
  }

  rampLength(rampName: string): number {
    const start = this.starts.get(rampName);
    if (start === undefined) throw new Error(`unknown ramp: ${rampName}`);
    return this.slots[start]!.ramp.colors.length;
  }

  /** Step a shade along its own ramp, clamped at the ends. Transparent stays put. */
  shift(index: number, delta: number): number {
    const info = this.slots[index];
    if (!info) return index;
    return this.index(info.ramp.name, info.shade + delta);
  }
}

// ---- color math ------------------------------------------------------------

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/** h in [0,360), s/l in [0,1]. */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return [
    Math.round((rgb[0] + m) * 255),
    Math.round((rgb[1] + m) * 255),
    Math.round((rgb[2] + m) * 255),
  ];
}

/** Shortest-path hue interpolation, degrees. */
export function mixHue(h1: number, h2: number, t: number): number {
  let d = ((h2 - h1 + 540) % 360) - 180;
  return (h1 + d * t + 360) % 360;
}

/** Interpolate two hex colors in HSL (shortest hue path). */
export function mixHexHsl(a: string, b: string, t: number): string {
  const [h1, s1, l1] = rgbToHsl(...hexToRgb(a));
  const [h2, s2, l2] = rgbToHsl(...hexToRgb(b));
  // Achromatic ends contribute no hue — take the other end's.
  const h = s1 < 0.03 ? h2 : s2 < 0.03 ? h1 : mixHue(h1, h2, t);
  return rgbToHex(...hslToRgb(h, s1 + (s2 - s1) * t, l1 + (l2 - l1) * t));
}

/**
 * Resample a ramp to n shades by piecewise HSL interpolation along it —
 * how one preset ramp serves every bit-depth era without losing its hues.
 */
export function resampleRamp(colors: readonly string[], n: number): string[] {
  if (n === colors.length) return [...colors];
  if (colors.length === 1) return Array(n).fill(colors[0]);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = (n === 1 ? 0.5 : i / (n - 1)) * (colors.length - 1);
    const j = Math.min(colors.length - 2, Math.floor(p));
    out.push(mixHexHsl(colors[j], colors[j + 1], p - j));
  }
  return out;
}

/** Apply an HSL transform to every color of a ramp. */
export function mapRamp(
  colors: readonly string[],
  fn: (h: number, s: number, l: number, t: number) => [number, number, number],
): string[] {
  return colors.map((c, i) => {
    const [h, s, l] = rgbToHsl(...hexToRgb(c));
    const t = colors.length === 1 ? 0.5 : i / (colors.length - 1);
    const [h2, s2, l2] = fn(h, s, l, t);
    return rgbToHex(...hslToRgb(h2, Math.max(0, Math.min(1, s2)), Math.max(0, Math.min(1, l2))));
  });
}

export interface RampOptions {
  /** Total hue swing dark → light, in degrees. Negative reverses direction. */
  hueShiftDeg?: number;
  lumaMin?: number;
  lumaMax?: number;
  /** How much extra saturation the shadow end gets. */
  satShadowBoost?: number;
}

/**
 * Build a shade ramp from one base color — the classic pixel-art recipe:
 * shadows darker, more saturated, hue-shifted one way; highlights the other.
 */
export function buildRamp(name: string, baseHex: string, steps: number, opts: RampOptions = {}): Ramp {
  const { hueShiftDeg = 24, lumaMin = 0.16, lumaMax = 0.8, satShadowBoost = 0.12 } = opts;
  const [r, g, b] = hexToRgb(baseHex);
  const [h, s] = rgbToHsl(r, g, b);
  const colors: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = steps === 1 ? 0.5 : i / (steps - 1);
    const hue = h + hueShiftDeg * (t - 0.5);
    const sat = Math.max(0, Math.min(1, s + satShadowBoost * (0.5 - t) * 2));
    const lum = lumaMin + (lumaMax - lumaMin) * t;
    colors.push(rgbToHex(...hslToRgb(hue, sat, lum)));
  }
  return { name, colors };
}
