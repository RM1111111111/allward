# ALLWARD — Development Status
_Last updated: 2026-12-14 · Milestone: **Phase 0 + Phase 1 complete (local-first)**_

There are four levels of done, kept separate: **Designed** (in the docs) → **Implemented** (real screen and data) → **Integrated** (connected to other features or services) → **Tested** (automated checks pass).

## Completed
- **Phase 0:** Expo SDK 58 + TypeScript project; architecture; central feature registry (all 18 features); screen registry (154 screens); database masterplan; design system; full documentation set; test tooling.
- **Phase 1:** welcome, sign-in UI, 3-step onboarding (name → choose features → appearance), floating 5-tab navigation, personalised Home with 7 real-data widgets, dashboard editor (show/hide, reorder, resize, reset), Track library with search, honest planned-feature screens, a full habit tracker, a full goal tracker, a calendar/planner with a free-time engine, tasks, and settings (features, appearance, availability, notifications prefs, AI permissions, data export/erase, account).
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

## Prototype-only / partial (clearly labelled in the app)
- **Sign-in / create account:** form and validation work; it shows "Cloud accounts are not connected yet". Users continue on the device.
- **Reminders and notification settings:** saved, not delivered (Phase 7).
- **Groups and AI tabs:** status screens with real privacy controls; the features arrive in Phases 6 and 5.
- **15 planned features** (Study, Gym, Nutrition, …) can be selected and show what they'll include; their sections aren't built.
- **Subscription:** plan display only; no purchases; everything unlocked in development.

## Known limitations
- **Not yet run on a physical iPhone/Android.** It was verified in the web build at phone size. It only uses modules that Expo Go includes, so it should run there (founder to confirm).
- Time inputs are typed HH:MM (native wheel pickers come later).
- Editing a recurring event changes the whole series (single-occurrence edits come in Phase 2).
- Widget reordering uses up/down arrows; drag-and-drop comes later.
- `expo-doctor` couldn't run in the build environment (no access to Expo's servers). Dependency versions were taken from SDK 58's bundled compatibility list.
- The 35-section Master Specification and the design images weren't available, so this milestone follows the Master Development Plan only.

## Next priority
1. **Phase 1b: cloud accounts and sync** (Supabase auth, Apple/Google sign-in, sync, cloud account deletion). It unlocks Groups, AI and multi-device use.
2. **Phase 2, starting with Study** (timer that survives backgrounding, subjects, assignments, exams → calendar, revision planning) — the core of the primary audience.

## App store preparation (Dec 2026)
- ✅ App icon set (first version, `scripts/make-icons.js`), `eas.json` build profiles, iOS export-compliance flag, iPhone-only first release.
- ✅ Drafts: `docs/APP_STORE_RELEASE.md` (step-by-step), `docs/legal/PRIVACY_POLICY_DRAFT.md` (needs legal review), `docs/STORE_LISTING.md`.
- ✅ Expo project `@rm3/allward` linked to GitHub. First Android preview build (APK, v0.1.0 build 1) FINISHED on 2026-12-14 — not yet confirmed on a real phone.
- Not yet run: iOS build (needs Apple Developer account).

## Founder actions required
- [ ] **Connect GitHub** to this workspace (claude.ai → Settings → Connectors → GitHub) and create an empty private repo (e.g. `allward-app`), so the code can be pushed and isn't lost when this session ends. Until then, use the downloadable archive.
- [ ] **Try the app on your phone** with Expo Go (README → "Run it on your phone") and tell me what feels wrong.
- [ ] **Add the 35-section Master Specification** and the **two design reference images** to `docs/` (or paste them in chat).
- [ ] **Create a free Supabase project** (supabase.com) when you're ready for Phase 1b, and share the project URL and anon key. These are public values; never share the service-role key in chat.
- [ ] Later: Apple Developer Program (US$99/yr) and Google Play Console (US$25 one-off) accounts, needed for TestFlight and Play testing; an Expo (EAS) account (free tier is fine).
- [ ] Before launch: trademark and domain checks for "ALLWARD", and privacy/legal advice (see SECURITY.md).

## Decisions needing your input
1. **Minimum age** for ALLWARD, and whether under-16s can use Groups. This affects onboarding, Groups and legal requirements.
2. **Free-tier limits.** Proposed: 3 active goals on Free. Confirm, or change.
