import { describe, expect, it } from "vitest";
import {
  BODY_JOINTS, BODY_PLAN, MAX_FIGURE_HEIGHT, MIN_FIGURE_HEIGHT,
  bodyLayers, bodyPlanFor, bodyPlanForHeight, validateBodyPlan,
} from "./body";
import { FACINGS } from "./facing";
import { guidesFor, neutralRig, rigAnimation, RIG_ANIMATION_IDS, solveTwoBone } from "./rig";
import { bodyMask, distance, expectOneIsland, kneeAheadOfLine, maskKey, rowHasPixel, xorCount } from "./testUtil";

const plan = BODY_PLAN;
const SIDES = ["L", "R"] as const;
const CYCLES = ["walk", "run"] as const;
/** Frames on which one foot has just struck the ground and the legs are widest. */
const CONTACT_FRAMES = { walk: [0, 4], run: [2, 6] } as const;
const lifted = (attitude: string): boolean => attitude === "lift" || attitude === "sole";

describe("two-bone geometry", () => {
  it("preserves both lengths, chooses the bend side and reports unreachable targets", () => {
    for (const sign of [-1, 1]) {
      const result = solveTwoBone([0, 0], [0, 10], 7, 7, sign);
      expect(Math.hypot(...result.joint)).toBeCloseTo(7);
      expect(Math.hypot(result.joint[0], result.joint[1] - 10)).toBeCloseTo(7);
      expect(Math.sign(result.joint[0])).toBe(-sign);
      expect(result.clamped).toBe(0);
    }
    expect(solveTwoBone([0, 0], [0, 20], 7, 7).clamped).toBe(6);
    expect(solveTwoBone([0, 0], [0, 0], 7, 7).joint.every(Number.isFinite)).toBe(true);
    expect(solveTwoBone([0, 0], [0, 1], 7, 3).clamped).toBe(3);
  });
});

describe("mannequin rig", () => {
  it("validates the one body and neutral landmarks", () => {
    expect(validateBodyPlan(plan)).toEqual([]);
    for (const facing of FACINGS) {
      const pose = neutralRig(plan, facing);
      expect(pose.hipL.y).toBe(29); expect(pose.kneeL.y).toBe(36);
      expect(pose.footL.y).toBe(43); expect(pose.toeL.y).toBe(45);
      expect(pose.handL.y).toBe(30);
    }
  });
  it("derives valid integer rigs throughout the height range", () => {
    expect(bodyPlanFor({ height: BODY_PLAN.figureH, cellH: 48 })).toEqual({ ...BODY_PLAN, posture: 0.6 });
    expect(bodyPlanForHeight(-100).figureH).toBe(MIN_FIGURE_HEIGHT);
    expect(bodyPlanForHeight(100).figureH).toBe(MAX_FIGURE_HEIGHT);
    for (let height = MIN_FIGURE_HEIGHT; height <= MAX_FIGURE_HEIGHT; height++) {
      const sized = bodyPlanForHeight(height);
      expect(validateBodyPlan(sized), String(height)).toEqual([]);
      expect(sized.top).toBe(sized.soleY - height + 1);
      expect(sized.upperArmH + sized.forearmH).toBe(sized.trunkH);
    }
  });
  it("keeps both height extremes reachable, connected, and inside the cell", () => {
    for (const height of [MIN_FIGURE_HEIGHT, MAX_FIGURE_HEIGHT]) {
      const sized = bodyPlanForHeight(height);
      for (const facing of FACINGS) for (const id of RIG_ANIMATION_IDS) {
        for (const frame of rigAnimation(sized, facing, id).frames) {
          const tag = `${height}/${facing}/${id}/${frame.key}`;
          expect(Math.max(...frame.pose.reachErrors), tag).toBeLessThanOrEqual(0.5);
          for (const joint of BODY_JOINTS) {
            expect(frame.pose[joint].x, `${tag}/${joint}/x`).toBeGreaterThanOrEqual(0);
            expect(frame.pose[joint].x, `${tag}/${joint}/x`).toBeLessThan(sized.cellW);
            expect(frame.pose[joint].y, `${tag}/${joint}/y`).toBeGreaterThanOrEqual(0);
            expect(frame.pose[joint].y, `${tag}/${joint}/y`).toBeLessThan(sized.cellH);
          }
          expectOneIsland(bodyMask(sized, facing, frame.pose), tag);
        }
      }
    }
  });
  for (const facing of FACINGS) for (const id of RIG_ANIMATION_IDS) {
    it(`${facing}/${id}: integral in-cell joints, reachable fixed limbs, connected body and ground contact`, () => {
      for (const frame of rigAnimation(plan, facing, id).frames) {
        const tag = `${facing}/${id}/${frame.key}`, pose = frame.pose;
        for (const joint of BODY_JOINTS) {
          const p = pose[joint];
          expect(Number.isInteger(p.x) && Number.isInteger(p.y), `${tag}/${joint}`).toBe(true);
          expect(p.x, `${tag}/${joint}`).toBeGreaterThanOrEqual(0);
          expect(p.x, `${tag}/${joint}`).toBeLessThan(plan.cellW);
          expect(p.y, `${tag}/${joint}`).toBeGreaterThanOrEqual(0);
          expect(p.y, `${tag}/${joint}`).toBeLessThan(plan.cellH);
        }
        expect(Math.max(...pose.reachErrors), `${tag}: target clamped`).toBeLessThanOrEqual(0.5);
        for (const side of SIDES) for (const kind of ["arm", "leg"] as const) {
          const points = kind === "leg" ? [pose[`hip${side}`], pose[`knee${side}`], pose[`foot${side}`]]
            : [pose[`shoulder${side}`], pose[`elbow${side}`], pose[`hand${side}`]];
          const lengths = kind === "leg" ? [plan.thighH, plan.shinH] : [plan.upperArmH, plan.forearmH];
          const authored = frame.spec[`${kind}${side}`].reach ?? 1;
          const reach = authored === "fit"
            ? Math.min(1, distance(points[0], points[2]) / (lengths[0] + lengths[1]))
            : authored;
          for (let i = 1; i < 3; i++) {
            const length = distance(points[i - 1], points[i]);
            expect(Math.abs(length - lengths[i - 1] * reach), `${tag}/${kind}${side}`).toBeLessThanOrEqual(1);
          }
        }
        const layers = bodyLayers(plan, facing, pose);
        expectOneIsland(bodyMask(plan, facing, pose), tag);
        for (const side of SIDES) {
          const foot = layers.find(l => l.name === `foot-${side}`)!.mask;
          const points = [...foot.data].flatMap((pixel, index) => pixel
            ? [{ x: index % foot.width, y: Math.floor(index / foot.width) }]
            : []);
          const boundsArea = (Math.max(...points.map(p => p.x)) - Math.min(...points.map(p => p.x)) + 1)
            * (Math.max(...points.map(p => p.y)) - Math.min(...points.map(p => p.y)) + 1);
          expect(points.length, `${tag}: rectangular foot ${side}`).toBeLessThan(boundsArea);
          if (lifted(pose.feet[side])) continue;
          expect(rowHasPixel(foot, plan.soleY), `${tag}: planted foot ${side} off the sole row`).toBe(true);
          expect(frame.spec.root[1], `${tag}: planted frame above standing height`).toBeGreaterThanOrEqual(0);
        }
        expect(guidesFor(pose, plan).points).toHaveLength(BODY_JOINTS.length);
      }
    });
  }
  it("uses view-specific eyes, heel/toe rotation, soles and arm overlap", () => {
    for (const facing of FACINGS) {
      const neutral = neutralRig(plan, facing);
      const eyes = bodyLayers(plan, facing, neutral).find(l => l.name === "face");
      expect(eyes ? [...eyes.mask.data].filter(Boolean).length : 0).toBe(facing === "front" ? 2 : facing === "side" ? 1 : 0);
    }
    for (const facing of ["front", "back"] as const) {
      const frame = rigAnimation(plan, facing, "walk").frames[0];
      expect(frame.pose.handL.z).toBe(facing === "front" ? -1 : 1);
      expect(frame.pose.handR.z).toBe(-frame.pose.handL.z);
      expect(frame.pose.feet.R).toBe(facing === "back" ? "sole" : "lift");
    }
    const frames = rigAnimation(plan, "side", "walk").frames;
    for (const [index, heel] of [[0, true], [3, false]] as const) {
      const frame = frames[index], x = frame.pose.footL.x;
      const foot = bodyLayers(plan, "side", frame.pose).find(l => l.name === "foot-L")!.mask;
      expect(Boolean(foot.get(x - 1, plan.soleY))).toBe(heel);
      expect(Boolean(foot.get(x + 2, plan.soleY))).toBe(!heel);
    }
  });

  // ---- readability invariants: the "shuffle" (eight near-identical frames) must fail here ----

  it("keeps the walk ground path moving backward evenly, independent of bob", () => {
    const frames = rigAnimation(plan, "side", "walk").frames;
    for (const side of SIDES) {
      const shift = side === "L" ? 0 : 4;
      const feet = Array.from({ length: 5 }, (_, i) => frames[(i + shift) % 8].pose[`foot${side}`]);
      for (let i = 1; i < feet.length; i++) expect(feet[i].x - feet[i - 1].x).toBe(-3);
      expect(feet.slice(0, 4).every(p => p.y === 43)).toBe(true);
    }
  });
  it("uses the same walk bob in all facings, with passing at neutral and down lowest", () => {
    for (const facing of FACINGS) {
      const frames = rigAnimation(plan, facing, "walk").frames;
      expect(frames.map(f => f.pose.pelvis.y)).toEqual([30, 31, 29, 30, 30, 31, 29, 30]);
    }
  });
  it("run root: flight frames are the highest, recover frames the lowest; idle rests at neutral", () => {
    for (const facing of FACINGS) {
      const frames = rigAnimation(plan, facing, "run").frames;
      const y = (prefix: string) => frames.filter(f => f.key.startsWith(prefix)).map(f => f.pose.pelvis.y);
      const others = (prefix: string) => frames.filter(f => !f.key.startsWith(prefix)).map(f => f.pose.pelvis.y);
      expect(Math.max(...y("flight")), `${facing}/run flight not highest`).toBeLessThan(Math.min(...others("flight")));
      expect(Math.min(...y("recover")), `${facing}/run recover not lowest`).toBeGreaterThan(Math.max(...others("recover")));
      const rest = rigAnimation(plan, facing, "idle").frames[0].pose;
      expect(rest.pelvis.y, `${facing}/idle rest`).toBe(29);
      for (const side of SIDES) {
        expect(rest[`hand${side}`].y, `${facing}/idle rest hand ${side}`).toBe(30);
        expect(rest[`foot${side}`].y, `${facing}/idle rest ankle ${side}`).toBe(43);
      }
    }
  });
  it("idle arms attach at the shoulder and settle into a relaxed bend", () => {
    for (const facing of ["front", "back"] as const) {
      for (const frame of rigAnimation(plan, facing, "idle").frames) {
        const layers = bodyLayers(plan, facing, frame.pose);
        const torso = layers.find(layer => layer.name === "torso")!.mask;
        for (const side of SIDES) {
          const shoulder = frame.pose[`shoulder${side}`];
          const elbow = frame.pose[`elbow${side}`];
          const hand = frame.pose[`hand${side}`];
          const outward = side === "L" ? -1 : 1;
          expect((elbow.x - shoulder.x) * outward, `${facing}/${frame.key}/${side}: elbow`).toBeGreaterThan(0);
          if (frame.key === "rest") {
            expect((hand.x - shoulder.x) * outward, `${facing}/${frame.key}/${side}: hand`).toBeLessThan(0);
          }
          const arm = layers.find(layer => layer.name === `arm-${side}`)!.mask;
          const overlapsTorso = arm.data.some((pixel, index) => Boolean(pixel && torso.data[index]));
          expect(overlapsTorso, `${facing}/${frame.key}/${side}: detached shoulder`).toBe(true);
        }
      }
    }
  });
  it("keeps a restrained elbow break in camera-facing walk arms", () => {
    for (const facing of ["front", "back"] as const) {
      for (const frame of rigAnimation(plan, facing, "walk").frames) for (const side of SIDES) {
        const outward = side === "L" ? -1 : 1;
        const bend = (frame.pose[`elbow${side}`].x - frame.pose[`shoulder${side}`].x) * outward;
        expect(bend, `${facing}/${frame.key}/${side}`).toBe(1);
      }
    }
  });
  it("keeps neck, torso, and both shoulders structurally joined in every pose and build", () => {
    const overlaps = (a: { data: ArrayLike<number> }, b: { data: ArrayLike<number> }): boolean =>
      Array.from(a.data).some((pixel, index) => Boolean(pixel && b.data[index]));
    for (const muscleSize of [0, 1]) for (const facing of FACINGS) for (const id of RIG_ANIMATION_IDS) {
      for (const frame of rigAnimation(plan, facing, id).frames) {
        const tag = `${muscleSize}/${facing}/${id}/${frame.key}`;
        const layers = bodyLayers(plan, facing, frame.pose, { muscleSize });
        const torso = layers.find(layer => layer.name === "torso")!.mask;
        const neck = layers.find(layer => layer.name === "neck")!.mask;
        expect(overlaps(neck, torso), `${tag}: neck detached`).toBe(true);
        for (const side of SIDES) {
          const arm = layers.find(layer => layer.name === `arm-${side}`)!.mask;
          expect(overlaps(arm, torso), `${tag}: shoulder ${side} detached`).toBe(true);
        }
      }
    }
  });
  it("muscle size adds mass to the torso, neck, arms, and legs independently of the rig", () => {
    const pose = neutralRig(plan, "front");
    const lean = bodyLayers(plan, "front", pose, { muscleSize: 0 });
    const muscular = bodyLayers(plan, "front", pose, { muscleSize: 1 });
    const pixels = (layers: ReturnType<typeof bodyLayers>, name: string): number =>
      [...layers.find(layer => layer.name === name)!.mask.data].filter(Boolean).length;
    for (const name of ["torso", "neck", "arm-L", "arm-R", "leg-L", "leg-R"]) {
      expect(pixels(muscular, name), name).toBeGreaterThan(pixels(lean, name));
    }
  });
  it("female body shape enlarges chest and seat independently of muscle size", () => {
    const rowSpan = (mask: { width: number; get(x: number, y: number): number }, y: number): [number, number] => {
      const xs = Array.from({ length: mask.width }, (_, x) => x).filter(x => mask.get(x, y));
      return [Math.min(...xs), Math.max(...xs)];
    };
    const compare = (facing: "front" | "side") => {
      const pose = neutralRig(plan, facing);
      const male = bodyLayers(plan, facing, pose, { femaleBody: false }).find(layer => layer.name === "torso")!.mask;
      const female = bodyLayers(plan, facing, pose, { femaleBody: true }).find(layer => layer.name === "torso")!.mask;
      return { pose, male, female };
    };
    const front = compare("front");
    const trunkRows = front.pose.hipL.y - front.pose.shoulderL.y + 1;
    const chestY = front.pose.shoulderL.y + Math.round((trunkRows - 1) * 0.30);
    const pelvisY = front.pose.hipL.y;
    const width = ([left, right]: [number, number]) => right - left + 1;
    expect(width(rowSpan(front.female, chestY))).toBeGreaterThan(width(rowSpan(front.male, chestY)));
    expect(width(rowSpan(front.female, pelvisY))).toBeGreaterThan(width(rowSpan(front.male, pelvisY)));

    const profile = compare("side");
    const seatY = profile.pose.shoulderL.y + Math.round((trunkRows - 1) * 0.84);
    expect(rowSpan(profile.female, chestY)[1]).toBeGreaterThan(rowSpan(profile.male, chestY)[1]);
    expect(rowSpan(profile.female, seatY)[0]).toBeLessThan(rowSpan(profile.male, seatY)[0]);
    expect(width(rowSpan(front.female, chestY)) - width(rowSpan(front.male, chestY))).toBe(1);

    const profileChestRights = Array.from({ length: 5 }, (_, offset) =>
      rowSpan(profile.female, profile.pose.shoulderL.y + 1 + offset)[1]);
    expect(profileChestRights.filter(right => right === Math.max(...profileChestRights))).toHaveLength(2);
  });
  it("gives the female profile a bust over several rows, never a one-row spike, and a seat behind", () => {
    for (const height of [MIN_FIGURE_HEIGHT, BODY_PLAN.figureH]) {
      const plan = bodyPlanForHeight(height);
      const pose = neutralRig(plan, "side");
      const edges = (female: boolean) => {
        const torso = bodyLayers(plan, "side", pose, { muscleSize: 1, femaleBody: female }).find(layer => layer.name === "torso")!.mask;
        const xs = (y: number) => Array.from({ length: torso.width }, (_, x) => x).filter(x => torso.get(x, y));
        return { right: (y: number) => Math.max(...xs(y)), left: (y: number) => Math.min(...xs(y)) };
      };
      const male = edges(false), female = edges(true);
      const rows = Array.from({ length: pose.hipL.y - pose.shoulderL.y + 1 }, (_, i) => pose.shoulderL.y + i);
      const bustRows = rows.filter(y => female.right(y) > male.right(y));
      expect(bustRows.length, `${height}: bust rows`).toBeGreaterThanOrEqual(2);
      const seatRows = rows.filter(y => female.left(y) < male.left(y));
      expect(seatRows.length, `${height}: seat rows`).toBeGreaterThanOrEqual(2);
      // No single-row spike: the widest row is shared with a neighbour.
      const widest = Math.max(...rows.map(y => female.right(y)));
      expect(rows.filter(y => female.right(y) === widest).length).toBeGreaterThanOrEqual(2);
    }
  });
  it("smooths the shortest full-muscle female seat without a single-pixel apex", () => {
    const short = bodyPlanForHeight(MIN_FIGURE_HEIGHT);
    const pose = neutralRig(short, "side");
    const torso = bodyLayers(short, "side", pose, { muscleSize: 1, femaleBody: true }).find(layer => layer.name === "torso")!.mask;
    const left = (y: number): number => {
      const xs = Array.from({ length: torso.width }, (_, x) => x).filter(x => torso.get(x, y));
      return Math.min(...xs);
    };
    const rows = pose.hipL.y - pose.shoulderL.y + 1;
    const apexY = pose.shoulderL.y + Math.round((rows - 1) * 0.84);
    const seatShoulder = left(apexY - 1);
    expect([left(apexY - 1), left(apexY), left(apexY + 1), left(apexY + 2)]).toEqual([
      seatShoulder, seatShoulder - 1, seatShoulder - 1, seatShoulder,
    ]);
  });
  it("arms oppose the legs on contact (and run flight) frames", () => {
    for (const facing of FACINGS) for (const id of CYCLES) {
      const frames = rigAnimation(plan, facing, id).frames;
      const indices = id === "run" ? [...CONTACT_FRAMES.run, 0, 4] : [...CONTACT_FRAMES.walk];
      for (const i of indices) {
        const pose = frames[i].pose, tag = `${facing}/${id}/${frames[i].key}`;
        // Forward swing projects forward in side view and UP (hand across the hip) in front/back.
        if (facing === "side") for (const side of SIDES) {
          expect(Math.sign(pose[`hand${side}`].x - pose[`shoulder${side}`].x), `${tag}/${side}`)
            .toBe(-Math.sign(pose[`foot${side}`].x - pose[`hip${side}`].x));
        } else {
          const stance = i < 4 ? "L" : "R", swing = i < 4 ? "R" : "L";
          expect(pose[`hand${swing}`].y, tag).toBeLessThan(pose[`hand${stance}`].y);
        }
      }
    }
  });
  it("front/back contact separates the feet without turning the walk into a high step", () => {
    for (const facing of ["front", "back"] as const) for (const id of CYCLES) {
      const frames = rigAnimation(plan, facing, id).frames;
      for (const i of CONTACT_FRAMES[id]) {
        const pose = frames[i].pose, tag = `${facing}/${id}/${frames[i].key}`;
        const stance = i < 4 ? "L" : "R", swing = i < 4 ? "R" : "L";
        expect(pose[`foot${stance}`].y - pose[`foot${swing}`].y, `${tag}: stance vs swing ankle`).toBeGreaterThanOrEqual(2);
        for (const side of SIDES) if (lifted(pose.feet[side])) {
          const lowestLift = id === "walk" ? 41 : 40;
          expect(pose[`foot${side}`].y, `${tag}: lifted ankle ${side} too low`).toBeLessThanOrEqual(lowestLift);
        }
      }
    }
  });
  it("front/back lifted legs bend visibly on screen", () => {
    for (const facing of ["front", "back"] as const) for (const id of CYCLES) {
      for (const frame of rigAnimation(plan, facing, id).frames) for (const side of SIDES) {
        const { pose } = frame;
        // A foreshortened swing leg reads only if the knee kicks out on screen —
        // the top-down artists' cheat. Straight-but-shorter legs are the shuffle.
        if (lifted(pose.feet[side]) && pose[`foot${side}`].y <= 40) {
          expect(Math.abs(pose[`knee${side}`].x - pose[`hip${side}`].x), `${facing}/${id}/${frame.key}/${side}`).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });
  it("side lifted legs put the knee ahead of the hip→ankle line", () => {
    for (const id of CYCLES) for (const frame of rigAnimation(plan, "side", id).frames) for (const side of SIDES) {
      const { pose } = frame;
      if (!lifted(pose.feet[side])) continue;
      const ahead = kneeAheadOfLine(pose[`hip${side}`], pose[`knee${side}`], pose[`foot${side}`]);
      expect(ahead, `side/${id}/${frame.key}/${side}: knee ${ahead.toFixed(2)} px ahead`).toBeGreaterThanOrEqual(1);
    }
  });
  it("hands travel across a cycle: ≥ 3 rows in front/back, ≥ 8 columns in side", () => {
    for (const facing of FACINGS) for (const id of CYCLES) {
      const frames = rigAnimation(plan, facing, id).frames;
      for (const side of SIDES) {
        const axis = facing === "side" ? "x" : "y";
        const values = frames.map(f => f.pose[`hand${side}`][axis]);
        const travel = Math.max(...values) - Math.min(...values);
        expect(travel, `${facing}/${id}/hand${side} ${axis}-travel ${travel}`).toBeGreaterThanOrEqual(facing === "side" ? 8 : 3);
      }
    }
  });
  it("mirrors front/back second-half joints and swaps limb depth and attitudes; side halves are a phase shift, not a mirror", () => {
    for (const facing of ["front", "back"] as const) for (const id of CYCLES) {
      const frames = rigAnimation(plan, facing, id).frames;
      for (let i = 0; i < 4; i++) for (const joint of BODY_JOINTS) {
        const other = joint.endsWith("L") ? joint.slice(0, -1) + "R" : joint.endsWith("R") ? joint.slice(0, -1) + "L" : joint;
        const a = frames[i].pose[joint], b = frames[i + 4].pose[other as typeof joint];
        expect(b, `${facing}/${id}/${i}/${joint}`).toEqual({ x: 2 * plan.centerX - a.x, y: a.y, z: a.z });
      }
    }
    for (const id of CYCLES) {
      const frames = rigAnimation(plan, "side", id).frames;
      for (let i = 0; i < 4; i++) {
        const mirrored = BODY_JOINTS.some(joint => {
          const other = joint.endsWith("L") ? joint.slice(0, -1) + "R" : joint.endsWith("R") ? joint.slice(0, -1) + "L" : joint;
          const a = frames[i].pose[joint], b = frames[i + 4].pose[other as typeof joint];
          return b.x !== 2 * plan.centerX - a.x || b.y !== a.y;
        });
        expect(mirrored, `side/${id}/${i}: second half must not be an x-mirror`).toBe(true);
        expect(xorCount(bodyMask(plan, "side", frames[i].pose), bodyMask(plan, "side", frames[i + 4].pose)),
          `side/${id}/${i}: opposite-phase frames identical`).toBeGreaterThan(0);
      }
    }
  });
  it("raster distinctness: no repeated frames, and adjacent walk/run frames differ by ≥ 10 pixels", () => {
    for (const facing of FACINGS) for (const id of RIG_ANIMATION_IDS) {
      const masks = rigAnimation(plan, facing, id).frames.map(f => bodyMask(plan, facing, f.pose));
      const keys = masks.map(maskKey);
      expect(new Set(keys).size, `${facing}/${id}: repeated frame`).toBe(masks.length);
      if (id === "walk" || id === "run") for (let i = 0; i < masks.length; i++) {
        const next = (i + 1) % masks.length;
        const delta = xorCount(masks[i], masks[next]);
        expect(delta, `${facing}/${id}: frames ${i}→${next} differ by only ${delta} px`).toBeGreaterThanOrEqual(10);
      }
    }
  });
  it("flight has both feet up; jump stays pose-only and never loops", () => {
    for (const facing of FACINGS) {
      for (const frame of rigAnimation(plan, facing, "run").frames.filter(f => f.key.startsWith("flight"))) {
        expect(frame.spec.root[1]).toBeLessThan(0);
        expect(frame.pose.toeL.y).toBeLessThan(plan.soleY);
        expect(frame.pose.toeR.y).toBeLessThan(plan.soleY);
      }
      const jump = rigAnimation(plan, facing, "jump");
      expect(jump.loop).toBe(false);
      expect(jump.frames).toHaveLength(6);
      expect(jump.frames.every(f => f.spec.root[1] >= 0)).toBe(true);
    }
  });
  it("walk passing lifts the swing foot, and jump separates takeoff from landing", () => {
    for (const facing of FACINGS) {
      const walk = rigAnimation(plan, facing, "walk").frames;
      expect(walk[2].pose.footL.y).toBe(43);
      expect(walk[2].pose.footR.y).toBeLessThanOrEqual(40);
      const jump = rigAnimation(plan, facing, "jump").frames;
      expect(jump[1].pose.handL.y).toBeLessThan(jump[1].pose.head.y);
      expect(jump[2].pose.footL.y).toBeLessThan(jump[3].pose.footL.y);
      expect(jump[4].pose.pelvis.y - neutralRig(plan, facing).pelvis.y).toBeGreaterThanOrEqual(4);
    }
  });
  it("retains essential walk/run keys and total duration during reduction", () => {
    for (const facing of FACINGS) for (const id of CYCLES) {
      const full = rigAnimation(plan, facing, id);
      for (const count of [6, 4] as const) {
        const reduced = rigAnimation(plan, facing, id, count);
        expect(reduced.frames).toHaveLength(count);
        expect(reduced.frames.reduce((n, f) => n + f.ms, 0)).toBe(full.frames.reduce((n, f) => n + f.ms, 0));
        for (const key of id === "walk" ? ["contact-L", "pass-L", "contact-R", "pass-R"] : ["flight-L", "contact-L", "flight-R", "contact-R"]) {
          expect(reduced.frames.some(f => f.key === key)).toBe(true);
        }
      }
    }
  });
});
