import { describe, expect, it } from "vitest";
import { PixelBuffer } from "../core/pixelbuffer";
import type { LayerResult } from "../core/gen/types";
import { buildSheetAtlas, SHEET_ANIMATIONS, SHEET_FACINGS, type SheetRow } from "./spritesheet";

const frame = (id: string, i: number, key: string, ms: number, loop: boolean): LayerResult => ({
  name: `${id}-${String(i + 1).padStart(2, "0")}-${key}`,
  buffer: new PixelBuffer(32, 48).fill(i + 1),
  animation: { id, key, label: `${id} ${key}`, ms, loop },
});

describe("character sheet atlas", () => {
  it("lays out one row per animation × facing, padded to the longest animation", () => {
    const rows: SheetRow[] = [
      { animation: "idle", facing: "front", frames: [frame("idle", 0, "a", 300, true), frame("idle", 1, "b", 300, true)] },
      { animation: "idle", facing: "side", frames: [frame("idle", 0, "a", 300, true), frame("idle", 1, "b", 300, true)] },
      { animation: "jump", facing: "front", frames: [frame("jump", 0, "crouch", 100, false), frame("jump", 1, "rise", 140, false), frame("jump", 2, "apex", 160, false)] },
    ];
    const { sheet, atlas } = buildSheetAtlas(rows, 2);
    expect(atlas.columns).toBe(3);
    expect(atlas.rows).toBe(3);
    expect(atlas.cellWidth).toBe(64);
    expect(atlas.cellHeight).toBe(96);
    expect(sheet.width).toBe(32 * 3);
    expect(sheet.height).toBe(48 * 3);
    // Pixels land in their row/column; the padded cell stays transparent.
    expect(sheet.get(0, 0)).toBe(1);
    expect(sheet.get(32, 48)).toBe(2);
    expect(sheet.get(64, 96)).toBe(3);
    expect(sheet.get(64, 0)).toBe(0);
  });

  it("names frames uniquely across facings and preserves animation metadata", () => {
    const rows: SheetRow[] = [
      { animation: "walk", facing: "front", frames: [frame("walk", 0, "contact-L", 100, true)] },
      { animation: "walk", facing: "side", frames: [frame("walk", 0, "contact-L", 100, true)] },
    ];
    const { atlas } = buildSheetAtlas(rows);
    expect(atlas.frames.map(f => f.name)).toEqual(["walk-front-01-contact-L", "walk-side-01-contact-L"]);
    expect(atlas.frames[1]).toMatchObject({ x: 0, y: 48, w: 32, h: 48, facing: "side", animation: rows[1].frames[0].animation });
  });

  it("indexes animations by row with per-frame timing and loop flag", () => {
    const rows: SheetRow[] = [
      { animation: "jump", facing: "back", frames: [frame("jump", 0, "crouch", 100, false), frame("jump", 1, "rise", 140, false)] },
    ];
    const { atlas } = buildSheetAtlas(rows);
    expect(atlas.animations).toEqual([{
      id: "jump", facing: "back", row: 0, frames: ["jump-back-01-crouch", "jump-back-02-rise"],
      loop: false, ms: [100, 140], durationMs: 240,
    }]);
  });

  it("fixes the whole-character row order: idle, walk, run, jump × front, side, back", () => {
    expect([...SHEET_ANIMATIONS]).toEqual(["idle", "walk", "run", "jump"]);
    expect([...SHEET_FACINGS]).toEqual(["front", "side", "back"]);
  });
});
