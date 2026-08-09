// Zip export for multi-file assets. Parallax stacks ship as sortable
// back-to-front PNGs plus a layers.json sidecar with per-layer scroll factor,
// loop flag, and z-order — the format engines actually consume (Godot
// motion_scale/motion_mirroring, Unity script factors, Phaser TileSprite,
// GameMaker Horizontal Tile).

import { zipSync } from "fflate";
import type { LayerResult } from "../core/gen/types";
import type { PixelBuffer } from "../core/pixelbuffer";
import type { Palette } from "../core/palette";
import { bufferToPngBlob, downloadBlob, slug } from "./png";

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

  const meta: object[] = [];
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const file = `${i}_${slug(layer.name)}.png`;
    files[`${baseName}/${file}`] = await pngBytes(layer.buffer, palette, scale);
    meta.push({
      file,
      name: layer.name,
      z: i,
      scrollFactor: layer.meta ? { x: layer.meta.scrollX, y: layer.meta.scrollY } : { x: 1, y: 1 },
      loop: layer.meta?.loop ?? false,
      autoScrollX: layer.meta?.autoScrollX ?? 0,
      scale,
    });
  }
  files[`${baseName}/layers.json`] = new TextEncoder().encode(JSON.stringify({ v: 1, layers: meta }, null, 2));

  const zipped = zipSync(files);
  downloadBlob(new Blob([zipped], { type: "application/zip" }), `${baseName}-layers.zip`);
}
