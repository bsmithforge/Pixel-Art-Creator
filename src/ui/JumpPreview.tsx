import { useEffect, useState } from "react";
import type { LayerResult } from "../core/gen/types";
import { PreviewCanvas } from "./PreviewCanvas";
import { jumpHeight } from "./jumpMotion";

export function JumpPreview({ frame, colorTable, playing, showGrid, showBones }: {
  frame: LayerResult; colorTable: Uint8Array; playing: boolean; showGrid: boolean; showBones: boolean;
}) {
  const [clock, setClock] = useState({ frame: frame.name, progress: 0.5 });
  const progress = clock.frame === frame.name ? clock.progress : playing ? 0 : 0.5;
  useEffect(() => {
    if (!playing) {
      setClock(previous => previous.frame === frame.name ? previous : { frame: frame.name, progress: 0.5 });
      return;
    }
    setClock({ frame: frame.name, progress: 0 });
    const started = performance.now();
    let handle = 0;
    const tick = (now: number) => {
      const next = Math.min(1, (now - started) / (frame.animation?.ms ?? 100));
      setClock({ frame: frame.name, progress: next });
      if (next < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [frame, playing]);
  const height = jumpHeight(frame.animation?.key ?? "", progress);
  const scale = 8;
  const groundRow = frame.buffer.height - 3;
  const guides = showBones && frame.guides ? {
    ...frame.guides,
    lines: frame.guides.lines.filter(([a, b]) => !(a[1] === groundRow && b[1] === groundRow)),
  } : undefined;
  return <div className="jump-stage" aria-label="Jump motion preview"
    style={{ width: frame.buffer.width * scale, height: (frame.buffer.height + 18) * scale }}>
    <div className="jump-ground" style={{ bottom: 2 * scale }} />
    <div className="jump-shadow" style={{ bottom: scale, opacity: 0.55 - height * 0.02, transform: `translateX(-50%) scaleX(${1 - height * 0.025})` }} />
    <div className="jump-actor" data-height={Math.round(height)} style={{ transform: `translateY(${-Math.round(height) * scale}px)` }}>
      <PreviewCanvas buffer={frame.buffer} colorTable={colorTable} guides={guides} showGrid={showGrid} checker={false} />
    </div>
  </div>;
}
