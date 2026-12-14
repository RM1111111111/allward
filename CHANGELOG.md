# Changelog

## [Unreleased]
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
