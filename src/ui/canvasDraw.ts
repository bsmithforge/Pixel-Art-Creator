import { toRGBA, type PixelBuffer } from "../core/pixelbuffer";

export interface DrawOptions {
  checker?: boolean;
  grid?: boolean;
  overlay?: (ctx: CanvasRenderingContext2D, scale: number) => void;
}

export function drawBuffer(
  canvas: HTMLCanvasElement,
  buf: PixelBuffer,
  colorTable: Uint8Array,
  scale: number,
  opts: DrawOptions = {},
): void {
  const w = buf.width * scale;
  const h = buf.height * scale;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  if (opts.checker) {
    const cell = 8;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? "#1b1926" : "#221f30";
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }

  const tmp = document.createElement("canvas");
  tmp.width = buf.width;
  tmp.height = buf.height;
  tmp.getContext("2d")!.putImageData(new ImageData(toRGBA(buf, colorTable), buf.width, buf.height), 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0, w, h);

  if (opts.grid && scale >= 4) {
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = scale; x < w; x += scale) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = scale; y < h; y += scale) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
  }
  opts.overlay?.(ctx, scale);
}
