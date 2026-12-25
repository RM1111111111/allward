# Exercise demonstrations: 3D animation system

Status (24 Dec 2026): **all fifty-five built-in exercises verified.** None is hidden.

Verified, by group:
- **The first seventeen:** bench press, glute bridge, single-leg box squat, dumbbell curl, barbell back squat, push-up, conventional deadlift, standing overhead press, one-arm dumbbell row, dumbbell lateral raise, Romanian deadlift, Bulgarian split squat, pull-up, barbell bent-over row, barbell hip thrust, lat pulldown, 45° leg press.
- **Standing free weights:** barbell curl, hammer curl, front raise, rear delt fly, overhead triceps extension, goblet squat, calf raise.
- **Bench-based:** incline bench press, incline dumbbell press, dumbbell bench press, dumbbell fly, close-grip bench press, skull crusher, preacher curl, seated dumbbell shoulder press.
- **Bars and floor:** chin-up, hanging leg raise, dips, forearm plank, crunch, ab wheel rollout, Russian twist.
- **Cables and machines:** triceps pushdown, face pull, kneeling cable crunch, seated cable row, cable crossover, leg extension, lying leg curl.
- **Explosive and cardio:** kettlebell swing, rowing machine, jump rope, treadmill run.
- **Added 22 Dec:** barbell front squat, shown with the cross-arm hold (see "Front squat: the cross-arm hold" below).
- **Added 23 Dec:** stationary bike, on a seated version of the figure whose seat rests on the saddle (see "Stationary bike: the seated body" below).
- **Added 23 Dec:** burpee, with hands and feet changing contact with the mat and a real jump (see "Burpee: floor contacts and a real jump" below).
- **Added 24 Dec:** walking lunge, travelling forward with the camera walking alongside (see "Walking lunge: travelling with the camera" below).
- **Added 24 Dec:** power clean, from the floor to a fingertip front rack and back (see "Power clean: letting go into the rack" below).

Each has its own authored movement, fitted to the figure and checked to the bench press standard (character, contacts, balance, camera, lighting, highlighting, playback). An exercise added to the library later shows "3D demonstration in production" until its own clip is built and passes the same checks.

## Why the previous demos didn't work

The previous system (`demoRig.ts` → `demoArt.ts` → `human/humanPose.ts`, still in the repo but no longer linked from the app) had five root problems. Better art couldn't fix them:

1. **The motion was authored in 2D.** Each exercise was a stick figure keyframed in a flat side or front view, then "lifted" into 3D. Depth was guessed with a foreshortening factor, and the direction of each elbow and knee came from a 2D bend sign. So joints sometimes bent the wrong way, or flipped as a limb straightened.
2. **The equipment followed the hands.** Kit was drawn from 2D primitives and then moved to wherever the solved hands ended up. The bar could tilt or drift, and nothing guaranteed it stayed in the grip.
3. **No contacts or joint limits.** Nothing stopped the body sinking into a bench or floating above it. Elbows, knees and wrists had no range limits.
4. **The 2D rig and the 3D body had different proportions.** To make them meet, the solver stretched or shrank arms, legs and spine by up to 12%. That is literally the "stretching" the spec forbids.
5. **One generic mapping for 47 exercises.** No exercise had its own set-up, so none could be accurate.

## The new architecture (`src/features/gym/anim/`)

| File | Role |
|---|---|
| `rig.ts` | Full-body solver in real 3D (metres). Inputs: pelvis position and orientation, spine extension per joint, neck and head, shoulder blades, plus a goal for each hand and foot. Every bone keeps its real length (uniform scale only). Elbows and knees are solved with exact two-bone IK, and the hinge comes from a pole direction so it never flips. A hand on a bar is placed so the bar's centre line sits in the palm and the fingers close round it. A planted foot lies flat on the floor. It also reports joint angles and grip errors for the tests. |
| `clips/benchPress.ts` | The bench press, authored in 3D with real sizes: a 0.44 m pad; a 2.2 m Olympic bar with a 28 mm shaft and 20 kg-style 450 mm plates; rack uprights at the head end. The clip is fitted to the body the first time it is used (about 35 ms): the pelvis is lowered and tilted until the glutes and upper back rest on the pad, the neck is nodded until the head rests, lockout height comes from the figure's own arm length (soft lockout, about 8° of elbow bend), and the touch point is where the chest surface really is. |
| `equipment.ts` | Barbell, plates, collars, flat bench and rack, built at real sizes from plain three.js shapes. Finishes: polished steel (a studio reflection drawn in code, used as a matcap, so chrome reads as chrome on every device without an environment map), brushed steel hubs and hooks, rubber plates, powder-coated frame, matte upholstery. No imported art. Equipment on each side is tagged so a view can draw the near side see-through. |
| `camera.ts` | Chooses and frames the camera automatically. For each angle the clip gives a range of directions; every direction (5° steps) is framed so the whole figure and equipment stay in shot for the entire loop, then scored on what can be seen (sight lines from the camera to the head, chest, shoulders, elbows, wrists, upper arms, forearms, hips, knees and feet, tested against the plates and rack at 12 moments, with 3.5 cm clearance), how readable the movement is (the near arm's bending plane and the bar path facing the camera), a natural viewing height and how large the figure appears. Framing never changes during playback. When the viewer drags to turn the camera, it re-frames for the new direction so nothing leaves the shot. |
| `scene.ts` | The skinned figure, equipment, soft studio lighting that turns with the camera (a broad key 50° off the camera, a low fill, a rim from behind for separation, gentle ambient), soft VSM contact shadows, a charcoal floor that fades into the background, and the automatic camera. The scene never rotates to fake motion. |
| `bodyMaterial.ts` | The figure's matte light-grey skin and the muscle highlights. Main muscles are emerald green and assisting muscles a soft green. They are tinted into the skin (lighting, creases and contours still show), with a soft edge along each muscle's outline, no outline line and no glow. They follow the skin as it moves and can be faded off. |
| `ClipDemo.tsx` | The expo-gl / WebGL 2 view. |
| `registry.ts` | The central asset registry. For each built-in exercise it holds: id, name, category, main and assisting muscles, equipment, instructions, clip source file, base character, default camera, thumbnail and status (`verified` / `inProduction`). Only verified entries link a clip. |
| `types.ts` | Clip, camera and registry types. |

Base character: one original figure built from MakeHuman CC0 assets (`scripts/human/build_human.py`), 1.78 m, matte light-grey skin, black athletic shorts, minimal face, 34 skinned bones (head and neck, five spine joints, pelvis, collarbones, shoulders, upper arms, forearms plus a forearm twist bone, hands, thumbs, and three finger joints: knuckle, middle and end, thighs, shins, feet). The same character is used for every exercise.

Sculpted definition (carved into the surface so the lighting shows it): six-pack, outer abs, a lower chest line that sweeps up to the armpit, the groove between chest and front shoulder, sternum, serratus, spine, deltoid outline and the split between its front, side and rear heads, biceps and triceps outlines, the triceps' lateral/long-head split and tendon, lats, thigh separations, IT band, calf heads and shin edge. Crease shading is baked per vertex.

Muscle regions follow the anatomy. The chest (pectoralis major) fans from the breastbone and inner collarbone to the upper arm: its lower border is low at the breastbone and sweeps up to the armpit, and its outer border is the groove against the front deltoid, which stops there. A female variant in the same style is **not built yet**. MakeHuman's female body is also CC0, and the male/female switch appears only once that variant exists.

## Bench press: what the clip does

- **Set-up:** lying on the bench, head under the racked bar, shoulder blades back and down, a moderate arch (lower back off the pad), glutes, upper back and head on the pad, feet flat on the floor slightly wider than the hips.
- **One rep (3.8 s at 1×):**
  - a moment at lockout over the shoulders (about 0.3 s, split across the loop's join);
  - controlled descent (1.9 s);
  - a light touch on the lower chest, no bounce (0.2 s);
  - press up and back towards the face, a J-shaped bar path (1.4 s).
  - Every phase eases in and out, so there are no jolts, and it ends exactly where it started, so the loop is seamless.
- **Grip:** a full grip with the thumb wrapped round the bar. The knuckle, middle and end joints of the fingers bend about 92°, 110° and 68°, fitted against the mesh so the fingers wrap the bar without passing into it. The far half of each forearm takes half of the wrist's turn, so the skin twists along the forearm instead of pinching at the wrist.
- **Camera:** 3/4 view from the foot end at about 45° round and 30° up, chosen because nothing hides the head, chest, shoulders, elbows or wrists at any point of the rep (from lower or more side-on, the near plate covers the chest and head at the bottom). Front view from the foot end. Side view from straight side-on, with the near plate, sleeve, collar and rack upright drawn see-through: no solid side position keeps the chest clear of the plate.
- **Muscles:** chest is the main muscle; triceps and front shoulders assist.

## The second batch: glute bridge, single-leg box squat, dumbbell curl, back squat

None of these reuse the bench press movement. Each clip is authored on its own and fitted to the figure the first time it is used. Shared support added to `rig.ts`:
- open and flat hands;
- a raised (free) foot with its own ankle and toe angle;
- the shoulder following the elbow (for curls);
- heel and toe joints;
- a centre-of-mass estimate from standard segment masses (Winter's tables).

`camera.ts` gained a leg focus (hip–knee–ankle plane and the thigh, shin and toe as key points) and one-sided clips. `equipment.ts` gained an exercise mat, a plyo box, hex dumbbells and squat stands with J-hooks and safety arms.

| Clip | Set-up and movement | Fitted to the figure | Camera |
|---|---|---|---|
| `clips/gluteBridge.ts` (3.8 s) | Lying on a mat, knees bent, feet flat and hip-width, arms flat at the sides. Hips rise until shoulders, hips and knees line up, a short squeeze, a slow lowering. | The upper back and head rest on the mat; the glutes touch it at the bottom; the feet are placed so the shins are vertical at the top; the hands rest flat with a 12° elbow bend. | 3/4 from the side, low (so the glutes read), side and front. |
| `clips/singleLegBoxSquat.ts` (4.0 s) | Standing on the left leg in front of a 45 cm box, the right leg held out in front. Sit back until the glutes lightly touch the box, then stand. Arms reach forward for balance. | The centre of mass stays over the middle of the standing foot at every depth (the pelvis shifts to keep it there). The box is placed 6 cm behind the heel. The free foot stays clear of the floor. Only the working (left) leg is highlighted. | 3/4 from the front-left, side, front. |
| `clips/dumbbellCurl.ts` (3.5 s) | Standing, a 12.5 kg-style hex dumbbell in each hand, palms forward. The forearms swing up round still elbows to about 125°, a short squeeze with the little finger turned up a touch, a 2 s lowering. | The upper arms hang about 11° out, so the dumbbells clear the thighs. Each dumbbell is centred in the hand (measured from the hand's mesh). The body stands so that, with the dumbbells' weight, it balances over the feet across the rep. It does not sway, so the elbows stay put. | 3/4 from the front-right, side, front. |
| `clips/backSquat.ts` (4.0 s) | High-bar squat. Bar on the upper back, hands at the bar's rings with elbows down, feet a little wider than the hips with toes out 25°. Down to parallel (thighs level) and back up, in front of squat stands with safety arms set just below the lowest bar position. | Where the bar rests is found from the skin of the upper back. The trunk lean at the bottom (about 48°) is chosen so the ankles bend about 34°. At each depth the hips move back just enough to keep the body and bar balanced over mid-foot. The bar sits slightly diagonally across each palm, as it does with the forearms angled out to the hands. | 3/4 from the front-right with the near upright and plate drawn see-through (any solid 3/4 position has an upright across the body); side with the near side see-through; front between the uprights. |

Rig change for the squat: with the elbow tightly bent, the hand's turn and the forearm's line could swap back and forth between two answers. The solver now settles them in half steps. This runs only when the usual five passes leave the grip off target, so earlier clips are unchanged (their tests pass as before).

Each clip has its own test file. Shared helpers are in `tests/helpers/clipChecks.ts`:
- real bone lengths;
- a seamless loop;
- smoothness;
- no stops over 0.35 s;
- the camera.

| Tests | Count | Exercise-specific checks |
|---|---|---|
| `gym-clip-glute-bridge.test.ts` | 14 | Back and head on the mat, nothing more than 4 mm into it (hands 9 mm, see limits); feet and hands fixed; shoulders don't slide; a straight line at the top; vertical shins; hips rise over 20 cm. |
| `gym-clip-box-squat.test.ts` | 14 | Centre of mass within 1 cm of mid-foot and always between heel and toes; the standing foot never moves; the free foot stays over 2 cm up; the glutes touch the box without sinking in; the knee follows the toe line; the free leg clears the standing leg; one-sided highlight. |
| `gym-clip-db-curl.test.ts` | 14 | Elbows move under 5 mm and stay by the sides; trunk, head and feet still (no swinging); balance with the dumbbells; dumbbells centred in the hands and never through the body; palms forward; elbow 10°→125°. |
| `gym-clip-back-squat.test.ts` | 16 | Body and bar balanced over mid-foot within 1 cm; bar path within 10 cm front to back; heels and feet never move; the bar rests on the back (touching within 6 mm, never more than 3 mm in), above and behind the shoulders, well below the head; hands on the bar within 2 mm, elbows below it; thighs level at the bottom; the knees over the toes in the lower half and never moving inward; flat back; lean 35–52°; the safety arms 4–10 cm under the bar's lowest point; the lifter clear of the stands. |

Visual review: every clip from all three angles at the start, middle and end of the movement. Close-ups were also checked:
- bridge: hands and the mat contact;
- box squat: box contact and the free foot;
- curl: grip and dumbbell centring;
- squat: the bar on the back from behind, both sides of the grip, and the bottom position.

## The third batch: push-up, deadlift, overhead press, one-arm dumbbell row

Chosen by the lead engineer when the founder said "you pick": one floor bodyweight press, one heavy hinge, one standing press and one one-sided pull, so that the library covers each main movement pattern. None reuses another clip's movement.

Shared changes:
- `rig.ts`: a flat hand can hold its fingers' direction on the surface (`palmAlong`) whatever the forearm does. Shoulder-blade retraction can differ left and right (for one-arm work).
- `equipment.ts`: a plain flat bench (no rack) for dumbbell work.
- `scene.ts`: as many dumbbells as the clip holds (one for the row).
- `bodyMaterial.ts`: the lats, upper back and traps count as left and right muscles, so one-sided clips highlight only the working side's back.

| Clip | Set-up and movement | Fitted to the figure | Camera |
|---|---|---|---|
| `clips/pushUp.ts` (3.0 s) | High plank on a mat, hands a little wider than the shoulders, fingers forward, toes tucked. The rigid body pivots about the toes; elbows angle back about 45° from the body; the chest stops about 5 cm from the mat; 1.4 s down, 1.1 s up. | Palms and toes rest on the mat by their skin. The hands go under the shoulders of the top position. The top is where the elbows are almost straight (8°), the bottom where the chest is 5 cm off the mat. | 3/4 from the front-left, raised; side; from the head end, raised. |
| `clips/deadlift.ts` (4.5 s) | Conventional pull from the floor: feet under the hips, hands just outside the legs, bar over mid-foot. Hips start above the knees with the shoulders a little in front of the bar; the bar rises close to the legs to an upright lockout, then is lowered under control. | A three-way solve (hip height, hip position, trunk angle) keeps the arms straight, the shoulders ahead of the bar and the body and bar balanced over mid-foot. Where the bar starts is searched so it just clears the shins; it touches the thighs at lockout. | 3/4 from the front-left with near equipment see-through; side; front. |
| `clips/overheadPress.ts` (3.5 s) | Standing, the bar on the front of the shoulders with the elbows a little in front. The head moves back to let the bar pass the face, then through once it has passed; lockout over mid-foot with the biceps by the ears; a slow lowering. | The rack position comes from the skin of the front shoulders. At lockout the bar is over mid-foot and the shoulders under it; on the way up the lean is searched so the bar clears the face by at least 2.5 cm. | 3/4 from the front-left with see-through bar ends; side; front. |
| `clips/dumbbellRow.ts` (3.0 s) | Right knee and right hand on a flat bench, left foot planted wide and a little back, back flat. The left elbow drives up and back past the trunk with the forearm hanging under it, the shoulder blade drawing back; a short squeeze; a 1.5 s lowering to a full stretch. | The knee and palm rest on the pad by their skin. The trunk angle lets the supporting arm brace almost straight (10°). The dumbbell is centred in the hand. Balance: the body and dumbbell stay at least 4 cm inside the area where the knee, shin, hand and foot actually touch. | 3/4 from the working side, in front and a little above; side; front. Only the working side is highlighted. |

| Tests | Count | Exercise-specific checks |
|---|---|---|
| `gym-clip-push-up.test.ts` | 17 | Palms and toes on the mat within 4 mm and never sliding; nothing else touching; a straight line shoulders–hips–ankles within 2 cm; hands under and just outside the shoulders; elbows 30–55° from the body; chest 5 cm from the mat at the bottom; lowering slower than pushing. |
| `gym-clip-deadlift.test.ts` | 18 | Hands on the bar within 3 mm, just outside the legs; the plates start on the floor over mid-foot (within 4 cm); the bar path within 5° of vertical; the bar close to the shins and thighs (within 4.5 cm) without passing into them; body and bar balanced over mid-foot within 1.5 cm; straight arms; a flat back with the head in line; hips above the knees and shoulders in front of the bar at the start; an upright lockout with straight knees; knees over the toes; a brief stop on the floor; lowering no faster than lifting. |
| `gym-clip-overhead-press.test.ts` | 16 | Hands just outside the shoulders, overhand; the bar path within 9° of vertical and never forward, ending over mid-foot; the bar at least 1 cm from the body and 1.5 cm from the face in every frame (the fit aims for 2.5 cm; the closest pass measured 3.3 cm); straight arms at lockout with the shoulders under the bar (within 2 cm); balanced over the feet; knees soft, feet planted, a small lean only; the head moves back for the bar, then through; lowering slower than pressing. |
| `gym-clip-db-row.test.ts` | 21 | Knee and palm on the pad within 4 mm, the foot flat on the floor, none of them moving; nothing sinking into the pad or floor; balance inside the real skin contacts by at least 4 cm; a flat, level back that does not twist; the head in line; the elbow from almost straight to 95–125°, rising past the back, close to the body, and bending steadily (no overshoot); the dumbbell clear of the body (1 cm), the bench and the floor; one-sided highlighting. |

Visual review: every clip from all three angles (3/4, side, front), at the start and top of the movement and at points in between:
- push-up: the top, the lowering and the bottom;
- deadlift: the start against the shins, mid-pull from the side, and the lockout;
- overhead press: the rack, the bar passing the face, and the lockout;
- row: the hanging stretch, mid-pull, the dumbbell at the waist, and the lowering.

## The fourth batch: lateral raise, Romanian deadlift, Bulgarian split squat, pull-up

Chosen by the lead engineer when the founder again said "you pick": a shoulder isolation move, a hip hinge that is not a deadlift, a one-legged squat on a bench, and the first hanging exercise (no floor contact). None reuses another clip's movement.

Shared changes:
- `clips/common.ts`: a small damped Newton solver (`newton`) for fits that must meet several conditions at once. It was first written for the Romanian deadlift and is now shared with the split squat and pull-up.
- `equipment.ts`, `types.ts`, `scene.ts`: a free-standing pull-up station (bar, two uprights, floor feet and braces). Each side is tagged so the near side can be drawn see-through.

| Clip | Set-up and movement | Fitted to the figure | Camera |
|---|---|---|---|
| `clips/lateralRaise.ts` (3.2 s) | Standing, light dumbbells, palms in, knees soft. Both arms rise out to the sides about 25° in front of the body's side line (the shoulder blades' plane), leading with the elbows and keeping a 16° bend, to level with the shoulders. A short pause, then a 1.7 s lowering. The shoulders are held down. | Knees almost straight; each dumbbell centred in the hand; the body placed so that, with the dumbbells, it balances over the middle of the feet across the rep. | 3/4 from the front-left, a little above; side; front. |
| `clips/romanianDeadlift.ts` (4.0 s) | Standing tall with the bar at the hips, overhand, feet hip-width. A hip hinge: the hips push back about 15 cm and the trunk tips to about 75°, back flat, the bar sliding down the thighs to 5 cm below the knees. The knees keep the same 20° bend all the way. Then the hips drive forward. | At each depth, four conditions solved together (hip height and place, trunk lean, bar position): straight arms, knees at their set bend, the bar 6 mm in front of the legs, and lifter and bar balanced over mid-foot. | 3/4 from the front-left with see-through near plates; side; front. |
| `clips/bulgarianSplitSquat.ts` (4.0 s) | Left leg working: the top of the right foot rests laces-down on a flat bench, a dumbbell hangs in each hand. The front knee and hip bend and the back knee sinks until the front thigh is about level and the back knee is 6 cm off the floor, the trunk leaning to about 26°. Then the front leg drives up. | The stride and the bottom position are solved together (front thigh 4° below level, back knee 6 cm off the floor, weight shared). At every depth about three quarters of the weight (with the dumbbells) is over the front foot. The back foot rests on the pad by its skin. The bench end is placed so the back shin never passes through it. | 3/4 from the front leg's side; side; front. Only the front leg is highlighted. |
| `clips/pullUp.ts` (3.6 s) | Overhand grip a little wider than the shoulders. From a dead hang (arms straight, shoulders up), the shoulders set down and back first, then the elbows drive down until the chin reaches the top of the bar. A short hold, then a 1.9 s lowering. Legs still, knees soft, toes pointed. | The hang is where the elbows are at 8°; the top is where the chin reaches the bar's top. At every height the weight hangs straight under the bar, and the body leans back only as far as the face, neck and chest need to clear the bar by 1.5 cm. The bar's height is set so the toes are 12 cm off the floor in the hang (2.34 m for this figure). | 3/4 from behind-left (the lats and shoulder blades), near upright see-through; side; front. |

| Tests | Count | Exercise-specific checks |
|---|---|---|
| `gym-clip-lateral-raise.test.ts` | 18 | No swinging (hips, head and feet still, only a small forward tip); no shrug (shoulders rise under 2.5 cm); balance with the dumbbells over the feet; the same slight elbow bend all the way; arms from by the sides to level with the shoulders, no higher; out to the sides in the shoulder blades' plane, both arms alike; leading with the elbows at the top; wrists straight; grips within 2 mm, centred; dumbbells 1.5 cm clear of the body and well off the floor; lowering slower than raising. |
| `gym-clip-rdl.test.ts` | 19 | Hands on the bar within 3 mm, just outside the legs, overhand; the bar 2–15 mm in front of the legs in every frame; at the bottom 4–7 cm below the knees and never near the floor; balanced over mid-foot within 1.5 cm; the knees within 2° of their set bend throughout; a hinge, not a squat (hips back more than 10 cm, their height changing under 3 cm, shins close to vertical); upright at the top, trunk 65–85° at the bottom; straight arms; flat back, head in line; feet planted; lowering slower than rising. |
| `gym-clip-bss.test.ts` | 20 | The top of the back foot on the pad by its skin (within 3 mm), the foot not moving; the front foot flat and still, a long step from the bench (heel more than 40 cm from it); nothing sinking into the pad or floor; the weight at its set share and at least 1.5 cm inside where the feet touch; front thigh 0–10° below level at the bottom with the back knee 5–10 cm off the floor; standing tall at the top; the front knee over the toes and not past them; a lean under 32°; arms hanging straight; dumbbells neutral, centred and 1 cm clear of the body; joint ranges (back ankle under 65°); lowering slower than rising. |
| `gym-clip-pullup.test.ts` | 19 | Both hands on the bar within 2 mm, overhand, wider than the shoulders but under 1.5 times their width; the station at the fitted bar height (2.1–2.6 m); feet always clear of the floor; face, neck, chest and legs never touching the bar; the chin over the bar at the top with the face behind it; a dead hang at the start (arms straight, shoulders up); shoulders set before the elbows pull; elbows bending steadily to 140–162°; no swinging (weight within 5 mm of straight under the bar); legs still; a lean back under 15°; lowering slower than rising. |

Visual review: every clip from all three angles at the start, the end of the movement and points between:
- lateral raise: arms down, half-way and level with the shoulders;
- Romanian deadlift: standing, half-way down and the bottom;
- split squat: standing, half-way and the bottom, plus a close-up of the back foot on the bench;
- pull-up: the dead hang, mid-pull and chin at the bar, plus close-ups of the head, arms and bar.

Problems found in review and fixed before verifying:
- split squat: the back shin passed through the bench's front corner at the bottom;
- split squat: the dumbbells came within 6 mm of the thighs;
- split squat: the back ankle was pointed about 83° (beyond a real ankle) until the foot was tipped onto the toes and the top knee softened (now at most about 62°);
- pull-up: the bar was drawn at floor level;
- pull-up: the head tipped too far back, and the elbows flared too wide, which bent the wrists.

## Refinement pass (Dec 2026): audit, look and the last four priority clips

The founder's "Complete Exercise Animation Refinement" brief came with four reference images of the quality to aim for. They were reference pictures from elsewhere, used as a style guide only, not ALLWARD screenshots; nothing was copied from them.

**Audit.** The thirteen clips verified by then were re-checked from contact sheets (start, middle and finish from all three angles) and through their in-between frames. Movements, contacts and equipment held up. The look did not, in three places, and all three were fixed:
- the green highlight spilled onto the shorts, which the brief rules out ("no highlighting over clothing");
- the muscle regions were soft blobs that did not follow anatomical borders;
- dark equipment merged into the dark background.

**Muscle highlighting.**
- Regions redrawn along real borders: lats as wings, trapezius as a kite, erector columns, the quad teardrop, hamstring cords, the two heads of the calf, oval biceps, the triceps horseshoe and rib-arched abs. Leg angles are measured round the flesh, not the bone.
- Emerald for the main muscles, a softer green for assisting ones, and the plain grey figure for the rest, with slightly crisper borders.
- Muscles under the shorts show through the fabric, a shade deeper than on skin, so the shorts still read as clothing. The founder chose this on 21 Dec 2026 so the glutes show where they are the main muscle (glute bridge, hip thrust, leg press, squats). An earlier version kept clothing untinted, which hid the glutes.
- The highlight toggle is unchanged.

**Lighting and equipment.** Key, fill and rim lights and contact shadows, as before, plus:
- a brighter ground fill and kick light;
- plates with a sheen, a lighter rim and a moulded ring;
- equipment a shade lighter than the background, so dark kit stays distinguishable.

**Registry** (`anim/registry.ts`). Every exercise in the library has an entry with an audit class and these fields:
- primary and assisting muscles;
- equipment;
- grip constraints;
- starting pose;
- duration;
- camera configuration;
- verification date;
- what it needs before it can be built.

The six audit classes are Verified, Needs animation correction, Needs anatomy correction, Needs equipment correction, Needs muscle mapping correction and Missing animation. At the refinement pass: 17 verified, 38 missing animation, none in a correction class (today: 55 verified, none missing). At that point, the power clean, kettlebell swing, burpee, treadmill run, rowing machine and jump rope were marked as needing captured motion. The swing, rowing machine, jump rope and treadmill run have since been authored and verified; the burpee was built later (23 Dec) and the power clean last (24 Dec). Seven exercises were also added to the library with guides: incline bench, dumbbell bench, front raise, preacher curl, overhead triceps extension, goblet squat and cable crunch.

**The last four priority clips.** Each has its own movement; none reuses another clip.

| Clip | Set-up and movement | Fitted to the figure | Camera |
|---|---|---|---|
| `clips/barbellRow.ts` (barbell bent-over row) | Feet hip-width, knees 24°, a fixed hinge about 60° forward of upright with the back flat; overhand grip a little wider than the shoulders. The hips, knees and trunk **do not move**: that is what separates it from the deadlift (which stands up from the floor) and the Romanian deadlift (which moves the hips back with fixed knees). The shoulder blades draw back first, then the elbows drive up and back, about 30–50° out from the body, until the bar touches the lower ribs. Lowering is slower than pulling. | Straight arms from the figure's own arm length; hip height and place solved for the knee bend and for balance over mid-foot across the pull; a straight bar path tipped back until it meets the lower ribs (found from the skin). | 3/4 from behind-left (the back and the elbows driving past it), near plates see-through; side; front. |
| `clips/hipThrust.ts` (barbell hip thrust) | Upper back across a bench's long edge, feet flat, a padded bar across the hips held just outside the pad. From the bottom (hips bent about 100°, glutes still off the floor) to a level top: shoulders, hips and knees in one line, shins vertical, chin tucked with the eyes on the knees. The back rolls over the bench edge as the body rises; the trunk never over-arches. | The back is placed tangent to the bench edge at every height, sinking in no more than the pad gives (3 mm); the feet are placed so the shins are vertical at the top; the bar sits in the hip crease, clear of the thighs and belly; the bottom stops where the glutes or plates would touch the floor. | 3/4 from the front, either side; side; front. The near plate is drawn see-through in the 3/4 and side views. |
| `clips/latPulldown.ts` (lat pulldown) | Seated, thighs under the knee roller, feet flat; overhand grip a little wider than the shoulders. The shoulder blades set down first, then the elbows drive down and out; the bar comes down **in front of the face** to the top of the chest (never behind the neck), with a lean back of about 10–17°. The bar rises more slowly than it is pulled. A new machine: seat, column, knee roller, two pulleys, cable and a guided weight stack that rises half as far as the bar travels (2:1). | Seat height for knees at 90° and level thighs; the bottom is where the bar first touches the top of the chest, approached from in front; the top is where the elbows are at 9° (straight, not locked); the roller just touching the thighs. | 3/4 from behind-left; side; front-diagonal (a true front view is blocked by the column). |
| `clips/legPress.ts` (45° leg press) | Reclined with the back, head and glutes on the pads, hands on angled handles beside the seat, feet flat on the footplate hip-width. The sled runs down the 45° rails until the knees bend to about 95°, then is pressed back to just short of locked (about 12°). The pelvis **does not move or roll up**, and the thighs stay at least 4 cm clear of the belly. A new machine: back pad with a head rest, seat, angled handles, rails, floor beams and a sled with weight horns. | The legs' line set from the hips along the rails; the top and bottom by knee angle and thigh clearance; the pads laid against the back, head and glutes; the head rest built out to meet the head in a neutral position, so the neck doesn't crane back. | 3/4 from behind-left; side; the lifter's own view from behind the head and above, which shows the knees tracking over the toes. A view from in front is blocked by the footplate, so it isn't offered. |

| Tests | Count | Exercise-specific checks |
|---|---|---|
| `gym-clip-barbell-row.test.ts` | 20 | Overhand grip within 3 mm; the bar hangs at arm's length clear of the legs; it touches the lower ribs and never presses in; a straight path, mostly up and a little back; balance over the feet; **not a deadlift** (hips, knees and trunk still while the bar moves); trunk 50–65° forward; elbows 120–150° at the top and 30–50° out from the body; shoulder blades lead; flat back, head in line; feet planted; lowering slower than pulling. |
| `gym-clip-hip-thrust.test.ts` | 18 | Upper back on the bench edge throughout (within the pad's give), nothing else in the bench; hands just outside the pad; plates clear of the floor, body and bench; feet flat and still; a straight, level top with vertical shins; hips about 100° at the bottom with the glutes off the floor; no over-arching, chin tucked; lowering slower than lifting. |
| `gym-clip-lat-pulldown.test.ts` | 18 | Overhand grip within 3 mm; the bar travels straight down **in front of** the face and shoulders, the cable to the pulley; it passes the face (5 cm clear half-way) and stops on the top of the chest; nothing but the hands touches it; glutes on the seat, thighs under the roller, feet flat; the stack rises half the bar's travel; arms straight at the top, elbows down and out at the bottom; a lean of 5–25° that never swings; shoulder blades set before the elbows bend; slower up than down. |
| `gym-clip-leg-press.test.ts` | 18 | The sled runs straight along the 45° rails and the machine's sled follows the frame exactly; hands on the angled handles within 3 mm, wrists under 30°; back, head and glutes on their pads without sinking in more than 12 mm; **pelvis still**; both soles, heel and toe halves, flat on the plate with nothing passing through it; feet hip-width with knees tracking over the toes; knees 12° at the top and 95° at the bottom; thighs never closer than 4 cm to the belly; ankle and elbow ranges; lowering slower than pressing. |

All four also pass the shared checks (real bone lengths, seamless loop, smoothness, no long stops, an unobstructed camera for each angle, real muscle regions).

Visual review: every clip from all three angles at the start, the middle, the finish and the frames between. Problems found and fixed before verifying:
- hip thrust: the back sank 5 cm into the bench (the body was placed against only the thin pad, not the solid bench under it);
- hip thrust: the trunk was too upright at the bottom;
- hip thrust: the bar sat in the groin and thighs, and the thumbs and upper arms touched the bench;
- lat pulldown: the bar's path went behind the head;
- lat pulldown: the weight stack rose out of its rods;
- lat pulldown: the head tipped back, and the bar touched the lower chest instead of the top;
- leg press: the depth search found no room at first, because the thigh and belly regions overlapped at the hip crease;
- leg press: the wrists bent 56° on flat handles (now angled handles, about 24°);
- leg press: the neck craned back to reach the pad (now a head rest);
- leg press: the front view was blocked by the plates.

## Full build-out (21 Dec 2026): 33 more clips, then a standards pass

The founder asked for all the remaining exercises in one run, then a fix-up of any that weren't up to standard. Each clip was built to the same bar as the first seventeen. Only the ones that passed went into `VERIFIED`. The rest stay hidden with the "3D demonstration in production" note and are listed below with the reason.

**New shared pieces.**
- Rig:
  - a spine turn (`twist`), shared mostly through the upper back (Russian twist);
  - a separate toe-pitch for a foot rolling over its ball (rowing machine).
- Equipment:
  - adjustable incline bench and seated back pad;
  - EZ bar and preacher bench;
  - dip station;
  - a cable column with rope, D-handles and a V-handle;
  - row and crossover stations;
  - leg extension and lying leg curl machines;
  - ab wheel, medicine ball and kettlebell;
  - rowing machine with a sliding seat and strapped footplates;
  - skipping rope;
  - treadmill with a moving belt.
- Tests: `tests/helpers/clipSuite.ts` gives every clip the same shared checks:
  - real bone lengths;
  - a seamless loop;
  - smoothness;
  - no long stops;
  - nothing through the floor;
  - an unobstructed camera for every angle;
  - real muscle regions.

| Clip | Exercise-specific checks (`tests/gym-clip-<name>.test.ts`) |
|---|---|
| Barbell curl, hammer curl | Elbows still at the sides, no swing or lean back, the weight over mid-foot, the bar or dumbbells on an arc in front of the body and never through it. |
| Front raise, rear delt fly | No lean or swing; arms straight forward to shoulder height (front) or out to the sides from a held 60° hinge (rear delt); no shrug; lowering slower than raising. |
| Overhead triceps extension, skull crusher, preacher curl | Only the forearms move; elbows in; preacher arms resting on the pad without sinking in; the skull crusher stops short of the forehead. |
| Goblet squat, calf raise | Goblet squat: hips below the knees, chest up (under about 35° lean), elbows inside the knees. Calf raise: balls of the feet on the step with the heels hanging, only the ankles moving, a pause in the stretch. |
| Incline bench, incline dumbbell press, dumbbell bench, dumbbell fly, close-grip bench, seated dumbbell press | Grip width per variation; touch point (upper chest on the incline, lower chest close-grip); elbow flare per variation (45–70° dumbbell press, tucked close-grip); fly elbows softly bent and never straight; wrists stacked; the bar clear of the rack. |
| Chin-up, hanging leg raise, dips | Hands fixed on the bar or bars; feet clear of the floor; no swing. Chin-up: underhand, chin over the bar. Leg raise: straight arms, a pelvic curl at the top. Dips: elbows back, not out. |
| Plank, crunch, ab wheel, Russian twist | Plank: a straight line and still apart from breathing. Crunch: lower back down, a 20–35° curl, not a sit-up. Ab wheel: straight arms, braced back, the wheel rolling without sliding. Russian twist: a long back, an even turn from the ribs, the ball beside each hip. |
| Triceps pushdown, face pull, cable crunch, seated cable row, cable crossover | Hands fixed on the handle or rope; each strand keeps its length and the cable stays taut to its pulley; nothing passes through the body; trunk still except in the cable crunch, which must curl the spine, not just bow from the hips. |
| Leg extension, lying leg curl | Knees on the pivot's line; the roller riding on the shin or calf without sinking in; only the lower legs move. |
| Kettlebell swing | A hinge, not a squat (knees only a little bent); hips tall before the bell peaks; the bell to chest height and back between the legs, never through them. |
| Rowing machine | Seat and feet stay in contact; the sequence is legs–body–arms on the drive and arms–body–legs on the recovery; the recovery takes about twice as long as the drive; the heels lift a little at the catch. |
| Jump rope | Jumps of a few centimetres on the balls of the feet, one per turn; the rope keeps its length, brushes the floor, passes under the feet only while they are in the air, and clears the head. |
| Treadmill run | A foot on the belt moves back at belt speed (no slipping); both feet are off between steps; the foot lands under the body, not overstriding; the arms swing opposite to the legs. |

Visual review: every clip from all three angles at the start, middle and finish. Problems found and fixed before verifying include:
- rowing machine:
  - the seat hovered at full leg drive;
  - a large flywheel blocked the hands;
  - the footplate sat below the foot;
  - the arms overstretched mid-recovery;
- jump rope:
  - the knees bent too deeply on landing;
  - the wrists bent 35°;
  - the rope passed behind the head and looked like a thin wire;
- treadmill run:
  - the landing leg overreached;
  - the wrists bent 60°;
  - the console hid the figure from the front.

### Front squat: the cross-arm hold (22 Dec 2026)

The front squat was first held back because the classic clean-grip front rack (bar on the front of the shoulders, elbows high, fingertips under the bar) couldn't be posed.

- **What was tried.** The rig was given a fixed forearm direction so the elbow could be placed exactly. Sweeps then covered elbow height and spread, elbow bend, forearm roll, wrist bend, shoulder shrug and protraction, and head tilt.
- **Why it can't work on this figure.** With the hand round the bar and the elbows high, the bar always sits at least about 11 cm above the shoulder joints, against the neck and chin. On the delt shelf it should be 5 to 7 cm up. The cause is the figure's arm proportions (upper arm 29 cm, forearm 26 cm), not the solver.
- **The founder's choice.** The founder chose the cross-arm hold, which the app's guide already offers for tight wrists. The demonstration says so on screen: "Shown with the cross-arm hold…".
- **Later (24 Dec).** The clean-grip rack became possible once the hands could let go of the bar onto the fingertips (see "Power clean: letting go into the rack" below). The founder was asked on 25 Dec whether to switch and chose to keep the cross-arm hold, so the front squat stays as it is.

How the clip is built (`clips/frontSquat.ts`):
- **Bar.** It rests across the front deltoids, in front of the throat. It is fitted against the whole body except the hands. It touches, and never presses in more than 3 mm (the most is about 2 mm, on the upper arm at the bottom).
- **Hands.** Each lies flat on top of the bar, 12 cm across the middle, just inside the opposite shoulder, fingers pointing across.
- **Elbows.** They point forward and out. The left forearm crosses above the right: its elbow is lifted and the right one lowered, otherwise the arms would pass through each other.
- **Trunk lean.** The elbows follow only 60% of it, so they stay up at depth.
- **Mesh checks.** A mesh check on the skin normals confirms that neither arm passes into the other, or into the head, at any checked frame.
- **The squat.** It reuses the back squat's stance, timing and stands. The trunk's lean at parallel is fitted so the ankles bend 38° (the back squat uses less). The trunk stays more upright than in the back squat, with balance over the mid-foot at every depth.

### Stationary bike: the seated body (23 Dec 2026)

The bike was first held back because the figure couldn't sit on a saddle. Its skin was weighted for standing: when the thighs come up, the buttocks follow them forward and the underside of the pelvis tilts, so there was no flat seat to put on a saddle, and the inner thighs ran through any saddle's nose. The founder chose to fix the figure first.

How it works (`seated.ts`, `saddle.ts`, `clips/stationaryBike.ts`):
- **A clip can have its own version of the figure** (`bodyFor` on the clip). The renderer and the tests both use it (`modelFor`), so what is checked is what is drawn. Every other clip keeps the ordinary figure. Same rig, same mesh, same muscles.
- **Seated skin weights** (`seatedBody`). The buttocks and the inner tops of the thighs are moved onto the pelvis (up to 85% and 60%), so they stay under the hips when sitting. Weights still sum to one everywhere.
- **Soft contact** (`pressedBody`). For 24 crank angles round a full turn, any skin that would be inside the saddle is moved onto its surface: up onto the top, or out from its sides where the inner thighs meet the nose (with 2 mm to spare for the angles in between). Seat skin within 12 mm above the saddle settles onto it. Each push is carried back to the rest shape through that vertex's own skinning, then spread smoothly over the skin around it so the flesh looks pressed, not cut. It runs in five rounds; the last two only push out. At most 3 cm of change, only round the seat and the tops of the thighs. It works because the pelvis is still on a bike; it can't follow a contact that moves.
- **The saddle** is one shared shape (`saddle.ts`): a short-nosed, padded saddle 14.4 cm wide at the back, used by the bike's model, the fit and the tests. Its middle is 3 cm behind the hip joints, its top where the seat's lowest skin presses 15 mm into it before shaping.
- **Result.** At every crank angle nothing is inside the saddle, the seat is within 1 mm of its top, and 22–39 cm² of skin touches it. The press takes about 0.3 s when the demonstration opens.
- **The ride.** Pelvis tilted forward 20°, back gently rounded (trunk about 44° forward), elbows bent 55°, hands on the grips; knee 30° at the bottom of the stroke (never locked) and about 106° at the top; the balls of the feet on the pedals, heels dropping over the top and toes pointing coming up behind. The crank arms run inside the feet (5 cm from the middle), as on a real bike.

This seated body should help with other seated exercises later.

### Burpee: floor contacts and a real jump (23 Dec 2026)

The burpee was the most complex clip left: it joins a squat, a kick back to a plank, a push-up, a jump in and a jump, and the hands and feet change contact with the mat several times. It was built from keyed poses (`clips/burpee.ts`), fitted to the figure when first used, and checked frame by frame. One rig change: an open hand can now blend towards lying flat (`flat` on the arm goal), so the hands open and flatten as they reach the mat and close as they leave it.

- **Loop (4.6 s):** stand; squat with the hands to the mat; kick back to a high plank; push-up down and up; jump in; push off, jump with the arms swinging overhead, land and stand.
- **Hands.** They come down on their own path, which ends exactly at their place on the mat (shoulder-width, just out from the shoulders, under them in the plank). They are planted only once they are there, and don't move by more than 1 mm until the push-off. The elbows turn to their place on the mat (back, about 45° from the body, as the push-up) as the hands come down.
- **Squat.** Hands 30 cm ahead of the balls of the feet, arms almost straight (6°), shoulders just behind the hands, knees about 128°, heels a little up, the weight between the feet and the hands.
- **Kick back and jump in.** The shoulders stay over the hands while the hips swing up round them and the feet leave the mat (knees at least 13 cm off it). Quintic easing, so the legs straighten into the plank without a jolt.
- **Plank and push-up.** As the push-up clip: one straight line from shoulders to ankles, pivoting about the balls of the feet (resting on the mat for each heel angle), chest 6 cm off the mat at the bottom, elbows angled back.
- **The jump is a real throw.** On the mat the hips follow a smooth curve. In the air they fall at g for 0.36 s, from their height at take-off to their height at landing. The legs are still straightening as the feet leave the mat (knees 38°, heels rising), finish straightening in the air, and bend again for landing (50°). The knees' speed at take-off and landing is fitted so the legs' length runs on smoothly through both. The feet clear the mat by about 8 cm with the toes pointed. The landing is on the balls of the feet, heels down, knees and hips giving, then up to standing.
- **Arms.** They push off the mat with the trunk, swing on up through take-off to overhead at the top of the jump, and come down through the landing.
- **Smoothness.** No joint's second difference over 1/600 of the loop is above 1.9 mm (limit 2 mm). Getting there meant giving the kicks 13% of the loop each, ending the stand-up with a quintic ease, and landing a little more bent than at take-off.

Tests: `tests/gym-clip-burpee.test.ts` (shared checks plus 13 of its own).

### Walking lunge: travelling with the camera (24 Dec 2026)

A walking lunge moves forward, so a fixed camera can't frame it as a loop. The founder chose a camera that follows (23 Dec). The clip (`clips/walkingLunge.ts`) is authored in a frame that moves forward at the walk's average speed, so the figure stays in shot. Painted lines across the floor (`floorLines` equipment, drawn by the scene) move back past the walker at the same speed. Against those lines, a foot on the floor stays put. A whole number of line spacings fits in the loop's travel, so the floor meets itself at the loop's end and the loop has no jump.

- **Loop (4.6 s, two lunges, one on each leg):** from the bottom of a lunge, rise over the front foot, bring the back leg through, step forward a long step landing heel first, and lower into the next lunge. Dumbbells at the sides, palms in.
- **Bottom (fitted):** front thigh about level (4° below), the front knee 6 cm ahead of the ankle and behind the toes, the back knee 5 cm off the floor, the back foot up on its ball. That gives the stride (about 96 cm for this figure).
- **Feet.** Where the ball and the heel of each foot rest on the floor for each foot angle is fitted from the skin. A foot on the floor turns about its ball (heel rising) or its heel (toes up, as it lands), and never slides against the floor by more than 1 mm.
- **Balance with momentum.** The pelvis is fitted at take-off (the weight over the front heel, the back knee still bent 28°) and at landing (the landing knee bent 40°, the standing knee 65°). The weight moves onto the front foot while both feet are down. On one foot, the weight, with its momentum, stays ahead of the standing heel and behind where the swinging foot comes down to catch it. This is the extrapolated centre of mass: the centre plus its speed divided by √(g/height).
- **Trunk** upright (lean at most 0.08 rad), the pelvis swaying 2.5 cm towards the standing foot.
- **Smoothness.** No joint's second difference over 1/600 of the loop is above 1.7 mm (limit 2 mm). Getting there meant not straightening the swinging leg at either end: a bent landing knee leaves room for the hip to come forward as the foot comes down, and the hips move forward briskly while both feet are down and slowly over the standing foot.

Tests: `tests/gym-clip-lunge.test.ts` (shared checks plus 9 of its own).

### Power clean: letting go into the rack (24 Dec 2026)

The power clean was held back longest. The front squat work had shown that a hand still wrapped round the bar can't reach the clean-grip front rack on this figure: the bar ends up against the neck. A real lifter doesn't keep the hook in the rack. The hands open, and the bar rolls out of the palms onto the fingers. Once the rig could do that, the rack could be posed.

- **Letting go (`RELEASE` in `rig.ts`).** An arm goal can now carry `release` from 0 (hooked) to 1 (racked). Over the release, the knuckles, the middle and end joints of the fingers, and the thumb open over their own parts of it. Meanwhile the bar's place in the hand moves from the palm to the fingers. The stages were fitted, with a search over their timing, so that the opening fingers never sink into the bar by more than 3 mm (worst 2.6 mm, checked every 1/600 of the loop). Disclosed: to manage that, the knuckles and then the middle joints each open in about one frame (10 to 13 ms at the clip's speed) as the hook comes off. The ends and thumb then open slowly.
- **The rack.** The bar sits 4 cm above the shoulder joints and 1 cm in front, on the front of the deltoids. The fingertips are under it, wrists bent back, and the elbows 21 cm in front of the shoulders with the upper arms about level. It may press into the deltoid by up to 2.7 mm (limit 3 mm, as for the front squat).
- **The lift (5 s loop, slowed; a real pull under takes about a third of a second, and the clip says so on screen).** First pull as the deadlift (it reuses its fitted pull, at the clean grip). The jump: hips through, up on the toes (heels 8 cm up), knees 16° bent, the bar at the top of the thighs. The high pull: elbows high and out, the bar floating up the chest. Pull under: the elbows go out to the sides, then drop and come forward under the bar (the "whip"), then up into the rack. The catch is a quarter squat (knees 56°, then 64°), hips above the knees. Then stand, unrack (hands closing at the shoulders), lower to the thighs with the elbows out, and lower to the floor.
- **The elbows round the bar.** Going from sideways to forward, the elbow must swing round the shoulder-to-wrist axis. Interpolating its direction as a vector cut straight through the middle and folded the wrist off the bar (hands up to 18 cm off it). Through the turnover, whip and catch, the elbow's direction is interpolated as two angles instead, held monotone between keys so it never overshoots.
- **Balance.** Lifter and bar together stay within 2.5 cm of over the middle of the feet, or over the balls of the feet when up on the toes. Each key is balanced exactly. Fitting the bar against the body and the body for balance used to swing back and forth at the jump (10 cm out). It is now damped and settles.
- **Smoothness.** Hips, knee, wrist and head: no second difference above 2 mm over 1/600 of the loop. Disclosed: the elbow, not in that tested set (as for the deadlift, 7.6 mm), reaches 8.6 mm in the lowering as the arms bend. That is a quick change of direction, not a jump.
- **Contacts.** Both hands stay on the bar within 2 mm throughout. The balls of the feet never move more than 4 mm; the heels rise only in the jump.

Tests: `tests/gym-clip-power-clean.test.ts` (shared checks plus 12 of its own).

## Verification (`tests/gym-anim.test.ts`, 21 checks; `tests/gym-camera.test.ts`, 9 checks)

Run on 120 frames, with full mesh checks on 24 of them:

- Both hands stay on the bar within 1 mm, at the set grip width. The bar stays level and square.
- The fingers touch the bar and never pass more than 2 mm into it.
- Finger joints bend within their natural range, the thumb closes round the bar, and the far forearm takes part of the wrist's twist.
- The bar touches the chest at the bottom (within 4 mm) and never sinks into the body.
- The bar and plates clear the rack, hooks, floor and pad.
- No stretching: every bone matrix has the same uniform scale, every joint is exactly where its parent carries it, and every limb segment keeps its length to 0.1 mm.
- Joint ranges:
  - elbow 0–140°;
  - knee 40–120°;
  - wrist bend under 40° and twist under 45°;
  - ankle under 45°.
- The body doesn't sink more than 6 mm into the pad (foam give). Glutes, upper back and head each touch it.
- Feet stay flat on the floor (within 6 mm) and don't move at all.
- The loop is seamless, and the bar is never still for more than 0.35 s. Motion is smooth: the second difference of seven joints over 600 steps stays under 2 mm.
- The J curve is right, and lockout is over the shoulders.
- Camera: sight-line maths; every point stays in frame for any direction, screen shape or viewer turn; each angle comes from its own range; in the 3/4 and front views nothing solid hides a key joint at any point of the rep; a plain side view would be blocked, so it uses see-through equipment; only the near side's equipment is faded.
- Registry: the fifty-one clips above are the only verified ones, and every exercise has an audit class. The bench press uses chest as main and triceps and front shoulders as assisting, all on real muscle regions of the model.

The tests were checked against planted faults: a deeper pad sink and a tilted grip each make them fail.

Visual review: frames from all three camera angles at lockout, mid-descent, touch and mid-press, plus close-ups of the hands (three angles), shoulders, chest from above, head and neck, with muscles on and off.

## Playback controls

Play/pause, restart, speed (0.5×, 1×, 1.5×), a progress bar that names the current phase (lockout, lowering, touch, pressing) and jumps to where you tap, loop on/off, muscle highlights on/off, full screen, three angles (3/4, side, front), and drag sideways across the figure to turn the camera (Reset view returns to the chosen angle). Screen readers get turn-left and turn-right actions on the demonstration. Reduce Motion starts it paused.

## Adding the next exercise

1. Write `clips/<name>.ts`. Author it in metres, put the equipment where it really is, and set its contacts (which body parts touch what) and phases. Fit anything body-dependent in `prepare`.
2. Add any new equipment to `equipment.ts` at real sizes.
3. Add a `tests/gym-clip-<name>.test.ts` using `tests/helpers/clipChecks.ts`, plus its own checks: contacts, grips, balance, joint ranges, loop, smoothness and equipment clearance. Give the clip its own camera ranges, solids (`occluders`) and extent; never reuse another exercise's movement.
4. Review it visually from every camera angle.
5. Only then add it to `VERIFIED` in `registry.ts`.

Every exercise in the library except the five listed under "Not yet up to standard" is now done.

## Known limits

- Glute bridge: the fleshy base of the thumb presses about 8 mm into the mat (the tests allow 9 mm for hands). It reads as the hand resting under its own weight.
- Back squat: the wrists bend up to about 29° (within the natural range).
- Back squat: the 3/4 view shows the near upright and plate see-through, because a solid upright would cross the body from every 3/4 direction.
- Dumbbell curl: both arms curl together. The guide also allows alternating, which is not animated.
- Deadlift: the fit is the slowest (about 0.5 s on a desktop CPU), because it solves the body several thousand times. It runs once, when the demonstration first opens.
- Overhead press: the bar path leans back about 8° from vertical (the tests allow under 9° and never forward). In the rack the bar is held about 8 cm in front of the shoulders: a wrist and elbow angle the model can reach comfortably.
- Dumbbell row: only the left arm is animated. The guide says to switch sides.
- Dumbbell row: the elbow bends about 118° at the top (the forearm hangs straight down under it), a little more than some coaches cue.
- Romanian deadlift: shown with a barbell only. The guide also allows dumbbells.
- Bulgarian split squat: only the left leg works. The guide says to switch legs. The back ankle reaches about 62° of pointing at the top, which is towards the end of a normal range.
- Pull-up: the elbows bend up to about 159° at the top, with the forearm folded against the upper arm. That is close to the limit for a muscular arm, but it is what bringing the chin to the bar takes with this figure's proportions. The chin reaches the top of the bar; it does not go well over it.
- Pull-up: the figure is small in its frame, because the frame must hold the whole body hanging from a 2.3 m bar.
- Barbell row: elbows bend up to about 150° at the top.
- Hip thrust: the fit is among the slowest (about 0.4 s), because it places the back on the bench edge at every height.
- Lat pulldown: the front angle is a front diagonal; the machine's column blocks a straight front view.
- Leg press: the front angle is the lifter's own view from behind the head; a view from in front is blocked by the footplate and sled. The ankle bends to about 34° at the bottom, within a normal range for a deep leg press.
- Lat pulldown and leg press: the weight stack and sled move with the movement, but the load is not shown as a number.
- None of the fifty-one has been checked on a real phone yet.

## Performance

- Posing the full body: about 0.06 ms per frame (measured on a desktop CPU).
- Fitting a clip, once (measured in Node on a desktop CPU): bench press about 35 ms, single-leg box squat about 37 ms, dumbbell curl about 32 ms, glute bridge about 230 ms, back squat about 260 ms, push-up about 90 ms, overhead press about 150–300 ms, deadlift about 460–540 ms, dumbbell row about 15–50 ms, lateral raise about 50 ms, Romanian deadlift about 150 ms, Bulgarian split squat about 80 ms, pull-up about 65 ms, barbell row about 270 ms, hip thrust about 390 ms, lat pulldown about 190 ms, leg press about 30 ms, front squat about 300 ms (the slow ones search lean and balance by solving the body a few thousand times). The fit runs when the demonstration first opens; on a phone it will take longer. Choosing the three camera angles: about 70 ms (sampling the loop and searching about 340 directions), once per clip; re-framing while the viewer drags: about 0.1 ms.
- The figure is skinned on the GPU.
- The clip renders at up to 60 fps while visible and stops when the screen is hidden, the app is in the background, or the user pauses.
- The body model is part of the app bundle, but it is decoded (about 9 ms) only when a verified demonstration is first opened, and cached after that.
- Not yet checked on a real phone.
