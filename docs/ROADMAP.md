# ALLWARD — Roadmap

The order in which ALLWARD gets built. **Order ≠ importance.** Every feature stays on the roadmap. If a dependency forces a change in order, the reason is recorded below.

| Phase | Focus | Status |
|---|---|---|
| 0 | Technical preparation — stack, docs, registries, database plan, standards | ✅ Done |
| 1 | Core foundation — welcome, onboarding, feature selection, theme, dashboard, navigation, Track, settings, habits, goals, calendar | ✅ Done (local-first) |
| 1b | **Cloud accounts & sync** — Supabase project, auth (email + Apple + Google), sync of Phase 1 data, cloud account deletion | ⬜ Next — needs founder action (Supabase project) |
| 2 | Productivity & education — routines, study timer, subjects, assignments, grades, exams, timetable builder, week grid, focus, journal, basic analytics | ⬜ |
| 3 | Gym, nutrition (manual), sports, recovery, sleep, athlete profiles, availability by training load | ⬜ |
| 4 | Finances & business | ⬜ |
| 5 | AI — service layer, documents, quizzes, exams, flashcards, food recognition, intelligent and athlete scheduling, proposal approval, weekly reports | ⬜ |
| 6 | Social — groups, invitations, permissions, shared goals, accountability, challenges, leaderboards, chat, moderation | ⬜ |
| 7 | Advanced personalisation & integrations — custom trackers, templates, native notifications, home-screen widgets, calendar and health integrations, wearables, app blocking | ⬜ |
| 8 | Commercial launch — subscriptions (RevenueCat), payment testing, performance, security and privacy review, accessibility, beta, TestFlight, Play testing, store listings, submission, monitoring | ⬜ |

## Changes to the original sequence (and why)
1. **Phase 1b added (cloud accounts).** Phase 1 was built local-first so it works without paid services or setup. Groups (P6), cross-device sync and server-side AI (P5) all need real accounts, so accounts move earlier than the launch phase. Data models already use UUIDs and match the SQL schema, so sync is additive.
2. **The availability engine was built in Phase 1** (originally implied in P3/P5). It is deterministic logic with no dependencies, and it's the base the AI scheduler must use, so building it early lets the Planner show *real* free time now.
3. **Basic analytics** comes in Phase 2 with study, because study statistics need the same charting and aggregation.

## Immediate next steps
1. Founder: connect GitHub and create a Supabase project (see README → Founder actions).
2. Phase 1b: auth + sync.
3. Phase 2 begins with **Study** (primary audience), then Focus, Journal, the timetable builder and the week grid.
