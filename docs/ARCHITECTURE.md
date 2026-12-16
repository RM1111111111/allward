# ALLWARD — Architecture

## Stack (decided)
| Layer | Choice | Why |
|---|---|---|
| App | **React Native 0.88 + Expo SDK 58**, TypeScript (strict) | One codebase for iOS and Android with native performance. Expo handles builds, updates and store submission (EAS) without needing Xcode or Android Studio locally. |
| Navigation | **Expo Router** (file-based, `src/app/`) | Every screen is a file, so the screen registry maps directly to routes, and deep links work for free. |
| State | **Zustand** with persistence | Small, fast, no boilerplate. Each domain has its own store. |
| Local storage | AsyncStorage (device) / localStorage (web) | **Local-first**: works offline with no account. When signed in, each store is backed up privately to Supabase (`src/services/backup.ts`); the phone stays the source of truth. |
| Backend (P1b+) | **Supabase** — Postgres, Auth, Storage, Edge Functions | Relational data with row-level security, auth with Apple/Google, file storage for documents, server functions for AI. A free tier is enough to develop on. |
| AI (P5) | Provider-independent service behind a Supabase Edge Function | API keys never reach the app; the provider can be swapped. |
| Subscriptions (P8) | **RevenueCat** + StoreKit / Google Play Billing | Handles trials, renewals, restores and cross-platform entitlements. Free until meaningful revenue. |
| Icons / type | lucide (1.6 px stroke), Inter | Thin, consistent icon family; refined, highly legible typeface. |
| Tests | Jest (jest-expo), Playwright web E2E, SQL RLS tests | See TEST_PLAN.md. |

## Folder structure
```
src/
  app/                    Expo Router routes — screens only, no business logic
    (tabs)/               home, track, planner, groups, ai  (floating tab bar)
    onboarding/  habits/  goals/  planner/  settings/  feature/[id]
  components/             Design system (see DESIGN_SYSTEM.md)
  theme/                  tokens, colour maths, theme builder, ThemeProvider
  features/
    registry/             ★ central feature registry
    dashboard/            widget registry, layout logic, widget views
    habits/ goals/ planner/   types.ts + logic.ts (pure) + feature components
    onboarding/ settings/ track/
  state/                  persisted Zustand stores, hydration, export/erase
  services/               events (domain bus), entitlements, auth boundary
  config/                 pricing and feature flags
  hooks/  utilities/      dates, ids
supabase/migrations/      SQL schema (source of truth for the cloud database)
supabase/tests/           RLS tests runnable on local Postgres
tests/                    Jest unit tests; tests/e2e browser journey
docs/                     all project documentation
```

**Layering rule:** `app/` (presentation) → `state/` (data access) → `features/*/logic.ts` (pure business logic). Logic files import no React and no storage, so they are fully unit-testable and can be reused unchanged on the server.

## Central feature registry
`src/features/registry/features.ts` declares each feature once: id, name, icon, colour, category, **status** (available/planned), roadmap phase, **tier**, route, whether AI may read it, whether it's **sensitive**, related features and full scope. Onboarding, Track, the planned-feature screen, feature settings, AI permissions, entitlements and the dashboard all read from it. Enabling a feature makes it appear everywhere with no per-screen code. When a planned feature ships: build its screens, set `status: 'available'`, point `route` at the new screen, and register its widgets.

## Dashboard widgets
`features/dashboard/widgets.ts`: each widget declares the feature it `requires` and the sizes it allows. The user's layout (order, size, visibility) is stored for **every** widget, even those whose feature is off, so disabling and re-enabling restores the dashboard exactly. `reconcileLayout` repairs stale or corrupted layouts after app updates.

## Interconnection — how features talk
Two mechanisms, used deliberately:

1. **Derive, don't increment.** Records are the single source of truth; numbers are calculated from them. Goal progress for a habit-linked goal = count of that habit's `done` completions since the goal started. Streaks, completion rates, free time and the dashboard are all derived. Editing or deleting a record therefore corrects every statistic automatically, and repeating an action can't double count. *Tested:* un-completing a habit drops the linked goal from 1/30 to 0/30 (E2E).
2. **Domain events for side effects** (`services/events.ts`). Stores emit typed events (`habit.completion.changed`, `habit.deleted`, `goal.completed`, `goal.deleted`, `task.completed`, `calendar.event.saved/deleted`, `features.changed`). Other features subscribe. Every event has an id, and the bus ignores an id it has already delivered (**idempotent**). A failing subscriber can never break the action that emitted the event. Live rules today:
   - habit deleted → linked goals are archived (kept, not deleted)
   - goal deleted → its tasks are unlinked (kept)
   - goal completed → emitted once per goal (stable id)

   Future rules (examples): `workout.completed` → linked habit/challenge/group metric; `exam.created` → calendar event + revision planner; `sports.training.saved` → availability recalculation + AI re-plan suggestion; `business.transaction.saved` → business P&L only (see below).

**Personal vs business money (P4):** a transaction belongs to exactly one ledger (`personal` or a `business_project_id`). Moving money from a business to yourself is recorded as a *transfer* that appears in both views but counts as income only in personal cash flow, never as extra business revenue. This prevents double counting.

## Availability engine (deterministic scheduling core)
`features/planner/logic.ts`: expands recurrence → occurrences, pads them with travel buffers, adds meal windows, subtracts everything from the waking window (sleep protected), drops gaps shorter than the minimum slot, excludes time already passed today, and reports conflicts. The Phase 5 AI scheduler may **only** place activities inside these computed free intervals, then explain its choices; proposals are re-validated against the engine before being shown. Covered by the student-athlete acceptance test.

## Theme system
`theme/theme.ts` builds semantic colours (`background, surface, text, accent, accentText, onAccent, accentSoft, track…`) from (mode, accent). Screens only use semantic tokens. `onAccent` picks black or white for ≥ 4.5:1 contrast; if an accent can't reach that with either, the accent is nudged just enough. `accentText` is adjusted for ≥ 3:1 on the background. Every theme change (mode, accent, reset) re-renders the whole app immediately.

## Persistence, sync and offline (P1b plan)
- Each store is versioned (`version: 1`) with a `merge` step that cleans unknown values, so app updates can migrate stored data safely.
- Client-generated **UUIDs** match the SQL primary keys, so local records upload without id remapping.
- Sync plan: per-table `updated_at` + a local outbox; last-write-wins per record (field-level merge only for preferences); completions keyed by (habit_id, day) so retries are idempotent. Local stores become the offline cache.

## Entitlements
`services/entitlements.ts` → `canAccess(featureId, entitlement)`. Screens never contain subscription logic. `ENFORCE_ENTITLEMENTS=false` during development (all unlocked). Real entitlement state will be written only by the server (RevenueCat webhook → `entitlements` table; clients have read-only access via RLS).

## Key decisions log
| Date | Decision | Reason |
|---|---|---|
| 2026-12-14 | Expo SDK 58 / RN 0.88 / Expo Router | Founder's preferred stack; current stable versions |
| 2026-12-14 | Local-first Phase 1; Supabase in P1b | Working app with no setup or cost; the schema is ready |
| 2026-12-14 | Zustand over Redux | Less code, same capability at this scale |
| 2026-12-14 | Derived statistics + idempotent event bus | Correctness under edits, deletes and retries |
| 2026-12-14 | Text HH:MM time inputs (for now) | Works on all platforms incl. web tests; native wheel pickers can replace `TimeField` without changing callers |
| 2026-12-14 | Removed template MIT LICENSE | ALLWARD is proprietary; the founder chooses the licence |
