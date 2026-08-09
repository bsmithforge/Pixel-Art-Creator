// Indexed-color pixel grid. Values are palette indices; 0 is always transparent.
// Generators only ever touch indices — actual colors resolve at render/export,
// which is what makes palette swaps and style passes lossless.

export class PixelBuffer {
  readonly data: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    data?: Uint8Array,
  ) {
    this.data = data ?? new Uint8Array(width * height);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Out-of-bounds reads return 0 (transparent). */
  get(x: number, y: number): number {
    return this.inBounds(x, y) ? this.data[y * this.width + x] : 0;
  }

  /** Out-of-bounds writes are ignored. */
  set(x: number, y: number, value: number): void {
    if (this.inBounds(x, y)) this.data[y * this.width + x] = value;
  }

  fill(value: number): this {
    this.data.fill(value);
    return this;
  }

  clone(): PixelBuffer {
    return new PixelBuffer(this.width, this.height, this.data.slice());
  }

  /** Copy src onto this buffer; transparent (0) source pixels are skipped. */
  blit(src: PixelBuffer, dx: number, dy: number, opts: { flipX?: boolean } = {}): void {
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const sx = opts.flipX ? src.width - 1 - x : x;
        const v = src.data[y * src.width + sx];
        if (v !== 0) this.set(dx + x, dy + y, v);
      }
    }
  }

  /** Flatten layers bottom-up into a new buffer. */
  static composite(layers: readonly PixelBuffer[], width: number, height: number): PixelBuffer {
    const out = new PixelBuffer(width, height);
    for (const layer of layers) out.blit(layer, 0, 0);
    return out;
  }
}

/** Expand indices to RGBA bytes using a 256-entry color table (from Palette). */
export function toRGBA(buf: PixelBuffer, colorTable: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(buf.width * buf.height * 4);
  for (let i = 0; i < buf.data.length; i++) {
    const c = buf.data[i] * 4;
    const o = i * 4;
    out[o] = colorTable[c];
    out[o + 1] = colorTable[c + 1];
    out[o + 2] = colorTable[c + 2];
    out[o + 3] = colorTable[c + 3];
  }
  return out;
}
