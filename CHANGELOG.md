# Changelog

## [Unreleased]
### Added — Four more verified 3D exercise demonstrations (Dec 2026)
- **Glute bridge:**
  - lying on a new exercise mat, hands flat at the sides;
  - the hips rise to a straight shoulder–hip–knee line with vertical shins at the top;
  - back, head and feet rest on the mat;
  - 14 checks.
- **Single-leg box squat** (new to the exercise library, with its guide):
  - sit back on one leg to lightly touch a 45 cm plyo box, the other leg held out in front;
  - the centre of mass stays over the standing foot throughout;
  - only the working leg is highlighted;
  - 14 checks.
- **Dumbbell curl:**
  - hex dumbbells, palms forward, elbows still at the sides, no swinging;
  - the dumbbells are centred in the hands and clear the thighs;
  - body and dumbbells balanced over the feet;
  - 14 checks.
- **Barbell back squat:**
  - high-bar, to parallel, in front of new squat stands with J-hooks and safety arms set just below the bar's lowest point;
  - the bar rests on the upper back, knees track over the toes, heels stay down;
  - the trunk lean is fitted for a natural ankle bend, with body and bar balanced over mid-foot;
  - 16 checks.
- **Shared:**
  - the rig gained open and flat hands, a raised free foot, heel and toe points, a centre-of-mass estimate and elbow-led shoulders for curls;
  - the camera can focus on the legs and on one side;
  - new clip check helpers;
  - the browser test now checks that each new demonstration shows in 3D and moves.
### Changed — Bench press demonstration refined to a commercial standard (Dec 2026)
- **Character:**
  - a matte light-grey anatomical finish with black athletic shorts (the shorts a rougher fabric);
  - more sculpted definition: the groove between chest and front shoulder, a lower chest line that sweeps up to the armpit, serratus, the three deltoid heads, the triceps heads and tendon;
  - the same character is used for every exercise.
- **Hands and joints:**
  - fingers now have three joints (knuckle, middle and end) instead of two, for a natural full grip with the thumb wrapped round the bar, fitted so nothing passes into the bar;
  - a forearm twist bone takes half the wrist's turn, so the skin no longer pinches at the wrist.
- **Movement:** no pauses. The bar is never still for more than about 0.3 s: a moment at lockout, a light touch on the chest with no bounce, and every phase eases into the next.
- **Muscle highlighting:**
  - the chest region follows the real pectoral fan (breastbone and collarbone to the upper arm), stopping at the front-shoulder groove;
  - emerald for the main muscle and a soft green for helpers, tinted into the skin with soft edges, no outline and no glow.
- **Camera:**
  - each angle is now chosen automatically: every direction in its range is framed to keep the whole figure and equipment in shot for the entire rep, and scored on whether the plates or rack hide the head, chest, shoulders, elbows or wrists, and on how readable the arm and bar movement is;
  - the 3/4 view moved so the plates no longer cover the head and upper body at the bottom;
  - in the side view, the near plate, sleeve and upright are drawn see-through.
- **Lighting and rendering:**
  - soft studio lighting that turns with the camera (key, fill, rim and ambient), with no harsh white highlights;
  - softer contact shadows and a dark charcoal floor that fades into the background;
  - polished chrome bar (a studio reflection drawn in code), brushed steel hubs, rubber plates, matte bench and powder-coated rack.
- **Playback:**
  - speed 0.5×, 1× or 1.5×;
  - a progress bar that names the phase (lockout, lowering, touch, pressing) and jumps to where you tap;
  - drag sideways across the figure to turn the camera, with Reset view;
  - screen-reader actions to turn it;
  - long frame gaps no longer make the animation jump.
- **Tests:**
  - 11 new unit checks: camera framing and sight lines (`tests/gym-camera.test.ts`), finger and twist ranges, no long pauses;
  - the browser test covers speed, the progress bar, seeking, dragging and resetting the view.
### Changed — Exercise demonstrations rebuilt as true 3D animation; bench press first (Dec 2026)
- **Why the old demos fell short** (see `docs/EXERCISE_ANIMATION.md`):
  - the motion was drawn as 2D stick figures and guessed into 3D;
  - the equipment followed the hands instead of the hands holding the equipment;
  - there were no joint limits or bench and floor contacts;
  - arms and legs were stretched by up to 12% to fit;
  - every exercise shared one generic mapping.
- **New system** (`src/features/gym/anim/`):
  - a full-body solver in real 3D: every bone keeps its length, elbows and knees bend only as joints can, hands lock onto the bar with the fingers closed round it, and feet stand flat on the floor;
  - clips authored per exercise at real sizes, fitted to the body when first shown;
  - a central registry of exercise demonstrations.
- **Barbell bench press: the first verified demonstration.**
  - Olympic bar with 20 kg plates, flat bench with rack, glutes, upper back and head resting on the pad, feet planted, shoulder blades back with a moderate arch.
  - Controlled descent to the lower chest, then a press back up over the shoulders.
  - Chest highlighted as the main muscle; triceps and front shoulders as assisting.
- **New controls:** play/pause, restart, 0.5× slow motion, loop on/off, muscle highlights on/off, camera angle (3/4, side, front; the camera stays still during playback) and full screen.
- **Other exercises** now say "3D demonstration in production" instead of showing an animation that hasn't passed the checks. Their steps, tips, mistakes and muscle maps are unchanged. Next: glute bridge, single-leg box squat, dumbbell curl, back squat.
- **Tests:** 17 new checks (`tests/gym-anim.test.ts`): grip on the bar within 1 mm, no stretching, joint ranges, contacts with the pad and floor, bar touching the chest without sinking in, equipment clearance, seamless loop, smoothness, J-curve bar path and registry rules. The browser check covers every new control. 300 unit tests in total.
- Not yet checked on a real phone. There is no female figure yet, so there is no male/female switch.
### Changed — Exercise figure: more muscular, defined, and smoother movement (Dec 2026)
- A stronger, more muscular build: broader shoulders and chest, wider lats (V-taper), bigger arms, thighs and calves, a thicker neck and a narrower waist, while staying a normal athletic person rather than a bodybuilder.
- Visible muscle definition carved into the body so the light catches it: six-pack, chest line and breastbone, shoulder caps, biceps and triceps, the three thigh muscles, the two calf heads and the spine. The torso and limbs have a finer surface (25,000 points, up from 13,000) so these lines are smooth.
- Clean, deliberate movement:
  - Fixed jumps found by a new check of every frame of all 47 demos. The bench press, close-grip bench and dumbbell fly no longer snap at the end of each rep. The burpee's arms swing forward into the jump instead of folding through the shoulder. The pull-up and cable fly elbows no longer flip, the lat pulldown shoulders no longer jerk, knees no longer swing in as a leg straightens, and feet and hands settle onto the floor gradually instead of snapping.
  - The burpee, pull-up and cable fly now bend the elbows the way real elbows bend.
  - Each movement now builds up and settles more gently (a smoother ease), and strength exercises play about 15% slower for a controlled tempo.
  - The 3D figure updates 60 times a second instead of 30.
- Lighting: a stronger key light and less flat ambient light, so muscle shape and the green areas read clearly.
- Tests: a new unit test checks that no joint jumps anywhere in any of the 47 loops (283 unit tests in total).
- The web download is about 0.5 MB larger again (4.5 MB → 5.0 MB). Still not checked on a real phone.
### Changed — Exercise demonstrations use a realistic 3D human (Dec 2026)
- The drawn figure is replaced by a real 3D human body (about 13,000 points, 27,000 triangles) with true anatomy: collarbones, chest, abs, back, glutes, knees, hands with fingers and feet with toes. It is shown as a smooth white mannequin with a plain head and dark shorts, in the same white-and-green style.
- Muscles are painted straight onto the body's surface with crisp, smooth edges. Main muscles bright green, helping muscles pale green; a soft line separates them from the white skin.
- The body is posed from the same 47 movements: arms and legs bend at the real joints, hands close round bars, dumbbells and handles, hands lie flat on the floor in push-ups and planks, and feet stay on the floor.
- Soft studio lighting, gentle shading in creases and a soft shadow on the floor. Equipment (bars, plates, dumbbells, benches, cables, rope) is solid 3D and follows the hands.
- Drawn on the phone's graphics chip with `expo-gl` (included in Expo Go) and three.js. If 3D can't run on a device or browser, the demo falls back to the drawn figure automatically.
- Body source: the MakeHuman base body and skeleton, released as CC0 (public domain); see `docs/THIRD_PARTY.md`. `scripts/human/build_human.py` rebuilds the model file.
- Tests: 10 new unit tests (model data, muscle placement, pose solver, grips on the bar, feet on the floor, framing). The browser check now confirms the 3D figure is drawn and moves, pauses and resumes.
- Not yet checked on a real phone; the web download is about 1.5 MB larger (three.js plus the body: 3.0 MB → 4.5 MB).
### Changed — Exercise demonstrations restyled: clean white figure, green muscles (Dec 2026)
- A clean, smooth look: a pale white mannequin with soft 3D shading (light from above, gently darker towards the edges of each limb) instead of black outlines; dark shorts; a plain mannequin head; bare feet; dark grey equipment.
- Muscles are clearer, solid green areas, and muscles with several parts show each part: six-pack blocks, the three front-thigh muscles, both calf heads, both hamstrings, both triceps heads, the two strips of the lower back. Helping muscles stay pale green.
- Smoother movement: each rep now speeds up and slows down gently (sine easing) instead of a sudden burst in the middle.
- The camera turns 34° instead of 42°, so more of the front (or back) of the body faces you.
- Original ALLWARD artwork drawn by the app, in this style; no images are copied from other apps.
- Tests: checks for the shading ramps and the shorts; the floor check allows toes to touch the floor.
### Changed — Exercise demonstrations in 3D (Dec 2026)
- The animated figure is now drawn in 3D and seen from a three-quarter angle (about 42° round and a little from above), so both arms, both legs, the chest or back and the face can all be seen at once instead of a flat side view.
- A more muscular, realistic build: broad shoulders and lats, narrow waist, full chest, round deltoids, biceps and triceps, quads with a sweep, calves; lit from above with shading that wraps round each muscle; six-pack, chest, spine, shoulder-blade and limb definition lines; ears, nose, eyes and short hair; outlines only along the sides of limbs, so joints read as one body.
- Exercises that work mainly the back of the body (pull-ups, rows, deadlifts, hamstring curls, calf raises and so on) are filmed three-quarter from behind; the plank and ab wheel use a low camera so the stomach can be seen.
- Muscles are painted as their real areas wrapping round the 3D body, only where they face the camera. Main muscles bright green, helping muscles pale green.
- Equipment is solid too: barbells run across the body with both hands on the bar, plates and dumbbell heads are cylinders, benches and seats are blocks with four legs, the dumbbell fly lies on a real bench with feet on the floor, the pull-up legs bend backwards, the Russian twist ball is round.
- The picture is framed automatically for each exercise so the whole movement and the floor always fit.
- Still ALLWARD's own artwork drawn by the app (no images, videos or downloads). Drawing one frame takes about 1.5 ms on a desktop; phone speed still needs checking on a real device.
- Tests: the demo tests now check the camera choice, that muscles only show when they face the camera, that each muscle sits in its place, lighting and 3D equipment, and that every frame of all 47 stays inside its framing.
### Changed — Exercise demonstrations redrawn (Dec 2026)
- The animated figure is redrawn as a proper athletic body instead of a stick-and-capsule mannequin: shaped chest, back, glutes, thighs, calves, shoulders and arms; soft light and shade; a head in profile with hair, face and ear; hands; trainers with soles; a shadow on the floor. The 47 movements themselves are unchanged.
- Muscles are painted where they really are: the front of the thigh for quads, the back for hamstrings, the chest, the lats, the calves, the front, side or back of the shoulder, and so on — instead of colouring a whole limb. Main muscles are bright green, helping muscles pale green (as on the muscle map); the far side of the body uses darker shades.
- Front views only show muscles that face the camera; the pull-up is now seen from behind, so the lats and upper back are what light up.
- Better equipment: plates with rims and hubs, dumbbells and barbells with collars, rounded padded benches and machine seats, lit frames and posts, pulleys and cable handles, a proper kettlebell and ab wheel.
- A soft pool of light behind the figure in both dark and light mode. Still ALLWARD's own artwork, drawn by the app (no images or downloads), so it costs nothing and works offline.
- Code: drawing moved from `demoRig.ts` (which now only works out the poses) to the new `demoArt.ts`.
- Tests: 4 new unit tests (muscles on the correct side of the body, front/back visibility, main vs helping colours, smooth outlines); the shape checks now cover the new drawing.
### Added — Animated exercise demonstrations (Dec 2026)
- Every one of the 47 built-in exercises now has a looping animated demonstration at the top of its How to tab (and in the info sheet during a workout): an ALLWARD figure moving through the whole rep with the right equipment — barbell, dumbbells, kettlebell, bench, cable machine, pull-up bar, leg press, rowing machine, bike, treadmill, skipping rope. The main working muscles light up in the Gym colour.
- Side views for most lifts; front or overhead views where the movement is sideways (pull-up, lateral raise, shoulder press, cable crossover, dumbbell fly).
- Pause/play and a 0.5× slow-motion switch. It stops animating when you leave the screen or the app, and shows a still frame if the phone's Reduce Motion setting is on. It's described for screen readers.
- Original to ALLWARD: drawn by the app from a small figure rig (no videos, images or downloads), so it works offline and adds almost nothing to the app's size. Realistic videos from a licensed library stay an optional later step.
- The guide footer no longer says "Video demos come later".
- Tests: 12 new unit tests (`tests/gym-demos.test.ts`: every exercise has a demo, bones never stretch, planted hands and feet stay put, figures stay in frame and above the floor) and 6 new browser checks (the figure moves, pause, play, slow motion, a front-view demo).
### Changed — Gym exercise pictures (Dec 2026)
- Every exercise now has a small muscle picture: one side of the body (front or back), zoomed in on the muscles it works, in the Gym colour. Shown in the exercise library, the "Add exercise" picker, the routine editor, and on each exercise in a workout (logging and history). Cardio shows a heart. Your own exercises use their muscle group.
- Drawn from ALLWARD's own body diagram (no outside images). Works in dark and light mode.
- Tests: 4 new unit tests (`thumbnailFrame`, `exerciseMuscles`).
### Changed — Design polish, pass 1 (Dec 2026)
- Fixed: readiness showed different numbers on different screens (81 on Home and Recovery, 75 on Track and Analytics). Every screen now uses one calculation — your check-in plus that morning's sleep against your own sleep target (`readinessFor`).
- Recovery: the readiness ring is coloured by how ready you are (green, amber, red) instead of always red.
- Home: a half-width widget left on its own now fills the row (and shows its full-width view) instead of leaving a gap; full-width widgets fit their content instead of a fixed tall box; long values ("2 workouts") step down in size instead of being cut off; "Custom Trackers" widget is titled "Trackers".
- Stat rows: labels wrap to two lines instead of being cut off ("Sessions this week", "Bedtime spread").
- Cards and round icon buttons press down slightly when tapped.
- Settings → Features and sign-up: selected features have a soft outline instead of a bright green border on every card.
- Finances: each budget row opens its editor (no separate "Edit" link under every budget).
- Smaller fixes: "1 card" (not "1 cards") in Study, Notifications section renamed "Reminders without a set time", Gym's coming-later list now says "Saving workouts to Apple Health / Health Connect" (reading them is built).
- Tests: 2 new unit tests for the shared readiness number and bands.
### Added — Apple Health / Health Connect (Dec 2026)
- Read-only connection to Apple Health (iPhone, `@kingstinct/react-native-healthkit` 16.2.0) and Health Connect (Android, `react-native-health-connect` 5.2.0; 6.x needs React Native 0.89). Config plugins set the HealthKit entitlement and read-only usage text (no write access, no background delivery), Android read permissions for sleep, steps, resting heart rate, HRV and exercise, and minimum Android 8 (`expo-build-properties`).
- Settings → Connections → Apple Health / Health Connect: what is read and why, Connect, Sync now, counts, permissions, Disconnect and Delete. Honest notices when Health Connect is missing or needs an update, and in the browser preview.
- Syncs the last 30 days when connected, when the app opens (at most hourly) and on Sync now; keeps 90 days. Data from two different health apps is never mixed.
- Sleep: nights from the phone fill in mornings you didn't log (your own log always wins), shown with time asleep and their source; used by averages, sleep debt, readiness, Home widgets, Track and Analytics. Overlapping watch and phone records are merged.
- Recovery: resting heart rate and HRV compared with your own 28-day normal (after a week of readings), 7-day steps and recent workouts, in plain wording with no diagnosis.
- Health data stays on the phone: not in cloud backup, not sent to ALLWARD AI; included in Export my data and removed by Erase all data. Data & privacy wording updated (it now also describes ALLWARD AI correctly).
- Tests: 25 unit tests (`tests/phone-health.test.ts`), 17 browser checks (`tests/e2e/health.js`). The journey browser test now runs on a fixed weekday so weekday-only checks don't fail at weekends.
### Added — ALLWARD AI (Dec 2026)
- ALLWARD AI chat in the AI tab, answered by Claude Haiku 5.5 through the new `ai-chat` Supabase Edge Function (official Anthropic SDK). The key is only a Supabase secret; without it the app says AI isn't switched on yet and no message is used.
- First visit explains how it works (what is sent, to whom, what is kept) and asks before turning AI on. An account is needed.
- With each message the phone sends a short summary of only the features allowed in AI permissions (15 features summarised: habits, goals, calendar and tasks, study, focus, gym, nutrition, sport, recovery, sleep, money, business, challenges and custom trackers). Notes, journal, photos and text trackers are never sent.
- Daily allowance per plan, enforced on the server (migrations `20261217000000_ai_usage.sql`, `20261218000000_ai_quota_invoker.sql`): free 10, trial and premium 100. "N of 10 messages left today" with the local reset time. Failed, busy and refused replies don't use a message.
- Quick prompts, typing indicator, retry for unsent messages, plain-text replies, New chat. Chats stay on the phone, are included in Export my data and are never backed up.
- AI permissions screen: features not read yet are labelled, plus Delete this chat and Turn off ALLWARD AI.
- Safety rules: no diagnosis, no crash diets or training through pain, general money information only, crisis contacts (Lifeline 13 11 14, Kids Helpline, 000); the person's data is treated as information, never as instructions.
- Tests: 25 new unit tests, 29 browser checks (`tests/e2e/ai.js`), SQL tests for the daily limit and permissions. Live: both migrations applied, function deployed, Supabase security advisor clean.
### Added — working reminders (Dec 2026)
- Phone notifications with `expo-notifications` (local only: created on the phone, never sent through a server). A pure planner (`src/features/reminders/logic.ts`) works out the next 14 days of reminders from the app's data; `src/services/reminders.ts` keeps the phone's schedule in step whenever data changes or the app opens.
- Reminders for habits (skipped once done or rested, or when a weekly target is met), events (new "Reminder" option: at start to 2 hours before, counting travel time), tasks due (one daily summary), goal deadlines, assessments, matches, workout days (new), bedtime wind-down (new), recurring bills (opt-in; amounts never shown on the lock screen), and focus, break and gym-rest timers.
- Settings → Notifications rebuilt: phone permission status (with a button to open phone settings if blocked), per-category switches, daily reminder time, bedtime and workout reminders, quiet hours, a live "Coming up" list and a test notification. Older saved settings are upgraded automatically.
- The phone asks for notification permission the first time you set a reminder. Tapping a notification opens the right screen. Timer banners are hidden while that timer's screen is open.
- Warnings under reminder times when they won't arrive (notifications off, category off, quiet hours, blocked by the phone).
- Android notification icon (`assets/notification-icon.png`) and the `expo-notifications` config plugin (remote push switched off).
- Tests: 32 planner tests, 8 scheduling tests with a simulated phone, 25 browser checks (`tests/e2e/reminders.js`).
### Added — accounts & cloud backup (Dec 2026)
- Live Supabase backend (Sydney): migrations `20261216000000_accounts_backup.sql` (private `backups` table, exact API permissions, signed-out requests get no table access, safer sign-up trigger) and `20261216000100_lock_platform_helper.sql`. Supabase security advisor: no issues.
- `delete-account` Edge Function: deletes the signed-in account; every row (including backups) is removed by cascade.
- App: create account / sign in with email and password (email confirmation), plain-language error messages, automatic private backup of every feature (not progress photos), Back up now, restore, a choice screen when a phone and a backup both have data, sign out (keeps data on the phone), and Delete my account (optionally also erasing the phone).
- The browser preview says honestly that sign-in only works in the app.
- Tests: 158 unit tests, 26 new account browser checks (with a fake server), and new SQL privacy tests for backups and permissions.
### Added — local-first feature batches (Dec 2026)
- **Batch 1:** Study (subjects, background-safe timer, sessions, assessments with marks and weights, exam countdowns, flashcards with spaced repetition), Focus (Pomodoro presets, breaks, history), Journal (daily prompt, mood, gratitude, search, streak).
- **Batch 2:** Gym (47-exercise library, custom exercises, routines, live workout logger, rest timer, PRs and estimated 1RM, kg/lb), Sleep (duration, consistency, sleep debt, Planner sleep-window suggestion), Recovery (readiness check-ins, rest days, injury journal), Sports (sessions with RPE, training load and acute:chronic ratio, fixtures added to the Planner), Nutrition (manual logging by meal, macros, water, saved foods, copy day).
- **Batch 3:** Money (transactions, categories, budgets, savings goals, recurring payments and subscriptions, currency), Business (projects, profit and margin, milestones, work timer, profit per hour).
- **Batch 4:** Custom trackers (6 types, units, daily/weekly goals, streaks), Challenges (presets, custom rules, strict mode, restart, day grid), Templates (routines, workouts, challenges, budgets, trackers; save your own; duplicates skipped), Analytics (week/month comparisons across every enabled feature and an automatic life report — not AI).
- **Gym extras:** how-to guides for all 47 built-in exercises (steps, tips, common mistakes, front/back muscle map; original ALLWARD text), a How to / Progress switch on each exercise, an info button in the live workout that opens the guide, your own how-to notes on custom exercises, and private progress photos (camera or library, pose, date, body weight, note, before & after compare with days apart and weight change). On the phone, photos are saved as files in the app's private folder. In the browser preview, they're compressed and stored with a size limit. Data export includes photo details but not the images.
- **Design polish — exercise guides:** redrawn front and back muscle map. Each muscle is a separate smooth shape with fine gaps, a soft glow and shading on the main muscles, muscle-groove detail, and tuned colours for light and dark mode. There's a clearer "Main / Also worked" legend, and equipment, steps, tips and mistakes now sit on their own cards. Muscle chip text now meets readable contrast on light backgrounds everywhere in the app.
- `docs/INTEGRATIONS_PLAN.md`: how ALLWARD AI, photo calorie logging, health trackers (Apple Health, Health Connect, WHOOP, Fitbit, Oura, Garmin) and bank connections would be connected. None are connected yet.
- 12 new dashboard widgets (19 in total) and live summaries in Track for every built feature.
- Tests: 141 unit tests, 75 feature browser checks, 23 journey checks.
- App store preparation: ALLWARD app icon/adaptive icon/splash/favicon (generated by `scripts/make-icons.js`), `eas.json`, iOS export-compliance flag, iPhone-only first release, release guide, privacy policy draft (for legal review), store listing draft.
- Added `npm run build:preview` (`scripts/build-preview.mjs`): turns the web export into a preview that runs from any folder, used for the one-link browser preview. Does not change the app.

## [0.1.0] — 2026-12-14 — Phase 0 + Phase 1 foundation
### Added
- New Expo SDK 58 / React Native 0.88 / TypeScript project with Expo Router.
- Central feature registry (18 features with status, phase, tier, scope, AI and sensitivity flags).
- Design system: tokens, Inter type scale, lucide icons, 25+ reusable components, theme builder with automatic contrast.
- Welcome, sign-in UI (cloud auth not connected), 3-step onboarding.
- Floating 5-tab navigation: Home, Track, Planner, Groups, AI.
- Personalised Home with 7 real-data widgets and a dashboard editor.
- Track library with search; honest screens for planned features.
- Habits: frequencies, streaks, rest days, back-filling, heatmap, weekly chart, archive.
- Goals: milestones, numeric progress log, habit-linked progress, deadlines, linked tasks.
- Planner: day and month views, recurring events, travel buffers, sleep and meal windows, real free-time engine, conflict detection, tasks.
- Settings: features, appearance, availability, notification preferences, AI permissions, data export/erase, account.
- Idempotent domain event bus for cross-feature rules.
- Entitlement service and provisional pricing config.
- Supabase migration for Phase 1 with row-level security, plus local RLS tests.
- Jest unit tests (53), Playwright E2E journey (22 checks).
- Full documentation set in `docs/`.
