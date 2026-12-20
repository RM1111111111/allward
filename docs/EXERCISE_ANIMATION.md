# Exercise demonstrations: 3D animation system

Status (20 Dec 2026): **nine exercises verified**:
- bench press;
- glute bridge;
- single-leg box squat (new to the library);
- dumbbell curl;
- barbell back squat;
- push-up;
- conventional deadlift;
- standing barbell overhead press;
- one-arm dumbbell row.

Each has its own authored movement, fitted to the figure and checked to the bench press standard (character, contacts, balance, camera, lighting, highlighting, playback). Every other exercise shows "3D demonstration in production" until its own clip is built and passes the same checks.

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

## Verification (`tests/gym-anim.test.ts`, 19 checks; `tests/gym-camera.test.ts`, 9 checks)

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
- Registry: the nine clips above are the only verified ones. The bench press uses chest as main and triceps and front shoulders as assisting, all on real muscle regions of the model.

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

The second batch (glute bridge, single-leg box squat, dumbbell curl, back squat) and the third (push-up, deadlift, overhead press, one-arm dumbbell row) are done. The next batch is to be chosen with the founder.

## Known limits

- Glute bridge: the fleshy base of the thumb presses about 8 mm into the mat (the tests allow 9 mm for hands). It reads as the hand resting under its own weight.
- Back squat: the wrists bend up to about 29° (within the natural range).
- Back squat: the 3/4 view shows the near upright and plate see-through, because a solid upright would cross the body from every 3/4 direction.
- Dumbbell curl: both arms curl together. The guide also allows alternating, which is not animated.
- Deadlift: the fit is the slowest (about 0.5 s on a desktop CPU), because it solves the body several thousand times. It runs once, when the demonstration first opens.
- Overhead press: the bar path leans back about 8° from vertical (the tests allow under 9° and never forward). In the rack the bar is held about 8 cm in front of the shoulders: a wrist and elbow angle the model can reach comfortably.
- Dumbbell row: only the left arm is animated. The guide says to switch sides.
- Dumbbell row: the elbow bends about 118° at the top (the forearm hangs straight down under it), a little more than some coaches cue.
- None of the nine has been checked on a real phone yet.

## Performance

- Posing the full body: about 0.06 ms per frame (measured on a desktop CPU).
- Fitting a clip, once (measured in Node on a desktop CPU): bench press about 35 ms, single-leg box squat about 37 ms, dumbbell curl about 32 ms, glute bridge about 230 ms, back squat about 260 ms, push-up about 90 ms, overhead press about 150–300 ms, deadlift about 460–540 ms, dumbbell row about 15–50 ms (the slow ones search lean and balance by solving the body a few thousand times). The fit runs when the demonstration first opens; on a phone it will take longer. Choosing the three camera angles: about 70 ms (sampling the loop and searching about 340 directions), once per clip; re-framing while the viewer drags: about 0.1 ms.
- The figure is skinned on the GPU.
- The clip renders at up to 60 fps while visible and stops when the screen is hidden, the app is in the background, or the user pauses.
- The body model is part of the app bundle, but it is decoded (about 9 ms) only when a verified demonstration is first opened, and cached after that.
- Not yet checked on a real phone.
