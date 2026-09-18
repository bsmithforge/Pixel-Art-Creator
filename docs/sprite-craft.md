# Sprite craft v4: a mannequin whose poses read

The live generator has one original, procedural 32×48 body, three facings
(front, side facing right, back), and idle/walk/run/jump. Clothing, hair,
weapons, overhead, chibi and combat animations are deferred. The seed remains
part of the recipe contract but does not vary this mannequin.

**Provenance:** Published means a tutorial's qualitative animation principle;
Plan reference means a source named in the supplied September 16 design research,
not a claim that we independently inspected its GIFs. Inference means our chosen
pixel coordinates or timing. Implemented means enforced in this repository.
Do not confuse project-specific thresholds with measurements from other games.
No tutorial pixels, coordinate tables, palettes or sprite assets are copied.

## Source ledger

| Source | Use and provenance |
|---|---|
| [Slynyrd Pixelblog 50](https://www.slynyrd.com/blog/2024/5/24/pixelblog-50-human-walk-cycle) | Plan reference: eight-frame side walk, named keys and authored bob |
| [Slynyrd Pixelblog 55](https://www.slynyrd.com/blog/2025/3/24/pixelblog-55-top-down-character-animation) | Plan reference: dummy-first top-down idle/run, consistent proportions between views |
| [Slynyrd Pixelblog 58](https://www.slynyrd.com/blog/2025/10/2/pixelblog-58-top-down-character-animation-part-3) | Published: develop the dummy before equipment; six-frame run at 100 ms; inspect motion for distracting pixels |
| [Slynyrd Pixelblog 22](https://www.slynyrd.com/blog/2019/10/21/pixelblog-22-top-down-character-sprites) | Plan reference: economical small top-down walk/run examples |
| [Slynyrd Pixelblog 8](https://www.slynyrd.com/blog/2018/8/19/pixelblog-8-intro-to-animation) | Plan reference: frame reduction and retiming |
| [Slynyrd Pixelblog 25](https://www.slynyrd.com/blog/2020/1/23/pixelblog-25-motion-cycles) | Plan reference: stylized motion-cycle vocabulary |
| [Pedro Medeiros / saint11 tutorials](https://saint11.art/blog/pixel-art-tutorials/) | Plan reference: walk, run, idle, jump, top-down walk and run; exaggerated silhouettes at low resolution |
| [finalbossblues Walk Cycles 1](https://finalbossblues.com/walk-cycles-p1/) | Plan reference: avoid step/idle/step; build the lift/plant/push cycle |
| [finalbossblues Walk Cycles 2](https://finalbossblues.com/walk-cycles-part-2/) | Plan reference: front-view lift, overlap and ground contact |
| [finalbossblues Walk Cycles 3](https://finalbossblues.com/walk-cycles-part-3/) | Published: author one leg's path then offset the second; forward elbows bend, backward swing is straighter; running keeps elbows bent |
| [Manning Krull: Walking](https://web.archive.org/web/20111229192117/http://www.manningkrull.com:80/pixel_art/tutorials/walking.asp) | Plan reference, archived original: flat ground path and lifted return path; separate side limbs by a pixel |
| [AnimSchool: contact pose / run studies](https://blog.animschool.edu/tag/contact-pose/) | Plan reference: run flight, fall, contact, recovery vocabulary |
| [Sprite AI animation guide](https://www.sprite-ai.art/guides/how-to-animate-pixel-art) | Secondary commercial reference from the plan; frame-count suggestions are not hard requirements |
| [Sandro Maglione animation guide](https://www.sandromaglione.com/articles/pixel-art-character-animations-guide) | Secondary reference from the plan: idle, walking and jump-state examples; not a coordinate authority |
| [Sandro Maglione: Pixel art eyes](https://www.sandromaglione.com/articles/pixel-art-eyes-techniques-and-styles) | Published: eye forms per resolution (1 px, 2-px stack, 2×2 with light top, 2-px line reads older); brow = one dark pixel on the eye; identity from hair and colour |
| [Pixnote: character guide](https://pixnote.net/en/learn/character/) | Published: eye ladder 1×1 → 1×2 → 2×2 by sprite size; mouth 1–2 px at 16×16; expressions change eyes and mouth only |
| [Derek Yu: Pixel art basics](https://www.derekyu.com/makegames/pixelart.html) | Published: Mario's eye is two stacked pixels; the nose only reads with a contrasting shape beside it |
| [Slynyrd Pixelblog 29](https://www.slynyrd.com/blog/2020/7/28/pixelblog-29-anime-faces-and-hair) | Published: hair as flow lines from a crown cowlick → flat silhouette mass → shadows → highlights; spiky = jagged outline around the mass; bangs as hairline cuts |
| [Tuts+ Kandi Runner](https://design.tutsplus.com/tutorials/kandi-runner-create-a-pixel-art-sprite-from-scratch--cms-21705) | Published: counted locks (4 bangs, 2 side), shadow under the bang overhang on the forehead |
| [Slynyrd Pixelblog 17](https://www.slynyrd.com/blog/2019/5/21/pixelblog-17-human-anatomy) | Published: 6-head model, face divisions (eyes at half head height), neck ½–⅔ head wide |

## Body contract — Inference + Implemented

The reference figure is five heads tall; every character is a set of ratios on
it (`character.ts`), resolved to whole pixels by `bodyPlanFor` (`body.ts`).

| Landmark or dimension (reference, ratios = 1) | Pixels |
|---|---:|
| Cell / occupied neutral height | 32×48 / 40 |
| Neutral top / sole row | 6 / 45 |
| Head / neck / trunk / legs | 9×8 / 2 / 14 / 16 |
| Shoulder span / hip span (joint x from centre) | ±8 / ±3 |
| Upper arm + forearm | 7 + 7 (wrist level with the crotch) |
| Thigh + shin + foot | 7 + 7 + 2 |
| Shoulder / hip / knee / ankle y | 16 / 29 / 36 / 43 |

Ratios a seed rolls and a recipe may pin: `height` 34–44 px; `headSize` 0.9–1.3
(rows; width follows and stays odd); `legLength` 0.85–1.15 (legs' share of the
height, trunk absorbs the rest); `armLength` 0.85–1.15; `shoulderWidth`
0.85–1.15; `chestSize` (chest width/depth, bust on a female frame), `gutSize`
(hollow waist → belly past the chest), `buttSize` (seat swell behind, pelvis
width), `muscleSize`, `muscleDefinition` — all 0–1; `femaleBody`.

**Re-targeting rule.** Pose tables are authored against the reference limb of
14 px. `solvePose` scales every extremity target and the pelvis bob by
`(segment₁ + segment₂) / 14` for the limb it belongs to, so a build keeps the
same stride and swing by construction. Tested across a 24-seed cast: every
frame reachable (clamp ≤ 1 px on contact frames, ≤ 0.5 px on the reference)
and one connected body.

### Raster construction — Implemented

Trapezius row under the neck; deltoid caps sitting ON the shoulder row; trunk
row widths chest → waist → pelvis (chest ends at 0.32 of trunk height, waist at
0.65); arms hang from the ends of the shoulder line, one pixel clear of the
waist; thighs touch at the crotch and separate below (hips ±3, thigh radius
1.85 + 0.9·muscle); calf bulge at 0.4 of the shin; boots 5 wide × 3 tall with
heel/toe rotation in profile; fists 3×3. The neck is not a shape of its own:
its top is the chin's span one row inside the jaw, its bottom the trunk's top
row inset by the deltoids, each row a straight interpolation between them
(minimum ≈ ½ head width), so it can never leave the head or the body. The
profile trunk is a back line (straight nape to the small of the back, seat
swell, tuck at the hip) and a front line (chest forward, bust, belly, pelvis
tucked into the thigh). Placed definition (pec line, navel,
knees, spine from behind) is an in-part `shade` mask — a separate part gets
haloed by the contact pass into a ribcage. Cylinder form bands are fixed-width
so they hug tapering rows instead of zigzagging.

### Faces — Published (Maglione, Pixnote, Derek Yu) + Implemented

At a 9×8 head the references agree: eyes are one pixel, a two-pixel vertical
stack (the 16-bit standard; Mario's eye), a 2×2 with a light top row, or a
two-pixel horizontal line (reads older / unimpressed); a brow is one dark pixel
directly on the eye; a mouth is at most a straight 1–2 px line and never a
curve; no nose (Miyamoto needed a moustache to make Mario's read); the eye line
sits at the same place on every head and identity comes from hair and colour.
`EYE_STYLES = dot | stacked | lit | line`, `BROW_STYLES = none | flat`,
`MOUTH_STYLES = none | line` (two rows under the eye line), `JAW = square |
narrow`.

### Hair — Published (Slynyrd 29, Tuts+ Kandi Runner) + Implemented

Hair is a parameter model drawn in the order the references build it: **one
flat mass around the skull → the hairline cut → length → crown → locks and
tail → shadow under the bangs → shine on the crown** (`hair.ts`, from the skull
geometry `body.ts` computes, so it follows any head size and facing).

| Parameter | Values | Draws |
|---|---|---|
| `length` | 0 crop · 1 above the ears · 2 jaw · 3 shoulder · 4 long | side masses (front), the back mass to the nape/shoulder (profile), full width (back) |
| `volume` | 0–2 px | how far the mass stands off the skull on top and behind |
| `fringe` + `fringeDrop` + `sweep` | none / straight / swept / parted / jagged; 0–3 rows; −1/0/1 | the hairline cut: a flat band, a diagonal exposing the far side, two lobes around a one-pixel part, two-pixel teeth |
| `top` | flat / round / spiky / crest | spiky = a rippled mass (crown up 2 rows everywhere, wide-based teeth to 3, nubs on the temples) — never antennae on a cap; crest = a 3-wide ridge 3 px proud |
| `sideLocks` | 0–2 | locks in front of the ears, two rows each |
| `tail` | none / ponytail / bun | profile and back only |
| `shine` | bool | a dashed arc one row under the crown edge (`light` mask) |

The bangs' shadow falls on the **forehead skin** (Tuts+: "note the shadow right
above the eyes") as the head part's own shade mask. Presets (Bald, Buzz, Crop,
Swept, Spiky, Bob, Curtains, Long, Ponytail, Bun, Mohawk, Wild, Undercut) are
bundles of these; the seed picks one (Bald 8 %) and jitters drop, volume, sweep
and shine; each field is pinnable under Advanced → Hair.

### Pose DSL — Implemented

A limb is authored as where its extremity is (`end`), which side the joint bends
on screen (`bend`), how much of it the camera sees (`reach`, or `"fit"` for a
joint bending toward the camera: straight but shorter), the foot attitude and
draw order. Legs are targeted in ground space (the pelvis bob never moves a
planted foot); arms in body space. Standing height is the ceiling for planted
frames. A cycle authors ONE leg path and the same-side arm; the other side is
the same path phase-shifted by four frames (front/back mirror is automatic).
Reduction 8 → 6 drops `down`, 6 → 4 drops `up` (walk); run drops `fall` then
`recover`; total cycle time is preserved.

### Authored motion — must-show per key

| Animation | Keys per stride | What each frame must show |
|---|---|---|
| walk (8, 100 ms) | contact · down · pass · up | heel strikes at the widest spread with arms at their extremes, body low · weight onto the front foot, lowest · swing leg passes under the body with the knee up and foot off the ground, tallest = standing · swing leg reaching forward, stance heel lifting |
| run (8, 80 ms) | flight · fall · contact · recover | both feet off the ground, highest, knee driving forward · widest reach · front leg straight, foot strikes, body drops · lowest and thinnest, legs crossing; chest leans forward, elbows stay bent |
| idle (4; 400/200/400/200) | rest · sink · low · rise | neutral · 1 px down, knees soften, arms open · hold, head settles late · up, head still low |
| jump (6, pose-only) | crouch · rise · apex · fall · land · recover | squash · stretch, arms back · tucked, relaxed · arms up, head down, legs extend · squash · toward standing — the figure never moves inside the cell |

Front/back cheats: forward foot a row lower and a pixel outward (the boot dips
below the baseline); lifted foot 3–4 rows up with the knee kicked 2 px out;
forward-swinging hand raised across the hip over the trunk, back hand behind it;
the lifted foot shows its sole from behind. Side: near limbs over the trunk,
far limbs behind and darker, far leg a pixel back.

## What the earlier rig got wrong

V3 stretched legs by moving individual joints, moved feet with body bob,
shuffled front/back poses sideways and baked travel into jump cells. The first
v4 pass fixed those structural errors, but introduced sideways IK bending,
poor body proportions, noisy shading and a jump that did not read. Geometry,
pose semantics and rendered appearance must all be reviewed; none substitutes
for the other two.

## Verification workflow

Run `npm test` and `npm run build`. Invariants cover spatial limb lengths,
projection, body proportions, reach, joints, ground contact, treadmill speed,
arm/leg opposition, passing, jump semantics, connected and distinct frames,
retiming, palettes, deterministic generation, recipes and atlas metadata.

Run `npx vite-node scripts/sprite-sheet.ts /tmp/pixel-art-creator/sprite-sheet.png`.
Rows are idle/walk/run/jump × front/side/back at 4×. The adjacent JSON identifies
the rows and frame keys. This renders the real generator without DOM or canvas.

Open `/#sprites`; inspect all facings, bones, key silhouettes and actual playback.
Check the front knee stays under its hip while the side knee bends forward. Jump
must visibly leave the ground with Jump motion on, land, stop on recover, and
restart from crouch. Toggle motion off and export to confirm poses stay aligned.
Do not declare the art successful solely because tests pass.

## Deferred

Wardrobe, hair, weapons, chibi, overhead, eight directions, skin variation,
combat/hurt/climb, and a Library animation player remain outside this pass.
