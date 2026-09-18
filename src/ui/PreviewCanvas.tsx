import { useEffect, useRef } from "react";
import type { PixelBuffer } from "../core/pixelbuffer";
import type { FrameGuides } from "../core/gen/types";
import { drawBuffer } from "./canvasDraw";

export function PreviewCanvas({
  buffer,
  colorTable,
  maxWidth = 640,
  maxHeight = 420,
  showGrid = false,
  guides,
  checker = true,
}: {
  buffer: PixelBuffer;
  colorTable: Uint8Array;
  maxWidth?: number;
  maxHeight?: number;
  showGrid?: boolean;
  guides?: FrameGuides;
  checker?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const scale = Math.max(
    1,
    Math.min(8, Math.floor(maxWidth / buffer.width), Math.floor(maxHeight / buffer.height)),
  );

  useEffect(() => {
    if (ref.current) drawBuffer(ref.current, buffer, colorTable, scale, { checker, grid: showGrid,
      overlay: guides ? (ctx, s) => {
        ctx.strokeStyle = "#59f7df"; ctx.lineWidth = 1.5;
        for (const [a, b] of guides.lines) {
          ctx.beginPath(); ctx.moveTo((a[0] + 0.5) * s, (a[1] + 0.5) * s);
          ctx.lineTo((b[0] + 0.5) * s, (b[1] + 0.5) * s); ctx.stroke();
        }
        ctx.fillStyle = "#ffdb70";
        for (const point of guides.points) {
          ctx.beginPath(); ctx.arc((point.x + 0.5) * s, (point.y + 0.5) * s, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      } : undefined,
    });
  }, [buffer, colorTable, scale, showGrid, guides, checker]);

  return <canvas ref={ref} className="preview-canvas" />;
}

/** 1× thumbnail, CSS-scaled to its container. */
export function Thumb({
  buffer,
  colorTable,
  onClick,
  title,
}: {
  buffer: PixelBuffer;
  colorTable: Uint8Array;
  onClick?: () => void;
  title?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (ref.current) drawBuffer(ref.current, buffer, colorTable, 1, {});
  }, [buffer, colorTable]);

  return <canvas ref={ref} className="thumb-canvas" onClick={onClick} title={title} />;
}
