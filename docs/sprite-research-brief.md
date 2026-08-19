# Sprite research brief — hand-off for external research

Self-contained. Paste whole into a deep-research tool. Answers land in
`docs/sprite-craft.md` and are encoded in `src/core/gen/sprite/{body,rig,wardrobe}.ts`.

## What is being built

A deterministic, **non-AI** procedural pixel-art generator for game characters. An asset
is a recipe `(generator, seed, params, style)` — the same seed always produces the same
pixels. No neural nets, no diffusion, no trained models anywhere; every pixel is placed
by code following rules an artist could state out loud. The goal is a tool that lets a
developer build a game's character art with their brain instead of a pencil, and ship it
without it being AI-generated art.

The generator draws a character from a **posed armature**: named joints (pelvis, chest,
neck, head, shoulder/elbow/hand L+R, hip/knee/foot L+R) positioned in body space, with
the body, garments and equipment rasterized around those joints by drawing primitives
(disc, capsule, tapered limb). An animation frame is a function of phase `t ∈ [0,1)`
that returns joint positions. Nothing is hand-drawn except tiny detail motifs (eyes,
mouths, emblems).

Constraints that shape every answer:
- **Indexed colour.** Every material draws from a named ramp of ordered shades
  (dark → light). Shading = stepping along a ramp, never blending arbitrary RGB.
- **Whole pixels.** No sub-pixel positions, no rotation of raster data, no scaling.
  Joint positions are rounded to integers before anything is drawn.
- **Two cell sizes from one ratio-based body plan:** chibi **24×32** (≈2.5 heads tall)
  and heroic **32×48** (≈5 heads tall). Proportions are expressed as ratios and
  resolved to whole pixels per cell.
- **Four facings:** front, side (drawn facing right, engine mirrors for left), back,
  and a 3/4 top-down "overhead" (Zelda/Pokémon convention — you look down on the crown
  but the face stays readable; **not** a literal bird's-eye).
- **Target look:** modern-retro indie (Owlboy, Sea of Stars, Blasphemous) — 5–6
  hue-shifted shades per material, selective/partial outlines rather than a uniform
  black keyline, deliberately placed anti-aliasing.
- **Animation set:** LPC-compatible — spellcast, thrust, walk, slash, shoot, hurt, plus
  run, jump, climb, idle.

**What is NOT wanted:** general pixel-art tutorials, tool recommendations, "start with
a silhouette" advice, or anything about AI image generation. Every answer must be
numeric or rule-shaped — something that can be typed into a table and unit-tested.

---

## Q1 — Measured proportions from real sprites

Measure actual shipped sprites and report **pixel measurements**, not art theory.

Cover both bands:
- **Chibi / small RPG** (~16×24 to 24×32): Zelda: A Link to the Past, Chrono Trigger
  field sprites, Secret of Mana, Final Fantasy VI field, Pokémon Gen III overworld.
- **Heroic / large** (~32×48 to 48×64): Castlevania IV, Demon's Crest, Shining Force
  battle sprites, Metal Slug, plus the modern-retro references above.

For each sprite, in its **front-facing idle** frame:

| Field | Meaning |
|---|---|
| `totalH`, `totalW` | Occupied silhouette bounds in px (not the cell) |
| `headH`, `headW` | Crown to chin; widest point of skull |
| `headsTall` | `totalH / headH` |
| `neckH` | Visible neck rows, 0 if none |
| `torsoH` | Chin to crotch |
| `legH` | Crotch to sole |
| `shoulderW` | Widest torso row |
| `hipW` | Torso width at the crotch |
| `armThick`, `legThick` | Limb width in px at mid-limb |
| `eyeRow` | Eye row as a fraction of `headH` from the crown |
| `eyeW`, `eyeGap` | Eye width and the gap between eyes, in px |
| `shadesPerMaterial` | Distinct shades used for skin / hair / main garment / metal |
| `outline` | none / full dark / selective / dark-on-shadow-side-only |

Then answer:
1. What ratio ranges hold **across** the band (e.g. "shoulderW is 0.55–0.70 of totalH
   at chibi scale")? Give min/median/max per ratio per band.
2. Which ratios must be **hard-clamped** to keep a sprite readable, and at what values
   does it break? (e.g. below what `headW` do two eyes stop separating?)
3. How do the ratios change between the four facings — specifically, how much wider does
   the torso read than the head in the 3/4 top-down view, and how much of the crown is
   visible?
4. At what total height does a **neck** become worth drawing at all?

## Q2 — Numeric per-frame joint tables for the animation set

The single highest-value answer. For each animation, give a table of **joint offsets per
frame**, in pixels, for a reference figure at each band (2.5 heads and 5 heads).

Frame counts to target (LPC-compatible): spellcast 7, thrust 8, walk 9 (frame 0 = the
standing/idle frame), slash 6, shoot 13, hurt 6. Plus run 8, jump 5, climb 6, idle 2–4.

Per frame, per facing (front / side / back / 3-4 overhead), give integer offsets from
the neutral standing pose for: `pelvis`, `chest`, `neck/head`, `shoulderL/R`,
`elbowL/R`, `handL/R`, `hipL/R`, `kneeL/R`, `footL/R`.

Anchor the answer to named key poses rather than inventing them — for walk/run use
contact / down / passing / up, and state which frame index each key pose lands on for
each frame count. Then specifically:

1. **Vertical bob.** The published guidance is that the head bob over one stride is
   asymmetric (down 1, down 1, up 2) rather than a sine wave. Give the exact per-frame
   vertical offset of the pelvis and of the head for 6-, 8- and 9-frame walks, and for
   run. Do the head and pelvis bob by the same amount, or does the spine compress?
2. **Arm swing.** How many pixels does the hand travel forward/back at each band? How
   does the opposite-limb phase offset work exactly — is it a clean half-cycle, or is
   the arm lagged behind the leg?
3. **Front/back facings.** In front view the legs move mostly vertically, not
   horizontally. How many pixels of lift, and how is a forward step conveyed at all when
   there is no depth axis? What do the arms do that reads as swing rather than jitter?
4. **Attack timing.** For thrust and slash, which frames are wind-up, strike, and
   recovery? Which frame is held longer, and by what ratio? Where does the smear frame
   sit and what shape is the smear (arc width, how many shades, does it use the weapon's
   colour or a light streak)?
5. **Weapon transform.** For each attack frame, give the weapon as a **vector**: grip
   point (= hand joint) and tip point. This is exactly how the generator draws it, so a
   from/to pair per frame is directly usable.
6. **Hurt / knockback.** What actually moves — is it a whole-body offset, a spine
   recoil, or a flash? How many frames and what displacement?

## Q3 — Garment and equipment construction vocabulary

Not "what armour looks like" — how an artist **constructs** it at these sizes.

1. For each of: tunic, robe, cloak/cape, plate cuirass, leather jerkin, hood, helmet,
   pauldrons, belt, boots, gloves — describe the construction as a sequence of
   primitives over the body ("a torso box, widened 1px at the shoulders, with a 1px
   trim band 2 rows above the hem, hem flared 1px per side below the hip"). Give the
   pixel dimensions at 24×32 and 32×48 separately.
2. Which garment features **survive** at 24×32 and which turn to mush? Give the
   threshold in pixels for each feature (trim bands, buckles, lacing, shoulder plates,
   hoods, hem flare, cloth folds).
3. How is a **cloak or cape** handled across the four facings and during a walk cycle —
   how many pixels does the hem swing, and how does it read in front view where it is
   mostly hidden?
4. **Layering / z-order.** In what order do garment layers draw relative to body, arms
   and held items, per facing? Where does the conventional order break (e.g. the near
   arm in profile, a weapon crossing the body mid-swing) and what is the fix?
5. Which silhouette features actually carry a character's **archetype** at these sizes
   (the shape-language question) — what specific pixel changes make a figure read as
   heavy/fast/magical/armoured rather than just "a person"?

## Q4 — Character colour-harmony rules

Currently the generator picks ramps at random within loose constraints and the results
read as rolled rather than designed. Needed: rules that a program can apply.

1. Given a skin ramp, which **hair** ramps read as designed and which read as an
   accident? Express as relationships (hue delta, lightness delta, saturation
   relationship), not as a list of named colours.
2. Same for **garment vs skin** and **garment vs garment** (a two-colour outfit). What
   minimum lightness delta is needed between two adjacent regions for the boundary to
   read without an outline between them?
3. What are the standard palette **structures** for a character — how many distinct
   ramps does a well-designed 16-bit character actually use, and what roles do they
   fill? Is there a conventional dominant/secondary/accent proportion?
4. For a **hue-shifted ramp** (the modern-retro target): how many degrees of hue shift
   per shade step toward shadow, and toward highlight? Does the shift direction depend
   on the base hue? How does saturation move along the ramp?
5. How is a character kept **readable against arbitrary backgrounds** — what is
   reserved for the outline, and how do artists keep a dark character legible on a dark
   background without a uniform black keyline?

---

## Output format

Prefer tables of numbers over prose. For every rule, state the **threshold** and what
breaks when it is crossed. Cite the specific game, sprite or published tutorial each
measurement came from — measurements from actual sprite rips are worth far more than
restated general advice, and anything that cannot be traced to a source should be
labelled as inference.
