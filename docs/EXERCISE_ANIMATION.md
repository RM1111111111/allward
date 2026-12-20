# Exercise demonstrations: 3D animation system

Status (20 Dec 2026): **bench press verified**. Every other exercise shows "3D demonstration in production" until its own clip is built and passes the same checks.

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
| `equipment.ts` | Barbell, plates, collars, flat bench and rack, built at real sizes from plain three.js shapes. No imported art. |
| `scene.ts` | The skinned figure, equipment, lights, shadows and a **fixed** camera (three-quarter, side or front). The scene never rotates to fake motion. |
| `bodyMaterial.ts` | The figure's skin and muscle paint. Main muscles are bright green and assisting muscles pale green, painted on the skin so they follow it. Can be faded off. |
| `ClipDemo.tsx` | The expo-gl / WebGL 2 view. |
| `registry.ts` | The central asset registry. For each built-in exercise it holds: id, name, category, main and assisting muscles, equipment, instructions, clip source file, base character, default camera, thumbnail and status (`verified` / `inProduction`). Only verified entries link a clip. |
| `types.ts` | Clip, camera and registry types. |

Base character: one original figure built from MakeHuman CC0 assets (`scripts/human/build_human.py`), 1.78 m, light-grey skin, black athletic shorts, minimal face, 30 skinned bones (head and neck, five spine joints, pelvis, collarbones, shoulders, upper arms, forearms, hands, thumbs, fingers, thighs, shins, feet). A female variant in the same style is **not built yet**. MakeHuman's female body is also CC0, and the male/female switch appears only once that variant exists.

## Bench press: what the clip does

- **Set-up:** lying on the bench, head under the racked bar, shoulder blades back and down, a moderate arch (lower back off the pad), glutes, upper back and head on the pad, feet flat on the floor slightly wider than the hips.
- **One rep (3.8 s):**
  - hold at lockout over the shoulders (0.4 s);
  - controlled descent (1.8 s);
  - touch on the lower chest (0.3 s);
  - press up and back towards the face, a J-shaped bar path (1.1 s).
  - It ends exactly where it started, so the loop is seamless.
- **Muscles:** chest is the main muscle; triceps and front shoulders assist.

## Verification (`tests/gym-anim.test.ts`, 17 checks)

Run on 120 frames, with full mesh checks on 24 of them:

- Both hands stay on the bar within 1 mm, at the set grip width. The bar stays level and square.
- The fingers touch the bar and never pass more than 2 mm into it.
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
- The loop is seamless. Motion is smooth: the second difference of seven joints over 600 steps stays under 2 mm.
- The J curve is right, and lockout is over the shoulders.
- Registry: only the bench press is verified. Its muscles are chest as main, triceps and front shoulders as assisting, all on real muscle regions of the model.

The tests were checked against planted faults: a deeper pad sink and a tilted grip each make them fail.

Visual review: frames from all three camera angles at lockout, mid-descent, touch and mid-press, plus close-ups of the hands, shoulders, head and neck.

## Adding the next exercise

1. Write `clips/<name>.ts`. Author it in metres, put the equipment where it really is, and set its contacts (which body parts touch what) and phases. Fit anything body-dependent in `prepare`.
2. Add any new equipment to `equipment.ts` at real sizes.
3. Add checks to `tests/gym-anim.test.ts`: contacts, grips, joint ranges, loop, smoothness and equipment clearance.
4. Review it visually from every camera angle.
5. Only then add it to `VERIFIED` in `registry.ts`.

Next, in order: glute bridge, single-leg box squat (to be added to the library with its clip), dumbbell curl, barbell back squat.

## Performance

- Posing the full body: about 0.06 ms per frame (measured on a desktop CPU).
- Fitting the clip: about 35 ms, once.
- The figure is skinned on the GPU.
- The clip renders at up to 60 fps while visible and stops when the screen is hidden, the app is in the background, or the user pauses.
- The body model is part of the app bundle, but it is decoded (about 9 ms) only when a verified demonstration is first opened, and cached after that.
- Not yet checked on a real phone.
