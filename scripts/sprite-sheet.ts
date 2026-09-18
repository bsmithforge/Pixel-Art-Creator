// Headless contact sheet for the character rig — the primary way to LOOK at a pose
// change without running the app.
//
//   npx vite-node scripts/sprite-sheet.ts [--animation walk,run] [--facing front,side]
//       [--scale 6] [--bones] [--dump] [--frames 8|6|4]
//       [--height 34..44] [--muscle-size 0..1] [--muscle-definition 0..1]
//       [--female] [--out sheet.png]
//
// One row per animation × facing (two rows with --bones: the shaded raster, then a dimmed
// copy with joints and bones drawn over it). --dump prints every joint per frame so a
// table edit can be sanity-checked numerically. No canvas/DOM: PNG chunks are written
// with fflate + a small CRC32.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { zlibSync } from "fflate";
import { characterSprite } from "../src/core/gen/sprite";
import { FACINGS, type Facing } from "../src/core/gen/sprite/facing";
import { BODY_PLAN, bodyPlanFor } from "../src/core/gen/sprite/body";
import { resolveCharacter } from "../src/core/gen/sprite/character";
import { rigAnimation, RIG_ANIMATION_IDS, type RigAnimationId } from "../src/core/gen/sprite/rig";
import { STYLE_PRESETS } from "../src/core/style/profile";
import { toRGBA } from "../src/core/pixelbuffer";

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(`--${name}`);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const list = <T extends string>(name: string, all: readonly T[]): T[] => {
  const raw = opt(name);
  if (!raw) return [...all];
  const picked = raw.split(",").map((s) => s.trim()) as T[];
  const bad = picked.filter((p) => !all.includes(p));
  if (bad.length) throw new Error(`unknown --${name} ${bad.join(",")}; expected one of ${all.join(",")}`);
  return picked;
};

const animations = list("animation", RIG_ANIMATION_IDS);
const facings = list("facing", FACINGS);
const scale = Number(opt("scale") ?? 4);
const bones = flag("bones");
const frames = opt("frames");
const figureHeight = opt("height");
const muscleSize = opt("muscle-size");
const muscleDefinition = opt("muscle-definition");
const femaleBody = flag("female");
const style = STYLE_PRESETS[0];
// --seed picks the character; --seeds a,b,c renders one idle-rest row per
// seed (the cast view: does the seed actually produce different people?).
const seed = opt("seed") ?? "contact-sheet";
const seeds = opt("seeds")?.split(",").map((s) => s.trim()).filter(Boolean);
const overrides: Record<string, string | boolean> = {};
if (figureHeight) overrides.height = figureHeight;
if (muscleSize) overrides.muscleSize = muscleSize;
if (muscleDefinition) overrides.muscleDefinition = muscleDefinition;
if (femaleBody) overrides.femaleBody = true;
const renderPlan = bodyPlanFor(resolveCharacter(seed, overrides));

interface Row {
  animation: RigAnimationId;
  facing: Facing;
  keys: string[];
  cells: { rgba: Uint8ClampedArray; w: number; h: number }[];
  guides: { points: { x: number; y: number }[]; lines: [readonly [number, number], readonly [number, number]][] }[];
}

const rows: Row[] = [];
for (const rowSeed of seeds ?? [seed]) for (const animation of seeds ? (["idle"] as const) : animations) {
  for (const facing of facings) {
    const params: Record<string, string | boolean> = { ...overrides, animation, facing };
    if (frames) params.frames = frames;
    const result = characterSprite.generate(rowSeed, params, style);
    rows.push({
      animation,
      facing,
      keys: result.layers!.map((f) => f.animation!.key),
      cells: result.layers!.map((f) => ({ rgba: toRGBA(f.buffer, result.palette!.table), w: f.buffer.width, h: f.buffer.height })),
      guides: result.layers!.map((f) => f.guides!),
    });
  }
}

if (flag("dump")) {
  for (const animation of animations) {
    for (const facing of facings) {
      const anim = rigAnimation(renderPlan, facing, animation, frames === "6" || frames === "4" ? Number(frames) as 6 | 4 : 8);
      console.log(`\n== ${animation} / ${facing} ==`);
      const fmt = (p: { x: number; y: number }): string => `${p.x},${p.y}`;
      const table = anim.frames.map((f) => {
        const p = f.pose;
        return {
          key: f.key,
          ms: f.ms,
          root: `${p.pelvis.x - renderPlan.centerX},${p.pelvis.y}`,
          head: p.head.y,
          hipL: fmt(p.hipL), kneeL: fmt(p.kneeL), ankleL: fmt(p.footL), toeL: fmt(p.toeL), footL: p.feet.L,
          hipR: fmt(p.hipR), kneeR: fmt(p.kneeR), ankleR: fmt(p.footR), toeR: fmt(p.toeR), footR: p.feet.R,
          shL: fmt(p.shoulderL), elL: fmt(p.elbowL), handL: fmt(p.handL), zL: p.handL.z,
          shR: fmt(p.shoulderR), elR: fmt(p.elbowR), handR: fmt(p.handR), zR: p.handR.z,
          clamp: Math.max(...p.reachErrors).toFixed(2),
        };
      });
      console.table(table);
    }
  }
}

// ---- raster the sheet ----
const cellW = (Math.max(...rows.flatMap((r) => r.cells.map((c) => c.w))) + 4) * scale;
const cellH = (Math.max(...rows.flatMap((r) => r.cells.map((c) => c.h))) + 4) * scale;
const cols = Math.max(...rows.map((r) => r.cells.length));
const rowsOut = rows.length * (bones ? 2 : 1);
const width = cellW * cols;
const height = cellH * rowsOut;
const stride = width * 4 + 1;
const raw = new Uint8Array(stride * height);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const at = y * stride + 1 + x * 4;
    const grid = x % cellW === 0 || y % cellH === 0;
    const v = grid ? 64 : 26;
    raw[at] = v; raw[at + 1] = v; raw[at + 2] = v + 8; raw[at + 3] = 255;
  }
}
const put = (x: number, y: number, r: number, g: number, b: number): void => {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const at = y * stride + 1 + x * 4;
  raw[at] = r; raw[at + 1] = g; raw[at + 2] = b; raw[at + 3] = 255;
};
const blitCell = (row: number, col: number, cell: Row["cells"][number], dim: number): void => {
  const ox = col * cellW + 2 * scale;
  const oy = row * cellH + 2 * scale;
  for (let y = 0; y < cell.h; y++) {
    for (let x = 0; x < cell.w; x++) {
      const s = (y * cell.w + x) * 4;
      if (!cell.rgba[s + 3]) continue;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        put(ox + x * scale + dx, oy + y * scale + dy, cell.rgba[s] * dim, cell.rgba[s + 1] * dim, cell.rgba[s + 2] * dim);
      }
    }
  }
};
const line = (row: number, col: number, a: readonly [number, number], b: readonly [number, number], rgb: [number, number, number]): void => {
  const ox = col * cellW + 2 * scale + Math.floor(scale / 2);
  const oy = row * cellH + 2 * scale + Math.floor(scale / 2);
  const steps = Math.max(1, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * scale;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    put(ox + Math.round((a[0] + (b[0] - a[0]) * t) * scale), oy + Math.round((a[1] + (b[1] - a[1]) * t) * scale), ...rgb);
  }
};
const dot = (row: number, col: number, p: { x: number; y: number }, rgb: [number, number, number]): void => {
  const ox = col * cellW + 2 * scale + Math.floor(scale / 2);
  const oy = row * cellH + 2 * scale + Math.floor(scale / 2);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(ox + p.x * scale + dx, oy + p.y * scale + dy, ...rgb);
};

rows.forEach((row, i) => {
  const r0 = i * (bones ? 2 : 1);
  row.cells.forEach((cell, col) => blitCell(r0, col, cell, 1));
  if (!bones) return;
  row.cells.forEach((cell, col) => {
    blitCell(r0 + 1, col, cell, 0.35);
    const g = row.guides[col];
    for (const [a, b] of g.lines) {
      const ground = a[1] === b[1] && a[1] === renderPlan.soleY;
      line(r0 + 1, col, a, b, ground ? [200, 60, 200] : [255, 220, 40]);
    }
    for (const p of g.points) dot(r0 + 1, col, p, [40, 230, 255]);
  });
});

function u32(n: number): Uint8Array { return new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]); }
function chunk(name: string, data: Uint8Array): Uint8Array {
  const body = new Uint8Array(4 + data.length);
  body.set(new TextEncoder().encode(name));
  body.set(data, 4);
  let crc = 0xffffffff;
  for (const b of body) { crc ^= b; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return new Uint8Array([...u32(data.length), ...body, ...u32((crc ^ 0xffffffff) >>> 0)]);
}
const ihdr = new Uint8Array([...u32(width), ...u32(height), 8, 6, 0, 0, 0]);
const chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlibSync(raw)), chunk("IEND", new Uint8Array())];
const output = resolve(opt("out") ?? `${tmpdir()}/pixel-art-creator/sprite-sheet.png`);
mkdirSync(dirname(output), { recursive: true });
const png = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
let offset = 0;
for (const c of chunks) { png.set(c, offset); offset += c.length; }
writeFileSync(output, png);
writeFileSync(output.replace(/\.png$/i, "") + ".json", JSON.stringify(rows.map(({ animation, facing, keys }) => ({ animation, facing, keys })), null, 2));
console.log(output, `${width}×${height}`);
console.table(rows.map(({ animation, facing, keys }, i) => ({ row: i + 1, animation, facing, frames: keys.length, keys: keys.join(" ") })));
