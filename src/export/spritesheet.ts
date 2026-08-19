// Animated spritesheet export: frames packed into one horizontal strip PNG
// plus a frame atlas JSON, zipped together — the format every engine eats.

import { zipSync } from "fflate";
import { PixelBuffer } from "../core/pixelbuffer";
import type { Palette } from "../core/palette";
import type { LayerResult } from "../core/gen/types";
import { bufferToPngBlob, downloadBlob } from "./png";

export async function downloadSheetZip(
  baseName: string,
  frames: LayerResult[],
  palette: Palette,
  scale = 1,
): Promise<void> {
  const fw = frames[0].buffer.width;
  const fh = frames[0].buffer.height;
  const sheet = new PixelBuffer(fw * frames.length, fh);
  frames.forEach((f, i) => sheet.blit(f.buffer, i * fw, 0));

  const atlas = buildSheetAtlas(frames, scale);

  const pngBlob = await bufferToPngBlob(sheet, palette, scale);
  const files = {
    [`${baseName}/sheet.png`]: new Uint8Array(await pngBlob.arrayBuffer()),
    [`${baseName}/atlas.json`]: new TextEncoder().encode(JSON.stringify(atlas, null, 2)),
  };
  downloadBlob(new Blob([zipSync(files)], { type: "application/zip" }), `${baseName}-sheet.zip`);
}

/** Pure atlas construction, kept separate so animation metadata is testable. */
export function buildSheetAtlas(frames: LayerResult[], scale = 1) {
  const fw = frames[0].buffer.width;
  const fh = frames[0].buffer.height;
  return {
    image: "sheet.png",
    frameWidth: fw * scale,
    frameHeight: fh * scale,
    frames: frames.map((f, i) => ({
      name: f.name,
      x: i * fw * scale,
      y: 0,
      w: fw * scale,
      h: fh * scale,
      ...(f.animation ? { animation: f.animation } : {}),
    })),
  };
}
