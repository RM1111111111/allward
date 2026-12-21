# ALLWARD — Development Status
_Last updated: 2026-12-19 · Milestone: **Apple Health / Health Connect (read-only)**_

There are four levels of done, kept separate: **Designed** (in the docs) → **Implemented** (real screen and data) → **Integrated** (connected to other features or services) → **Tested** (automated checks pass).

## Completed
- **Apple Health / Health Connect (Dec 2026):** read-only connection on iPhone (Apple Health, via `@kingstinct/react-native-healthkit`) and Android (Health Connect, via `react-native-health-connect`). Settings → Connections → Apple Health / Health Connect: what is read, Connect (the phone's own permission screen), Sync now, counts, permissions, Disconnect (keeps what was read) and Delete. Reads the last 30 days of sleep, resting heart rate, HRV, steps and workouts; syncs when the app opens, at most once an hour; keeps 90 days. Sleep: phone nights fill in mornings the person didn't log (their own log always wins), labelled "from Apple Health", with time asleep; averages, debt, readiness, widgets and analytics use them. Recovery: resting heart rate and HRV against the person's own 28-day normal (needs a week of readings; plain wording, no diagnosis), 7-day steps and recent workouts. Overlapping watch + phone sleep is merged, not double counted. **Privacy:** health data stays on the phone — never in cloud backup, never sent to ALLWARD AI; included in Export my data and removed by Erase. **Not yet run on a real phone** (needs a development build).
- **Phase 0:** Expo SDK 58 + TypeScript project; architecture; central feature registry (all 18 features); screen registry (152 screens); database masterplan; design system; full documentation set; test tooling.
- **Phase 1:** welcome, sign-in UI, 3-step onboarding (name → choose features → appearance), floating 5-tab navigation, personalised Home with 7 real-data widgets, dashboard editor (show/hide, reorder, resize, reset), Track library with search, honest planned-feature screens, a full habit tracker, a full goal tracker, a calendar/planner with a free-time engine, tasks, and settings (features, appearance, availability, notifications prefs, AI permissions, data export/erase, account).
- **Feature batches 1–4 (local-first, Dec 2026):** Study (subjects, timer, sessions, assessments & grades, exam countdowns, flashcards with spaced repetition), Focus, Journal, Gym (47-exercise library, routines, live workout logger, rest timer, PRs), Sleep, Recovery (check-ins, readiness, injuries), Sports (sessions with RPE, training load, fixtures → Planner), Nutrition (manual logging, macros, water, saved foods), Money (transactions, categories, budgets, savings goals, recurring payments), Business (projects, profit, milestones, work timer), Custom trackers, Challenges, Templates and Analytics. 17 of 18 selectable features are now usable (AI Study Tools waits for the AI service); 19 dashboard widgets.
- **Backend schema:** Phase 1 tables with row-level security, ownership triggers and a sign-up trigger, tested on PostgreSQL 16.
- **ALLWARD AI (Dec 2026):** a chat in the AI tab, answered by Claude Haiku 5.5 through the `ai-chat` Supabase Edge Function. The AI key lives only in Supabase secrets. People see how it works and turn it on first; it needs an account. With each message the phone sends a short summary of only the features allowed in AI permissions (names, dates, totals; never notes, journal or photos). Daily allowance per plan, counted on the server (free 10, trial/premium 100, changeable in the `ai_plan_limits` table); failed or refused replies don't use a message. Chats stay on the phone (not backed up); New chat, Delete chat and Turn off AI. Safety rules in the system prompt (no diagnosis, no crash diets, general money information only, Lifeline/Kids Helpline/000 for crises). **Live:** migrations `ai_usage` and `ai_quota_invoker` applied and `ai-chat` deployed. **Key added (19 Dec)** and checked end to end against the live server.
- **Working reminders (Dec 2026):** real phone notifications, created on the phone (nothing goes through a server). Habit reminders (skipped once done, rested or the weekly target is met), event reminders (5 min to 2 hours before, counting travel time), one daily summary of tasks due, goal deadlines (3 days before and on the day), assessments (day before and on the day), matches (2 hours before), workout days, a bedtime wind-down reminder, opt-in bill reminders (amounts never shown), and focus/break/gym-rest timer endings. Quiet hours, per-category switches, a daily reminder time, a live "Coming up" list, a test notification, and the permission prompt shown the first time a reminder is set. Tapping a notification opens the right screen.
- **Accounts & cloud backup (Dec 2026):** live Supabase project (Sydney) with 3 migrations applied, exact API permissions, a private `backups` table and a `delete-account` server function. In the app: create account / sign in (email + password, email confirmation), automatic backup (about 15 s after a change and when the app goes to the background), Back up now, restore, a "which data do you want to keep?" screen for a second phone, sign out, and in-app account deletion. Progress photos stay on the phone.

## Working and tested
| Capability | Implemented | Integrated | Tested |
|---|---|---|---|
| Onboarding builds a personalised app | ✅ | registry → Home/Track/settings | E2E |
| Theme: dark/light/system, accent presets + hex, auto-contrast, persistence | ✅ | whole app | E2E + unit |
| Dashboard customisation | ✅ | feature toggles | E2E + unit |
| Feature on/off without data loss | ✅ | all screens | E2E |
| Habits: frequencies, streaks, rest days, back-fill, heatmap, archive, delete | ✅ | goals, Home | E2E + unit |
| Goals: milestones / numeric log / habit-linked, deadlines, tasks | ✅ | habits, planner, Home | E2E + unit |
| Planner: recurring events, buffers, sleep & meals, free time, conflicts, tasks | ✅ | Home, goals | E2E + unit |
| Data export & erase | ✅ | all stores | manual (web) |
| Entitlement logic | ✅ | not enforced yet (dev) | unit |
| Database RLS + exact API permissions | ✅ live on Supabase | app accounts and backup | SQL tests + Supabase security advisor (clean) |
| Phone reminders (local notifications) | ✅ | habits, planner, goals, study, gym, sports, sleep, finances, focus; quiet hours; tap opens the screen | unit (planner + scheduling with a simulated phone) + E2E (25 checks) |
| ALLWARD AI chat (Claude Haiku 5.5 via `ai-chat`) | ✅ | allowed-feature summaries from 15 features; daily allowance by plan; account required | unit (server rules, privacy of summaries, service) + E2E (fake server, 29 checks) + SQL (limits) — not yet called with a real key |
| Apple Health / Health Connect (read-only) | ✅ | Sleep (fills in nights), Recovery (resting HR, HRV, steps, workouts), widgets, Analytics; device-only | unit (25: sleep merging, baselines, sync window, connect/permission/failure paths with a fake phone, privacy) + E2E (17 checks, web) + generated native config checked — **not yet run on a phone** |
| Accounts & cloud backup | ✅ | every data store except progress photos; delete-account function | E2E (fake server, 26 checks) + unit + SQL |
| Study, Focus, Journal | ✅ | Home widgets, Track, Analytics | E2E + unit |
| Gym, Sleep, Recovery, Sports, Nutrition | ✅ | Recovery uses Sleep; Sports fixtures → Planner; widgets; Analytics | E2E + unit |
| Money, Business | ✅ | widgets, Analytics, budget templates | E2E + unit |
| Gym exercise guides (47) + muscle map, 3D demonstrations, progress photos + compare | ✅ / 🟡 | new true-3D demonstration system (`src/features/gym/anim/`, see `docs/EXERCISE_ANIMATION.md`): realistic muscular figure (MakeHuman CC0), full-body solver with no stretching, hands locked to equipment, contacts and joint limits, central exercise asset registry. **Seventeen exercises verified:** bench press (refined: matte grey anatomical figure, natural three-joint finger grip, forearm twist, emerald soft-edged highlights on anatomical regions, studio lighting, automatic unobstructed camera per angle with drag to turn, play/pause, restart, 0.5×/1×/1.5×, phase progress bar with seeking, loop, muscle toggle, full screen), plus glute bridge, single-leg box squat (new library exercise), dumbbell curl, barbell back squat, push-up, conventional deadlift, standing overhead press, one-arm dumbbell row, dumbbell lateral raise, Romanian deadlift, Bulgarian split squat, pull-up, barbell bent-over row, barbell hip thrust, lat pulldown and 45° leg press, each with its own authored movement, balance and contact fitting, equipment (mat, plyo box, hex dumbbells, squat stands with safety arms, plain flat bench, pull-up station, cross bench with bar pad, lat pulldown machine with a moving stack, 45° leg press with a moving sled) and camera; every exercise has an audit class in the registry (17 verified, 38 missing animation); worked muscles show through the shorts, a shade deeper (so the glutes are visible); one-sided clips highlight only the working side. The other 38 exercises show "3D demonstration in production" until each clip passes its checks. Muscle pictures on every exercise (library, picker, routines, workouts); workout logger info sheet; photos private on device; export includes details but not images | E2E + unit (19 animation + 9 camera checks; 14 + 14 + 14 + 16 checks for the second batch; 17 + 18 + 16 + 21 for the third; 18 + 19 + 20 + 19 for the fourth; 20 + 18 + 18 + 18 for the refinement's priority clips) |
| Custom trackers, Challenges, Templates, Analytics | ✅ | templates create habits/routines/budgets/trackers/challenges; analytics reads every enabled feature | E2E + unit |

## Prototype-only / partial (clearly labelled in the app)
- **Apple Health / Health Connect need a development build** (not Expo Go) and haven't been tried on a phone yet. In the browser preview, Settings explains it works in the phone app. Apple doesn't tell apps which data types were allowed, so the screen explains where to check if nothing appears. Readiness doesn't use heart rate or HRV yet (labelled "Coming later"). Health data isn't sent to ALLWARD AI (founder decision before that changes). Background sync (while the app is closed) isn't on.
- **Sign-in in the browser preview link:** the preview can't reach the server, so it says so and offers "Continue on this device". Sign-in works in the phone app.
- **Password reset, Apple and Google sign-in:** not built yet (next account follow-ups).
- **Sign-up emails:** Supabase's built-in email sender only delivers to the project team's own addresses. Custom email sending (e.g. Resend) is needed before beta testers can sign up. The confirmation link opens Supabase's default page; the account is still confirmed.
- **Reminders in the browser preview:** browsers can't schedule notifications, so the preview shows what the phone app would send (Settings → Notifications → Coming up) and says so.
- **Reminder timing:** the app schedules the next 14 days (at most 60, the nearest first — iPhones hold 64) and refreshes whenever data changes or the app opens. If the app isn't opened for two weeks, reminders pause until it is. Android may deliver a few minutes late to save battery (exact alarms need an extra permission we haven't asked for).
- **Tracker reminders** aren't built yet.
- **Groups tab:** status screen with real privacy controls; the feature arrives in Phase 6.
- **ALLWARD AI is chat only for now.** It can suggest but can't add or change anything in the app (one-tap "add to calendar" proposals, quizzes and flashcards from notes, practice exams, weekly AI report and food-photo estimates come later). It reads summaries, not every record, and can't see Education documents or Analytics yet (labelled "Not read yet" in AI permissions).
- **ALLWARD AI in the browser preview:** the preview can't reach the server, so it shows the intro and says the chat works in the phone app.
- **AI Study Tools** (the one remaining planned feature) needs document uploads and the AI study features. It shows what it'll include and when.
- Each built feature lists its not-yet-built parts in a "Coming later" box (e.g. barcode scanning, bank connections, readiness from heart rate, group challenges).
- **Backup, not live sync:** each feature's data is backed up as a whole private document. Using two phones at the same time isn't merged; the second phone chooses which copy to keep. Per-record sync (and the per-feature tables) comes later, before Groups.
- **Subscription:** plan display only; no purchases; everything unlocked in development.

## Known limitations
- **Integrations (food photo scanning, WHOOP/Fitbit/Garmin direct, banks):** planned only. ALLWARD AI and Apple Health / Health Connect are connected. See `INTEGRATIONS_PLAN.md` for how each would connect and what the founder needs to set up.
- **Progress photos in the browser preview** are compressed and capped at about 3.5 MB in total, because browser storage is small. The installed app stores full-quality files in its private folder. Camera capture is native only.
- **Exercise demonstrations:** real-time 3D clips from our own rigged figure (no video library needed). Bench press, glute bridge, single-leg box squat, dumbbell curl, back squat, push-up, deadlift, overhead press, one-arm dumbbell row, lateral raise, Romanian deadlift, Bulgarian split squat, pull-up, barbell row, hip thrust, lat pulldown and leg press verified; the other 38 are being rebuilt one at a time to the same checks (next batch to be chosen with the founder). A female figure isn't built yet.
- **Not yet run on a physical iPhone/Android.** It was verified in the web build at phone size. Apple Health and Health Connect are native code, so the phone app now needs a **development build** (EAS) rather than Expo Go.
- Time inputs are typed HH:MM (native wheel pickers come later).
- `npx expo lint` hasn't been run: the project has no ESLint config yet, and the automatic setup needs Expo's servers, which this build environment can't reach. Typecheck, 311 unit tests, 210 browser checks (90 feature + 23 journey + 26 accounts + 25 reminders + 29 AI + 17 health) and the SQL privacy tests are the current gates.
- Editing a recurring event changes the whole series (single-occurrence edits come in Phase 2).
- Widget reordering uses up/down arrows; drag-and-drop comes later.
- `expo-doctor` couldn't run in the build environment (no access to Expo's servers). Dependency versions were taken from SDK 58's bundled compatibility list.
- The 35-section Master Specification and the design images weren't available, so this milestone follows the Master Development Plan only.

## Next priority
Agreed order (Dec 2026): ~~1. accounts & backup~~ ✅ → ~~2. working reminders~~ ✅ → ~~3. ALLWARD AI on Claude Haiku 5.5~~ ✅ → ~~4. Apple Health / Health Connect~~ ✅ (phone test pending) → **5. design polish** (pass 1 done 19 Dec: readiness consistency, Home layout, labels, press feedback; gym exercise pictures and animated exercise demos done, demo figures redrawn, then redrawn in 3D from a three-quarter angle, restyled white and green, then replaced by a realistic 3D human, then rebuilt as a true-3D animation system with the bench press verified first, 20 Dec, then refined to the commercial standard (character, grip, camera, lighting, highlighting, playback), 20 Dec; then the next four clips (glute bridge, single-leg box squat, dumbbell curl, back squat) built and verified, 20 Dec; then four more (push-up, deadlift, overhead press, one-arm dumbbell row), 20 Dec; then four more (lateral raise, Romanian deadlift, Bulgarian split squat, pull-up), 20 Dec; then the refinement brief: audit, anatomical highlighting off clothing, lighting, audit registry, and the last priority clips (barbell row, hip thrust, lat pulldown, leg press), 20–21 Dec. Phone check pending) → 6. beta testers (moved by the founder on 19 Dec 2026: do this just before launch) → 7. launch.

Health follow-ups: first development build and a real-phone test (iPhone needs the Apple Developer account); Health Connect declaration in the Play Console before Play release; show the privacy policy when Health Connect's "privacy policy" link opens the app; readiness that uses heart rate and HRV; founder decision on whether health summaries may go to ALLWARD AI; WHOOP direct connection.

Reminder follow-ups: tracker reminders, "Done" / "Snooze" buttons on the notification itself, home-screen badge.

AI follow-ups: ✅ `ANTHROPIC_API_KEY` added and checked live on 19 Dec (a real reply from a temporary test account, counted 1 of 10, then the account deleted); founder sets a monthly spend limit in the Anthropic Console; a real-phone test; founder decisions on the daily allowances and minimum age; "add to calendar" proposals you approve; study tools from documents; weekly AI report.

Account follow-ups: password reset, Apple and Google sign-in, custom sign-up email (SMTP), Site URL / confirmation page.

## App store preparation (Dec 2026)
- ✅ App icon set (first version, `scripts/make-icons.js`), `eas.json` build profiles, iOS export-compliance flag, iPhone-only first release.
- ✅ Drafts: `docs/APP_STORE_RELEASE.md` (step-by-step), `docs/legal/PRIVACY_POLICY_DRAFT.md` (needs legal review), `docs/STORE_LISTING.md`.
- ✅ Expo project `@rm3/allward` linked to GitHub. First Android preview build (APK, v0.1.0 build 1) FINISHED on 2026-12-14 — not yet confirmed on a real phone.
- Not yet run: iOS build (needs Apple Developer account).

## Founder actions required
- [x] GitHub connected; code pushed to `RM1111111111/allward`.
- [ ] **Try the app on your iPhone** with the preview link (Safari → Share → Add to Home Screen) and tell me what feels wrong.
- [ ] **Add the 35-section Master Specification** and the **two design reference images** to `docs/` (or paste them in chat).
- [x] Supabase project "Allward" created (Sydney) and connected.
- [ ] **Try reminders on your phone** (Expo Go works): add a habit with a reminder a few minutes from now, allow notifications when asked, then lock the phone. Also try Settings → Notifications → Send a test notification.
- [ ] **Try creating an account in the phone app** with your own email (Expo Go). Other people's emails won't get the confirmation email until custom email sending is set up.
- [ ] Before beta: set up custom email sending (e.g. a free Resend account) and the Site URL in Supabase → Authentication.
- [ ] Later: Apple Developer Program (US$99/yr) and Google Play Console (US$25 one-off) accounts, needed for TestFlight and Play testing; an Expo (EAS) account (free tier is fine).
- [ ] Before launch: trademark and domain checks for "ALLWARD", and privacy/legal advice (see SECURITY.md).

## Decisions needing your input
1. **Minimum age** for ALLWARD, and whether under-16s can use Groups. This affects onboarding, Groups and legal requirements.
2. **Free-tier limits.** Proposed: 3 active goals on Free. Confirm, or change.
