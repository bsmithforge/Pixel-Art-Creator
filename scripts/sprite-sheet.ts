// Run: npx vite-node scripts/sprite-sheet.ts [output.png]
// No canvas/DOM dependency; PNG chunks use fflate + a small CRC32 writer.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { zlibSync } from "fflate";
import { characterSprite } from "../src/core/gen/sprite";
import { FACINGS } from "../src/core/gen/sprite/facing";
import { RIG_ANIMATION_IDS } from "../src/core/gen/sprite/rig";
import { STYLE_PRESETS } from "../src/core/style/profile";
import { toRGBA } from "../src/core/pixelbuffer";

const scale = 4, cellW = 36 * scale, cellH = 52 * scale;
const width = cellW * 8, height = cellH * 12;
const raw = new Uint8Array((width * 4 + 1) * height);
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const at = y * (width * 4 + 1) + 1 + x * 4;
  const color = x % cellW === 0 || y % cellH === 0 ? 64 : 26;
  raw.set([color, color, color + 8, 255], at);
}
const manifest: { animation: string; facing: string; keys: string[] }[] = [];
for (const animation of RIG_ANIMATION_IDS) for (const facing of FACINGS) {
  const result = characterSprite.generate("contact-sheet", { animation, facing }, STYLE_PRESETS[0]);
  const row = manifest.length;
  manifest.push({ animation, facing, keys: result.layers!.map(f => f.animation!.key) });
  result.layers!.forEach((frame, col) => {
    const rgba = toRGBA(frame.buffer, result.palette!.table);
    for (let y = 0; y < frame.buffer.height * scale; y++) for (let x = 0; x < frame.buffer.width * scale; x++) {
      const source = (Math.floor(y / scale) * frame.buffer.width + Math.floor(x / scale)) * 4;
      if (!rgba[source + 3]) continue;
      const dest = (row * cellH + y + 2 * scale) * (width * 4 + 1) + 1 + (col * cellW + x + 2 * scale) * 4;
      raw.set(rgba.subarray(source, source + 4), dest);
    }
  });
}
function u32(n: number) { return new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]); }
function chunk(name: string, data: Uint8Array) {
  const body = new Uint8Array(4 + data.length);
  body.set(new TextEncoder().encode(name)); body.set(data, 4);
  let crc = 0xffffffff;
  for (const b of body) { crc ^= b; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return new Uint8Array([...u32(data.length), ...body, ...u32((crc ^ 0xffffffff) >>> 0)]);
}
const ihdr = new Uint8Array([...u32(width), ...u32(height), 8, 6, 0, 0, 0]);
const chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw)), chunk("IEND", new Uint8Array())];
const output = resolve(process.argv[2] ?? `${tmpdir()}/pixel-art-creator/sprite-sheet.png`);
mkdirSync(dirname(output), { recursive: true });
const png = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
let offset = 0; for (const c of chunks) { png.set(c, offset); offset += c.length; }
writeFileSync(output, png);
writeFileSync(output.replace(/\.png$/i, "") + ".json", JSON.stringify(manifest, null, 2));
console.log(output);
console.table(manifest.map(({ animation, facing }, row) => ({ row: row + 1, animation, facing })));
