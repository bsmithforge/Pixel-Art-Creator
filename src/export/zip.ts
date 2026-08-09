// Zip export for multi-file assets (parallax layer stacks, later whole packs).

import { zipSync } from "fflate";
import type { LayerResult } from "../core/gen/types";
import type { PixelBuffer } from "../core/pixelbuffer";
import type { Palette } from "../core/palette";
import { bufferToPngBlob, downloadBlob } from "./png";

async function pngBytes(buf: PixelBuffer, palette: Palette, scale: number): Promise<Uint8Array> {
  const blob = await bufferToPngBlob(buf, palette, scale);
  return new Uint8Array(await blob.arrayBuffer());
}

export async function downloadLayersZip(
  baseName: string,
  composed: PixelBuffer,
  layers: LayerResult[],
  palette: Palette,
  scale = 1,
): Promise<void> {
  const files: Record<string, Uint8Array> = {};
  files[`${baseName}/composed.png`] = await pngBytes(composed, palette, scale);
  for (const layer of layers) {
    files[`${baseName}/${layer.name}.png`] = await pngBytes(layer.buffer, palette, scale);
  }
  const zipped = zipSync(files);
  downloadBlob(new Blob([zipped], { type: "application/zip" }), `${baseName}-layers.zip`);
}
