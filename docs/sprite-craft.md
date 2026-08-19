# Sprite craft: evidence, rules, and implementation contracts

This is the evidence log for the procedural character generator. It is not a
general pixel-art tutorial and it is not a claim that every current sprite is
finished art. Every numeric rule is tagged with its provenance:

- **Published** — stated by the cited author or organization.
- **Observed** — structure inspected in an openly licensed project; no pixels,
  palettes, coordinates, or frame art copied.
- **Inference** — a project-specific number chosen from the target cell size,
  then guarded by tests and visual QA.
- **Implemented** — the current code contract, whether or not it is final art.

## Independence and source policy

LPC and LPC Revised are compatibility/research references only. This project
does not trace their sprites, copy their coordinate tables, reuse their
palettes, or ship their assets. We use the same kind of facts one can learn by
studying any rigged sprite system: animation names, semantic joint categories,
layer-order problems, and the fact that some weapons need specialized action
geometry. All actual proportions, masks, garment recipes, joint coordinates,
and weapon shapes here are original code.

The cross-game measurement survey requested in `sprite-research-brief.md` Q1 is
not complete. No unverified measurements from proprietary game sprites are
presented as evidence here.

## Source ledger

| Source | What it supports | Evidence used |
|---|---|---|
| [Universal LPC generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) | Standard action vocabulary; separate layer/z-order data; oversized weapon frames exist because ordinary cells are sometimes insufficient | Observed structure only |
| [LPC Revised](https://github.com/ElizaWy/LPC/) and [OpenGameArt entry](https://opengameart.org/content/lpc-revised-character-basics) | Named landmark masks for shoulders, elbows, wrists, chest, waist, hips, knees, ankles and centerline; dynamic bodies force clothing redraws | Observed semantics only |
| [Slynyrd Pixelblog 50](https://www.slynyrd.com/blog/2024/5/24/pixelblog-50-human-walk-cycle) | Contact/down/passing/up walk vocabulary; contact is low, passing is tall; deliberately authored triangle-like bob instead of sine sampling | Published |
| [Slynyrd Pixelblog 56](https://www.slynyrd.com/blog/2025/5/23/pixelblog-56-top-down-character-attack-animation) | Six-frame melee phase model; sword timing `100,50,50,50,100,50 ms`; smears only during forward strike; unsmeared follow-through; spear has longer anticipation/follow-through and a different idle grip | Published |
| [Texas Parks & Wildlife archery sequence](https://tpwd.texas.gov/education/hunter-education/online-course/primitive-hunting/how-to-shoot-a-bow) | Left bow arm extends toward target, right hand draws to a repeatable face anchor, bow arm remains pointed at target through release/follow-through | Published |
| [Quality Diversity: A New Frontier for Evolutionary Computation](https://www.frontiersin.org/journals/robotics-and-ai/articles/10.3389/frobt.2016.00040/full) | A future deterministic search can retain the best candidate in each explicit behavior niche instead of optimizing all designs toward one look | Published; not yet implemented |

## Body-plan contract

The values below are project-specific inferences resolved to whole pixels. The
component heights add exactly to the occupied figure height.

| Field | Chibi | Heroic | Status |
|---|---:|---:|---|
| Export cell | 24×32 | 32×48 | Implemented |
| Occupied neutral height | 28 | 40 | Implemented |
| Heads tall | 2.55 | 5.00 | Inference + implemented |
| Head | 11×11 | 9×8 | Inference + implemented |
| Visible neck rows | 1 | 2 | Inference + implemented |
| Trunk / leg height | 8 / 8 | 14 / 16 | Inference + implemented |
| Shoulder / hip width | 14 / 9 | 16 / 11 | Inference + implemented |
| Arm / leg thickness | 3 / 4 | 3 / 4 | Inference + implemented |
| Upper arm / forearm | 4 / 4 | 7 / 7 | Inference + implemented |
| Thigh / shin | 4 / 4 | 8 / 8 | Inference + implemented |

Readability clamps in `body.ts` are **inferences**, not literature claims:

- Head width `< 7 px` is rejected because two one-pixel eyes plus a meaningful
  gap and side margins no longer fit.
- Shoulders must extend at least one pixel beyond the head on both sides.
- Arm and leg thickness `< 2 px` is rejected because shading and overlap cues
  collapse to a line.
- A figure at least 24 px tall receives at least one explicit neck row.
- Chibi plans remain within `2.4–2.7` heads; heroic plans within `4.7–5.2`.

## Rig and animation contract

All public joint coordinates are integers before rasterization. Body, clothes,
and equipment consume the same named joints. This prevents torso-only bob,
detached sleeves, and weapons lagging behind the hand.

| Animation | Frames | Loop | Key contract | Provenance |
|---|---:|---|---|---|
| idle | 3 | yes | neutral / inhale / settle | Inference |
| walk | 9 | yes, from frame 2 | frame 1 is stand; contact/down/passing/up twice | Published structure, inferred pixels |
| run | 8 | yes | contact/down/passing/up twice | Published structure, inferred pixels |
| jump | 5 | no | launch / launch / apex / fall / land | Inference |
| climb | 6 | yes | alternating reach and step | Observed vocabulary, inferred pixels |
| spellcast | 7 | no | wind-up / strike / recovery | Observed count, inferred pixels |
| thrust | 8 | no | wind-up / strike / recovery | Observed count, inferred pixels |
| slash | 6 | no | wind-up / three strike-smear frames / follow-through / recovery | Published |
| shoot | 13 | no | setup/draw / four aim stages / release / recovery | Observed count + published archery mechanics |
| hurt | 6 | no | whole-body recoil / recovery, flash event | Observed count, inferred pixels |

### Authored bob tracks

Positive Y is down. These are explicit integer tracks, not sine samples.

| Band / cycle | Pelvis offsets | Head offsets | Status |
|---|---|---|---|
| Chibi walk 6 | `1,1,-1,1,1,-1` | `1,0,-1,1,0,-1` | Inference + implemented |
| Chibi walk 8 | `1,1,-1,0,1,1,-1,0` | `1,0,-1,0,1,0,-1,0` | Inference + implemented |
| Chibi walk 9 | `0,1,1,-1,0,1,1,-1,0` | `0,1,0,-1,0,1,0,-1,0` | Inference + implemented |
| Chibi run 8 | `1,2,0,-2,1,2,0,-2` | `1,1,0,-1,1,1,0,-1` | Inference + implemented |
| Heroic walk 6 | `1,2,-2,1,2,-2` | `1,1,-1,1,1,-1` | Inference + implemented |
| Heroic walk 8 | `1,2,-2,-1,1,2,-2,-1` | `1,1,-1,-1,1,1,-1,-1` | Inference + implemented |
| Heroic walk 9 | `0,1,2,-2,-1,1,2,-2,-1` | `0,1,1,-1,-1,1,1,-1,-1` | Inference + implemented |
| Heroic run 8 | `1,2,0,-3,1,2,0,-3` | `1,1,0,-2,1,1,0,-2` | Inference + implemented |

The smaller head excursion is deliberate spine compression. It avoids moving a
tall body as a rigid board. Exact per-joint offsets for all facings are
canonical in `rig.ts`; tests require every resolved joint to remain integral and
inside the cell.

## Weapon assessment and current contract

The first procedural weapon pass was rejected during visual QA. It had four
structural failures: diagonal tips were independently clamped on X/Y (bending
the attack angle), the bow was constructed like a curved blade and ignored the
draw hand, every weapon layer painted over the gripping hand, and the claimed
two-tone smear was a single bright mask that selective outlining could collapse
to a dark line.

The corrected path uses the following rules:

| Rule | Implementation | Provenance |
|---|---|---|
| Grip is authoritative | Action vector begins at the rig's hand joint; tests require a filled grip pixel | Observed convention + implemented |
| Bounds preserve angle | A vector is shortened by one scalar to meet the cell margin; X/Y are never clamped independently | Geometry inference + implemented |
| Hand wraps grip | Weapon base/details draw below the near hand depths (`43–45` vs arm/glove `46/48`) | Layering inference + visual QA |
| Weapon-specific actions | Sword: slash/thrust; spear: thrust; staff: slash/thrust; bow: shoot. An incompatible locked item stays carried | Observed need for custom weapon animations + implemented |
| Attack-aware auto item | Auto selects sword for slash, spear for thrust, bow for shoot. Explicit item/none always wins | Product inference + implemented |
| Sword cadence | Relative holds `2,1,1,1,2,1`; smear on frames 2–4 only | Published timing normalized from 50 ms units |
| Smear construction | Angular two-segment outer mass plus one-pixel bright core; two authored tones; no smear on wind-up/follow-through/recovery | Published phase rule + inferred raster shape |
| Bow semantics | Bow in left hand, string nock at right draw hand, draw hand anchors near face, arrow disappears on release, bow arm remains extended | Published archery mechanics + implemented |
| Gameplay synchronization | Atlas exports phase, relative hold, action type, and release/flash events | Implementation requirement |

### Weapon construction budgets

These values are **project inferences**, tuned for the two cells. They are not
measurements copied from another sprite set.

| Weapon | Chibi rest / butt / thickness | Heroic rest / butt / thickness | Other dimensions |
|---|---|---|---|
| Sword | `8 / 2 / 2.0` | `12 / 3 / 2.4` | guard half-width `2 / 3 px` |
| Spear | `11 / 4 / 1.4` | `16 / 6 / 1.6` | metal head length `2 / 3 px` |
| Staff | `10 / 4 / 1.5` | `15 / 6 / 1.7` | focus radius about `1.35 px` |
| Bow | aim length `8`, half-span `4` | aim length `12`, half-span `6` | curvature budget `1 / 2 px` |

Fixed 24×32 and 32×48 cells impose a real range limit. LPC's use of oversized
weapon frames is evidence that this is not always avoidable. This project
currently chooses fixed-cell engine compatibility and shortens outlying vectors
without changing their angle. If later combat requirements need the full spear
reach, per-animation action cells should be added explicitly rather than
silently clipping the raster.

Not yet implemented: axes, hammers, weapon damage/hitbox metadata, handedness
selection, projectile sprites, and weapon-specific recoil. Those should not be
faked through sword geometry.

## Garment construction status

Wardrobe items are coverage recipes over the body rig, not alternate bodies.
Current recipes include tunic, robe, jerkin, plate, cloak, hood, helmet, gloves,
boots, short/long/spiky hair, belt/seams, and pauldrons. Sleeves follow
shoulder→elbow→hand and trousers/boots follow hip→knee→foot. A locked visible
hairstyle makes covering headwear yield; otherwise headwear suppresses hair.

Side-facing torso and garment widths use 55% of the front shoulder span and
70% of the front hip span (**inference, visually validated**); reusing the full
front width produced a front-facing rectangle with a profile head. Rigged color
remixing also excludes the leather `earth` ramp from trousers, because boots,
belts and wood require that semantic contrast. The legacy stamp renderer keeps
its original color choices for recipe compatibility.

This is architecture-complete but not art-direction complete. Visual QA still
shows an overly rectangular heroic torso, insufficient side-view leg
separation, and weak head/helmet silhouettes. Those are body/garment geometry
problems and should be fixed there, not hidden with more shading.

## Deterministic search: useful, procedural, and not learned art

A later pass can use a small quality-diversity or constraint-search loop without
introducing neural generation:

1. The seed generates a fixed candidate set of legal integer body/garment
   parameters.
2. Hard constraints reject clipping, disconnected pixels, missing grip contact,
   bad palette indices, unreadable eye gaps, and temporal discontinuities.
3. Soft scores reward silhouette separation, material contrast, low cluster
   noise, stable feet, and smooth weapon-tip arc length.
4. Behavior bins preserve genuinely different archetypes (wide/narrow,
   short/tall, cloth/plate, compact/long-reach) instead of optimizing everything
   toward one median body.
5. A deterministic tie-break derived from the recipe seed selects the result.

This is compatible with reproducible procedural generation because there is no
trained image model and no external source art at runtime. The critical design
work is the scoring function; until visual ratings exist, hard constraints plus
small enumerated candidate search are safer than pretending an arbitrary score
captures taste.

## Automated QA currently enforced

- Body-plan ratio and readability validation.
- Every neutral and animated joint is an in-cell integer.
- Body connectivity through locomotion.
- Published frame counts and key-pose order.
- Weapon grip anchoring, angle-preserving bounds, cell-edge margin, action
  compatibility, two-tone strike smear, bow nock/release behavior, and hand
  depth.
- Full dressed-sprite connectivity for both plans, four facings, all ten
  animations, and all carried weapons.
- Determinism, output dimensions, palette bounds, fidelity-tier behavior, and
  animation metadata in spritesheet atlases.

Automated checks cannot judge appeal. Browser screenshots at 10× remain a
required milestone gate for silhouette, pose readability, and material
separation.
