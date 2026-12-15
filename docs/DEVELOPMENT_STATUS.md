# ALLWARD — Development Status
_Last updated: 2026-12-14 · Milestone: **Every feature that can work without outside services is built (local-first)**_

There are four levels of done, kept separate: **Designed** (in the docs) → **Implemented** (real screen and data) → **Integrated** (connected to other features or services) → **Tested** (automated checks pass).

## Completed
- **Phase 0:** Expo SDK 58 + TypeScript project; architecture; central feature registry (all 18 features); screen registry (152 screens); database masterplan; design system; full documentation set; test tooling.
- **Phase 1:** welcome, sign-in UI, 3-step onboarding (name → choose features → appearance), floating 5-tab navigation, personalised Home with 7 real-data widgets, dashboard editor (show/hide, reorder, resize, reset), Track library with search, honest planned-feature screens, a full habit tracker, a full goal tracker, a calendar/planner with a free-time engine, tasks, and settings (features, appearance, availability, notifications prefs, AI permissions, data export/erase, account).
- **Feature batches 1–4 (local-first, Dec 2026):** Study (subjects, timer, sessions, assessments & grades, exam countdowns, flashcards with spaced repetition), Focus, Journal, Gym (47-exercise library, routines, live workout logger, rest timer, PRs), Sleep, Recovery (check-ins, readiness, injuries), Sports (sessions with RPE, training load, fixtures → Planner), Nutrition (manual logging, macros, water, saved foods), Money (transactions, categories, budgets, savings goals, recurring payments), Business (projects, profit, milestones, work timer), Custom trackers, Challenges, Templates and Analytics. 17 of 18 selectable features are now usable (AI Study Tools waits for the AI service); 19 dashboard widgets.
- **Backend schema:** Phase 1 tables with row-level security, ownership triggers and a sign-up trigger, tested on PostgreSQL 16.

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
| Database RLS | ✅ (SQL) | not connected to the app yet | SQL tests |
| Study, Focus, Journal | ✅ | Home widgets, Track, Analytics | E2E + unit |
| Gym, Sleep, Recovery, Sports, Nutrition | ✅ | Recovery uses Sleep; Sports fixtures → Planner; widgets; Analytics | E2E + unit |
| Money, Business | ✅ | widgets, Analytics, budget templates | E2E + unit |
| Gym exercise guides (47) + muscle map, progress photos + compare | ✅ | workout logger info sheet; photos private on device; export includes details but not images | E2E + unit |
| Custom trackers, Challenges, Templates, Analytics | ✅ | templates create habits/routines/budgets/trackers/challenges; analytics reads every enabled feature | E2E + unit |

## Prototype-only / partial (clearly labelled in the app)
- **Sign-in / create account:** form and validation work; it shows "Cloud accounts are not connected yet". Users continue on the device.
- **Reminders and notification settings:** saved, not delivered (Phase 7).
- **Groups and AI tabs:** status screens with real privacy controls; the features arrive in Phases 6 and 5.
- **AI Study Tools** (the one remaining planned feature) and the **Groups** and **AI** tabs need a server and an AI provider. They show what they'll include and when.
- Each built feature lists its not-yet-built parts in a "Coming later" box (e.g. barcode scanning, bank connections, health-app sync, group challenges).
- **New feature data is not in the cloud schema yet.** Phase 1b will add tables (with RLS) for it before sync.
- **Subscription:** plan display only; no purchases; everything unlocked in development.

## Known limitations
- **Integrations (AI, food photo scanning, wearables, banks):** planned only. See `INTEGRATIONS_PLAN.md` for how each would connect and what the founder needs to set up.
- **Progress photos in the browser preview** are compressed and capped at about 3.5 MB in total, because browser storage is small. The installed app stores full-quality files in its private folder. Camera capture is native only.
- **Exercise demo videos** need a licensed video library (not started).
- **Not yet run on a physical iPhone/Android.** It was verified in the web build at phone size. It only uses modules that Expo Go includes, so it should run there (founder to confirm).
- Time inputs are typed HH:MM (native wheel pickers come later).
- `npx expo lint` hasn't been run: the project has no ESLint config yet, and the automatic setup needs Expo's servers, which this build environment can't reach. Typecheck, 141 unit tests and 98 browser checks (75 feature + 23 journey) are the current gates.
- Editing a recurring event changes the whole series (single-occurrence edits come in Phase 2).
- Widget reordering uses up/down arrows; drag-and-drop comes later.
- `expo-doctor` couldn't run in the build environment (no access to Expo's servers). Dependency versions were taken from SDK 58's bundled compatibility list.
- The 35-section Master Specification and the design images weren't available, so this milestone follows the Master Development Plan only.

## Next priority
1. **Founder testing on iPhone** using the preview link, then a list of changes.
2. **Phase 1b: cloud accounts and sync** (Supabase auth, Apple/Google sign-in, sync, cloud account deletion). It unlocks Groups, AI and multi-device use. The database schema needs extending for the batch 1–4 features first.
3. **Phase 5: ALLWARD AI and AI Study Tools** (server-side only; keys never in the app).
4. **Native notifications** (reminders already saved) and native time pickers.

## App store preparation (Dec 2026)
- ✅ App icon set (first version, `scripts/make-icons.js`), `eas.json` build profiles, iOS export-compliance flag, iPhone-only first release.
- ✅ Drafts: `docs/APP_STORE_RELEASE.md` (step-by-step), `docs/legal/PRIVACY_POLICY_DRAFT.md` (needs legal review), `docs/STORE_LISTING.md`.
- ✅ Expo project `@rm3/allward` linked to GitHub. First Android preview build (APK, v0.1.0 build 1) FINISHED on 2026-12-14 — not yet confirmed on a real phone.
- Not yet run: iOS build (needs Apple Developer account).

## Founder actions required
- [x] GitHub connected; code pushed to `RM1111111111/allward`.
- [ ] **Try the app on your iPhone** with the preview link (Safari → Share → Add to Home Screen) and tell me what feels wrong.
- [ ] **Add the 35-section Master Specification** and the **two design reference images** to `docs/` (or paste them in chat).
- [ ] **Create a free Supabase project** (supabase.com) when you're ready for Phase 1b, and share the project URL and anon key. These are public values; never share the service-role key in chat.
- [ ] Later: Apple Developer Program (US$99/yr) and Google Play Console (US$25 one-off) accounts, needed for TestFlight and Play testing; an Expo (EAS) account (free tier is fine).
- [ ] Before launch: trademark and domain checks for "ALLWARD", and privacy/legal advice (see SECURITY.md).

## Decisions needing your input
1. **Minimum age** for ALLWARD, and whether under-16s can use Groups. This affects onboarding, Groups and legal requirements.
2. **Free-tier limits.** Proposed: 3 active goals on Free. Confirm, or change.
