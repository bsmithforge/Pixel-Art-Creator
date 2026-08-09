import { useEffect, useRef } from "react";
import type { PixelBuffer } from "../core/pixelbuffer";
import { drawBuffer } from "./canvasDraw";

export function PreviewCanvas({
  buffer,
  colorTable,
  maxWidth = 640,
  maxHeight = 420,
  showGrid = false,
}: {
  buffer: PixelBuffer;
  colorTable: Uint8Array;
  maxWidth?: number;
  maxHeight?: number;
  showGrid?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const scale = Math.max(
    1,
    Math.min(8, Math.floor(maxWidth / buffer.width), Math.floor(maxHeight / buffer.height)),
  );

  useEffect(() => {
    if (ref.current) drawBuffer(ref.current, buffer, colorTable, scale, { checker: true, grid: showGrid });
  }, [buffer, colorTable, scale, showGrid]);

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
