# ALLWARD — Roadmap

The order in which ALLWARD gets built. **Order ≠ importance.** Every feature stays on the roadmap. If a dependency forces a change in order, the reason is recorded below.

| Phase | Focus | Status |
|---|---|---|
| 0 | Technical preparation — stack, docs, registries, database plan, standards | ✅ Done |
| 1 | Core foundation — welcome, onboarding, feature selection, theme, dashboard, navigation, Track, settings, habits, goals, calendar | ✅ Done (local-first) |
| 1b | **Cloud accounts & sync** — Supabase project, auth (email + Apple + Google), sync of Phase 1 data, cloud account deletion | ⬜ Next — needs founder action (Supabase project) |
| 2 | Productivity & education — routines, study timer, subjects, assignments, grades, exams, timetable builder, week grid, focus, journal, basic analytics | 🟡 Mostly done (local). Still to do: timetable builder, week grid |
| 3 | Gym, nutrition (manual), sports, recovery, sleep, athlete profiles, availability by training load | 🟡 Mostly done (local). Still to do: athlete profiles, availability by training load |
| 4 | Finances & business | ✅ Done (local; bank connections later) |
| 5 | AI — service layer, documents, quizzes, exams, flashcards, food recognition, intelligent and athlete scheduling, proposal approval, weekly reports | 🟡 chat, suggestions you approve, study tools (notes/PDF/photo → summary, quiz, flashcards, exam, marking), weekly review and food photo estimates done (Dec 2026 – Jan 2027); first live test on a real account, athlete-specific scheduling and DOCX to come |
| 6 | Social — groups, invitations, permissions, shared goals, accountability, challenges, leaderboards, chat, moderation | ✅ core built Jan 2027 (groups, codes, roles, sharing, goals, leaderboard, chat, report/block/mute/remove). Still to come: shared files, group challenges, message notifications |
| 7 | Advanced personalisation & integrations — custom trackers, templates, native notifications, home-screen widgets, calendar and health integrations, wearables, app blocking | 🟡 Custom trackers, templates, phone reminders (local notifications) and Apple Health / Health Connect (read-only) done; calendar sync, WHOOP and other wearables, widgets and app blocking still to come |
| 8 | Commercial launch — subscriptions (RevenueCat), payment testing, performance, security and privacy review, accessibility, beta, TestFlight, Play testing, store listings, submission, monitoring | ⬜ |

## Changes to the original sequence (and why)
1. **Phase 1b added (cloud accounts).** Phase 1 was built local-first so it works without paid services or setup. Groups (P6), cross-device sync and server-side AI (P5) all need real accounts, so accounts move earlier than the launch phase. Data models already use UUIDs and match the SQL schema, so sync is additive.
2. **The availability engine was built in Phase 1** (originally implied in P3/P5). It is deterministic logic with no dependencies, and it's the base the AI scheduler must use, so building it early lets the Planner show *real* free time now.
3. **Basic analytics** comes in Phase 2 with study, because study statistics need the same charting and aggregation.

4. **Local-first features were built ahead of Phase 1b (Dec 2026).** The founder asked for every feature that could be built without outside services. Features from Phases 2, 3, 4, 6 (personal challenges) and 7 (trackers, templates) were built on the device. Everything needing a server, AI provider or platform integration stays in its original phase.

## Immediate next steps
1. Founder: test on iPhone via the preview link, and send changes.
2. Founder: create a Supabase project when ready (see DEVELOPMENT_STATUS → Founder actions).
3. Phase 1b: auth + sync, including tables for the batch 1–4 features.
4. Phase 5: ALLWARD AI and AI Study Tools.
