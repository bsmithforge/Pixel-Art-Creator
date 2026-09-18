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

## Visual correction after the first v4 review

Brody rejected the first implementation as dancing golems: broad block torsos,
large faces and noodle limbs. Passing the original geometry tests did not make
the art acceptable. These corrections supersede the initial five-head dimensions
and the starting coordinates in the September 16 plan.

### Body contract — Inference + Implemented

| Landmark or dimension | Pixels |
|---|---:|
| Cell / occupied neutral height | 32×48 / 40 |
| Neutral top / sole row | 6 / 45 |
| Head / neck / trunk | 7×7 / 1 / 12 |
| Shoulder / hip raster width | 12 / 9 |
| Arm / leg thickness | 3 / 4 |
| Upper arm + forearm | 6 + 6 |
| Thigh + shin + foot | 9 + 9 + 2 |
| Shoulder / hip / knee / ankle y | 14 / 25 / 34 / 43 |
| Wrist / palm bottom | 26 / 27 |

This is about 5.7 heads tall. Shape sloping shoulders, rib cage, waist and pelvis
rather than one trapezoid. Taper upper limbs into joints, give calves volume and
narrow the ankles. Head masks have temples and a narrowing jaw; front/back row
widths are `3,5,7,7,5,5,3`. Two front eye pixels or one side pixel are surface
marks applied after shading: they must not cast dark contact halos around the face.

Keep narrow limbs to a base and a shadow. Form shading starts at five pixels
wide. Selective outline darkens one shade below the existing material instead of
forcing every edge to the ramp floor; this preserves visible skin on 3px arms.

### Limb construction and the sideways-knee bug

The first solver preserved screen-space bone lengths by pushing knees and elbows
out sideways whenever a foot or hand moved upward. That was mathematically
consistent and visually wrong: a front-view knee bends largely toward/away from
the camera. Changing arbitrary reach multipliers was not a sufficient fix.

`solveSpatialLimb` now solves actual three-dimensional lengths for front/back
views. `LimbKey.forward` supplies the endpoint's hidden forward distance; a pole
vector chooses a predominantly sagittal bend plane. `bendProjection` controls its
small sideways component (knees .12, ordinary arms .2). Knees bend forward and
elbows backward in this space. Jump can explicitly open the arms for balance.
Side view still uses planar two-bone IK. `BodyPose.bendDepth` preserves the spatial
coordinates separately from `Point3.z`, which remains draw order.

- Feet are neutral-ankle-relative cell-space targets; body bob cannot move them.
- Hands are shoulder-relative body-space targets.
- Preserve actual thigh/shin lengths of 9 and upper/forearm lengths of 6, within
  1 px after screen-coordinate rounding. Tests include hidden depth differences.
- Reject target clamping above .5 px. Never demand that projected front-view
  lengths equal side-view lengths; projection necessarily foreshortens them.
- During front/back walk and run, knees and elbows stay within 1 px sideways of
  the hip/shoulder. Check these thresholds independently of the length invariant.
- On contact, signed hand-forward distance opposes signed foot-forward distance.
- Phase-shift the second leg and arm by four frames. Front/back joints, depth and
  attitudes mirror; screen lighting remains fixed. Side far limbs have a 1px
  offset and remain behind the near limbs.

### Authored motion — Inference + Implemented

| Animation | Frames | Root y offsets | Timing / loop |
|---|---|---|---|
| idle | 4 | `0,1,1,0` | `400,200,400,200 ms`; loop |
| walk | 8 / 6 / 4 | `1,2,0,1,1,2,0,1` | 800 ms total; loop |
| run | 8 / 6 / 4 | `−2,0,2,3,−2,0,2,3` | 640 ms total; loop |
| jump | 6 | `4,0,1,0,4,1` | `120,140,180,160,120,160 ms`; no loop |

Walk: contact → down → pass → up, then the other leg. Contact separates the
legs and opposes the arms; down transfers weight; passing lifts the swing foot
at least 4 px and puts the body at neutral standing height. Never insert idle.
The planted side ankle moves backward exactly 3 px per full-cycle frame.

| Side walk key | L ankle dx,dy | L wrist dx,dy |
|---|---|---|
| contact-L | `6,0` | `−4,11` |
| down-L | `3,0` | `−3,11` |
| pass-L | `0,0` | `0,12` |
| up-L | `−3,0` | `2,11` |
| contact-R | `−6,−1` | `4,10` |
| down-R | `−3,−3` | `3,11` |
| pass-R | `1,−4` | `0,11` |
| up-R | `4,−2` | `−2,11` |

Front/back walking ankles use `(1,0),(0,0),(0,0),(0,0),(0,−1),(0,−4),
(−1,−5),(0,−2)`. Their hidden forward positions follow the side-view x track.
Arms likewise use the side-view forward track, with view-specific vertical
positions. Forward arms cover the torso in front view; reverse the overlap
in back view. Lifted back feet show a darker sole.

Run: flight → fall → contact → recover. Lean the side chest 2 px forward,
keep both feet off the ground in flight, fold the trailing leg, and pump bent
elbows. Its side ankle path is `(5,−5),(7,−2),(7,0),(1,0),(−6,−8),(−4,−9),
(0,−7),(4,−5)`. Front/back targets are `(0,−5),(1,−2),(1,0),(0,0),(0,−7),
(0,−8),(−1,−7),(−1,−5)`. Full tables live in `poses/run.ts`.

Idle keeps four distinct frames and a one-frame head lag, without flaring knees.
Jump uses deeper crouch/landing, overhead arms at takeoff, asymmetrically tucked
knees at apex, and extending legs on descent. Takeoff hands must be above the
head, apex feet above descent feet, and landing hips at least 4 px below neutral.

### Where the jump went, and the preview correction

The supplied plan required pose-only jump frames. The first implementation
removed upward translation, but its weak poses made that look like a missing
jump. Exported frames still stay in their 32×48 cells. The Workbench now has
**Jump motion**, enabled by default, to demonstrate them against a fixed floor.
It rises to 16 source pixels, shows a small ground shadow, descends, lands and
stops. Disable it to inspect the raw poses. This preview-only travel never
changes the exported PNG, atlas coordinates or rig root. Playback uses each
pose's authored milliseconds; selecting apex while paused shows the peak.

### Feet and rendering

Side feet span four columns, with `heel`/`toe` rotating the contact row by one
pixel. Front/back feet are three columns wide. Grounded `flat`, `heel`, `toe`
and `plant` masks must contain a pixel on row 45. `lift` and `sole` follow the
airborne ankle. Head sits above torso, legs and feet in layer order. Keep every
frame connected; the neck must still join a stretched head.

### Reduction, export and compatibility

Walk 8→6 drops down, then 6→4 drops up; retain contact and passing. Run drops
fall, then recover; retain flight and contact. Distribute integer milliseconds
evenly so the total duration remains exactly 800 ms / 640 ms.

Names are `walk-01-contact-L`, etc. Atlas animation fields are
`{id,key,label,ms,loop}`. Guides and preview travel are not baked into exports.
Unknown recipe keys are ignored; `pose` is the legacy animation fallback;
unknown actions become walk and removed facings become front. Old wardrobe
recipes render the new mannequin, rather than reproduce deleted art.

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
