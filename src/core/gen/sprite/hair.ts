// Hair, drawn from parameters in the order a pixel artist builds it
// (Slynyrd Pixelblog 29): one flat silhouette mass around the skull, the
// hairline cut over the forehead, the length down the sides and back, the
// crown treatment, locks and a tail — then the shadow under the bangs and a
// shine band on the crown. Every pixel is derived from the skull geometry the
// body already computed, so hair follows any head size and any facing.

import { PixelBuffer } from "../../pixelbuffer";
import type { Facing } from "./facing";
import type { Hair } from "./character";
import { fillRectMask, maskOf, type BodyPlan, type BodyPose, type RasterLayer } from "./body";

/** What `bodyLayers` knows about the skull; hair is drawn relative to it. */
export interface SkullGeometry {
  /** Row of the skull's top pixel. */
  top: number;
  /** Width of each skull row, top to bottom. */
  rows: number[];
  /** Left edge of each skull row. */
  rowLeft: (row: number) => number;
  /** Head centre x (the face centre in front/back; the skull centre in profile). */
  centreX: number;
}

export function hairLayers(
  plan: BodyPlan,
  facing: Facing,
  pose: BodyPose,
  skull: SkullGeometry,
  hair: Hair | null,
): RasterLayer[] {
  if (!hair) return [];
  const side = facing === "side";
  const back = facing === "back";
  const mask = maskOf(plan);
  const shade = maskOf(plan);
  const light = maskOf(plan);
  const { top, rows, rowLeft, centreX } = skull;
  const H = rows.length;
  const right = (row: number): number => rowLeft(row) + rows[row] - 1;
  // Screen-space sweep: the back view sees the part from behind.
  const sweep = back ? -hair.sweep : hair.sweep;
  const hairline = 2;                       // skull row where skin begins on the forehead
  const eyeRow = Math.round(H * 0.5);
  const set = (x: number, y: number): void => { if (y >= 1) mask.set(x, y, 1); };
  const hline = (x0: number, x1: number, y: number): void => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set(x, y); };

  // Rows available above the skull in THIS frame (row 0 stays clear). When an
  // airborne frame lifts a tall figure into the cell top, the crown compresses
  // to fit instead of being clipped — a squashed crown reads; a beheaded one
  // does not.
  const room = Math.max(0, top - 1);
  const crownNeed = hair.top === "spiky" || hair.top === "crest" ? 3 : hair.top === "round" ? 1 : 0;
  const vol = Math.min(hair.volume, Math.max(0, room - crownNeed)) as 0 | 1 | 2;
  const crownRoom = Math.max(0, room - vol);

  // 1. Mass: the skull from the crown to the hairline, stood off by `volume`
  //    on top and (profile/back) behind, down the back of the skull to the nape.
  for (let row = 0; row < hairline; row++) {
    const extra = row === 0 ? vol : Math.min(vol, 1);
    hline(rowLeft(row) - extra, right(row) + extra, top + row);
  }
  for (let v = 1; v <= vol; v++) hline(rowLeft(0) + (v === vol ? 1 : 0), right(0) - (v === vol ? 1 : 0), top - v);
  if (side) {
    // Behind the face: the cranium's back half, all the way to the nape.
    for (let row = hairline; row < H - 1; row++) {
      const backEdge = rowLeft(row) - Math.min(vol, 1);
      hline(backEdge, rowLeft(row) + Math.max(1, Math.floor(rows[row] * 0.45)), top + row);
    }
  } else if (back) {
    for (let row = hairline; row < H - 1; row++) hline(rowLeft(row) - Math.min(vol, 1), right(row) + Math.min(vol, 1), top + row);
  }

  // 2. Fringe: the hairline cut across the forehead.
  const drop: number = hair.fringeDrop;
  if (!back && hair.fringe !== "none" && drop > 0) {
    if (side) {
      // The bangs are the front-edge overhang over the forehead rows.
      const front = right(hairline);
      for (let d = 0; d < drop; d++) {
        const row = hairline + d;
        if (row > eyeRow) break;
        const reach = hair.fringe === "swept" ? Math.max(0, 1 - d) : hair.fringe === "jagged" ? (d % 2 === 0 ? 1 : 0) : 1;
        hline(right(row) - 1, front + reach, top + row);
      }
    } else {
      const l = rowLeft(hairline);
      const r = right(hairline);
      const w = r - l + 1;
      for (let x = l; x <= r; x++) {
        const u = (x - l) / Math.max(1, w - 1);          // 0 left … 1 right
        let len: number = drop;
        switch (hair.fringe) {
          case "straight": break;
          case "swept": {
            // A diagonal cut: the hairline shows on the away side and the
            // bangs come down over the brow on the sweep side.
            const toward = sweep >= 0 ? u : 1 - u;
            len = Math.round((drop + 1) * toward);
            break;
          }
          case "parted": {
            // Two lobes leaving a one-pixel gap just off centre.
            const partX = centreX + sweep;
            if (x === partX) len = 0;
            else len = Math.max(1, drop - (Math.abs(x - partX) <= 1 ? 1 : 0));
            break;
          }
          case "jagged":
            len = drop - ((x - l) % 2 === 0 ? 0 : 1);      // two-pixel teeth
            break;
        }
        for (let d = 0; d < len; d++) if (hairline + d <= eyeRow) set(x, top + hairline + d);
      }
    }
  }

  // 3. Length: down the sides (front), behind the neck (profile), across the back.
  const shoulderRow = pose.shoulderL.y;
  const lengthRow = [top + hairline, top + eyeRow, top + H - 1, shoulderRow + 1, shoulderRow + 6][hair.length];
  if (hair.length >= 1) {
    if (side) {
      const napeLeft = rowLeft(H - 1) - 1 - Math.min(vol, 1);
      for (let y = top + hairline; y <= Math.min(lengthRow, plan.cellH - 2); y++) {
        const w = hair.length >= 3 ? 3 : 2;
        hline(napeLeft - (hair.length >= 2 ? 1 : 0), napeLeft - (hair.length >= 2 ? 1 : 0) + w - 1, y);
      }
    } else if (back) {
      for (let y = top + hairline; y <= Math.min(lengthRow, plan.cellH - 2); y++) {
        const row = Math.min(H - 1, y - top);
        const l = rowLeft(row) - Math.min(vol, 1);
        const r = right(row) + Math.min(vol, 1);
        if (hair.length <= 1 && y > top + eyeRow) { hline(l, l + 1, y); hline(r - 1, r, y); }
        else hline(l, r, y);
      }
    } else {
      // Front: the mass shows beside the face from the temples down.
      for (let y = top + hairline; y <= Math.min(lengthRow, plan.cellH - 2); y++) {
        const row = Math.min(H - 1, y - top);
        const l = rowLeft(row) - Math.min(vol, 1);
        const r = right(row) + Math.min(vol, 1);
        hline(l, l + (hair.length >= 2 ? 1 : 0), y);
        hline(r - (hair.length >= 2 ? 1 : 0), r, y);
      }
    }
  }

  // 4. Crown: round, spiky tufts around the outline, or a crest.
  const crownTop = top - vol;
  if (hair.top === "round" && crownRoom >= 1) hline(rowLeft(0) + 1, right(0) - 1, crownTop - 1);
  if (hair.top === "crest") {
    // A three-wide ridge standing three pixels proud, forehead to nape.
    const rise = Math.min(3, crownRoom);
    if (side) fillRectMask(mask, rowLeft(0) - 1, crownTop - rise, right(0) + 1, crownTop);
    else fillRectMask(mask, centreX - 1, crownTop - rise, centreX + 1, crownTop);
  }
  if (hair.top === "spiky") {
    // Big serrations on a mass (Crono, not a crown): a sawtooth skyline with
    // a six-column period — heights 1,2,3,4,3,2 — so each spike is five wide
    // at the base, four tall, and neighbours overlap at their bases with no
    // valley reaching the skull. Outer spikes lean outward; in profile every
    // spike rakes back toward the nape. Sideways spikes at the temples.
    const l = rowLeft(0) - vol;
    const r = right(0) + vol;
    const period = 6;
    const skyline = [1, 2, 3, 4, 3, 2];
    const mid = (l + r) / 2;
    for (let x = l; x <= r; x++) {
      const phase = ((x - l + 1) % period + period) % period;
      const height = Math.min(crownRoom, skyline[phase]);
      const lean = side ? -1 : x < mid - 2 ? -1 : x > mid + 2 ? 1 : 0;
      for (let i = 1; i <= height; i++) set(x + lean * Math.floor((i - 1) / 2), crownTop - i);
    }
    // Temple spikes: a sideways triangle three long, two thick at the base.
    const v = Math.min(vol, 1);
    const temple = (row: number, edge: number, dir: number): void => {
      if (!mask.get(edge, top + row)) return;
      hline(edge + dir, edge + 3 * dir, top + row);
      hline(edge + dir, edge + 2 * dir, top + row + 1);
      set(edge + dir, top + row - 1);
    };
    if (side) { temple(1, rowLeft(1) - v, -1); temple(4, rowLeft(4) - v, -1); }
    else { temple(1, rowLeft(1) - v, -1); temple(1, right(1) + v, 1); }
  }

  // 5. Side locks in front of the ears.
  if (hair.sideLocks > 0 && !back) {
    const dropTo = top + eyeRow + hair.sideLocks * 2;
    if (side) {
      const x = rowLeft(3) + Math.max(1, Math.floor(rows[3] * 0.45)) + 1;
      for (let y = top + hairline + 1; y <= dropTo; y++) set(x, y);
    } else {
      for (let y = top + hairline + 1; y <= dropTo; y++) {
        const row = Math.min(H - 1, y - top);
        set(rowLeft(row) - Math.min(vol, 1), y);
        set(right(row) + Math.min(vol, 1), y);
      }
    }
  }

  // 6. Tail.
  if (hair.tail === "ponytail") {
    if (side) {
      const x = rowLeft(1) - 1 - Math.min(vol, 1);
      for (let y = top + 1; y <= shoulderRow + 2; y++) hline(x - 1, x, y);
    } else if (back) {
      for (let y = top + 3; y <= shoulderRow + 3; y++) hline(centreX - 1, centreX + 1, y);
    }
  }
  if (hair.tail === "bun") {
    if (side) fillRectMask(mask, rowLeft(1) - 3, top, rowLeft(1) - 1, top + 2);
    else if (back) fillRectMask(mask, centreX - 1, top + 1, centreX + 1, top + 3);
  }

  // 7. Shadow under the bangs and beside the face; shine on the crown.
  if (!back && hair.fringe !== "none" && drop > 0) {
    const y = top + hairline + drop - 1;
    for (let x = 0; x < plan.cellW; x++) if (mask.get(x, y) && !mask.get(x, y + 1)) shade.set(x, y, 1);
  }
  if (hair.shine) {
    // A dashed arc one row under the crown's top edge: 2px dashes, 1px gaps.
    const y = crownTop + 1;
    const l = rowLeft(0) - vol + (side ? 0 : 1);
    const r = right(0) + vol - 1;
    for (let x = l, k = 0; x <= r; x++, k++) if (k % 3 !== 2 && mask.get(x, y) && mask.get(x, y - 1)) light.set(x, y, 1);
  }

  const layer: RasterLayer = { name: "hair", role: "hair", tone: 0.6, depth: 64, form: "sphere", mask, shade, light };
  return [layer];
}

/** Hair pixels that stand off the skull (used by tests for tuft counts). */
export function countTufts(mask: PixelBuffer, crownTop: number): number {
  let tufts = 0;
  for (let x = 0; x < mask.width; x++) if (mask.get(x, crownTop - 1) && !mask.get(x - 1, crownTop - 1)) tufts++;
  return tufts;
}
