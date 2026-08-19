// The G-buffer a sprite is assembled into before it is coloured.
//
// v2 blitted palette indices straight into a PixelBuffer and then shaded the
// result, so the shading pass could only see a silhouette: it had no idea which
// part a pixel belonged to, how far forward that part sat, or what shape the
// part was. An arm crossing a torso in the same ramp was therefore invisible,
// and the shading it *could* do was rim-tracing — the textbook definition of
// pillow shading.
//
// Here every pixel carries four extra facts: which ramp it draws from, its
// authored tone, which part instance owns it, and that part's draw depth. That
// is enough for the shading pass to light a limb like a limb, darken a part
// where a nearer part overlaps it, and put the dark outline only on the side
// facing away from the light.

/**
 * How a part's volume is shaded. This is an artist's convention attached to a
 * slot, not a surface normal recovered from pixels: a limb is drawn as a
 * cylinder because that is how limbs are drawn, and a head as a sphere.
 */
export type Form = "flat" | "cylinder" | "sphere";

export const FORM_IDS: Record<Form, number> = { flat: 0, cylinder: 1, sphere: 2 };

/** Slot → how that part reads as a volume. Unknown slots stay flat. */
export const SLOT_FORM: Record<string, Form> = {
  torso: "cylinder",
  arms: "cylinder",
  legs: "cylinder",
  head: "sphere",
  hair: "sphere",
  hat: "sphere",
  body: "sphere",
  // A blade or a staff is a few pixels across — there is no volume to describe,
  // and the light/dark edge pair the outline pass gives it is the whole read.
  item: "flat",
  face: "flat",
};

export class MaterialBuffer {
  /** 0 = empty, otherwise 1-based index into the palette's ramp list. */
  readonly ramp: Uint8Array;
  /** Authored tone, 0 = darkest shade of the ramp, 1 = lightest. */
  readonly tone: Float32Array;
  /** Draw depth of the owning part (the skeleton anchor's z). */
  readonly depth: Uint8Array;
  /** 1-based part-instance id, so two parts sharing a ramp still separate. */
  readonly part: Uint8Array;
  readonly form: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    const n = width * height;
    this.ramp = new Uint8Array(n);
    this.tone = new Float32Array(n);
    this.depth = new Uint8Array(n);
    this.part = new Uint8Array(n);
    this.form = new Uint8Array(n);
  }

  idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  filled(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.ramp[y * this.width + x] !== 0;
  }

  set(x: number, y: number, ramp: number, tone: number, depth: number, part: number, form: number): void {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.ramp[i] = ramp;
    this.tone[i] = tone;
    this.depth[i] = depth;
    this.part[i] = part;
    this.form[i] = form;
  }

  /**
   * Mirrored copy. Limbs are mirrored BEFORE form shading, never after: a flip
   * applied to already-shaded pixels mirrors the lighting too, and the far arm
   * comes out lit from the wrong side.
   */
  flippedX(): MaterialBuffer {
    const out = new MaterialBuffer(this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const si = y * this.width + x;
        const di = y * this.width + (this.width - 1 - x);
        out.ramp[di] = this.ramp[si];
        out.tone[di] = this.tone[si];
        out.depth[di] = this.depth[si];
        out.part[di] = this.part[si];
        out.form[di] = this.form[si];
      }
    }
    return out;
  }

  /**
   * Painter's blit. Callers composite back-to-front, so a later stamp simply
   * overwrites — which is also what records the correct `depth` for the visible
   * pixel, and therefore what the contact pass reads.
   */
  blit(src: MaterialBuffer, dx: number, dy: number): void {
    for (let y = 0; y < src.height; y++) {
      for (let x = 0; x < src.width; x++) {
        const si = y * src.width + x;
        if (src.ramp[si] === 0) continue;
        this.set(dx + x, dy + y, src.ramp[si], src.tone[si], src.depth[si], src.part[si], src.form[si]);
      }
    }
  }
}
