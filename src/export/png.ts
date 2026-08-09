// PNG export via canvas. Browser-only (uses DOM) — the core never imports this.

import { toRGBA, type PixelBuffer } from "../core/pixelbuffer";
import type { Palette } from "../core/palette";

export async function bufferToPngBlob(buf: PixelBuffer, palette: Palette, scale = 1): Promise<Blob> {
  const src = document.createElement("canvas");
  src.width = buf.width;
  src.height = buf.height;
  src.getContext("2d")!.putImageData(new ImageData(toRGBA(buf, palette.table), buf.width, buf.height), 0, 0);

  let canvas = src;
  if (scale > 1) {
    canvas = document.createElement("canvas");
    canvas.width = buf.width * scale;
    canvas.height = buf.height * scale;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))), "image/png");
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "") || "asset";
}
