# ALLWARD — Database Masterplan

Cloud database: **Supabase PostgreSQL**. Schema changes are made **only** through migrations in `supabase/migrations/`, never by hand in the dashboard.

## Universal rules
- Every user-owned row has `user_id → auth.users(id) on delete cascade`. **Deleting an account deletes all of that user's data.**
- **Row-level security on every table.** The default policy is owner-only (`user_id = auth.uid()`).
- Child rows are checked against their parent's owner by a trigger (`assert_same_owner`), so a client can't attach data to someone else's record even if it forges `user_id`.
- Validation lives in the database too (lengths, ranges, enums, `end > start`, `deadline ≥ start`).
- Server-only tables (entitlements, usage, moderation) are read-only to clients.
- Sharing (P6) uses explicit **share grants** (user × group × metric). Group admins never get blanket access to members' records.
- Sensitive categories (finances, journal, nutrition, body measurements, documents, health/recovery) are never readable through group or AI paths unless the user grants that specific category.

## Implemented — migration `20261214000000_foundation.sql` ✅ (tested on PostgreSQL 16)
| Table | Purpose | Key constraints |
|---|---|---|
| `profiles` | display name, optional birth year, timezone | PK = auth user id |
| `user_preferences` | enabled features, appearance, dashboard, AI permissions, schedule, notifications (JSON documents) | 1 row per user |
| `entitlements` | plan, expiry, trial used, source | **client read-only** |
| `habits` | habit definitions | frequency JSON type check, colour hex check |
| `habit_completions` | one row per habit per day (`done`/`rest`) | **PK (habit_id, day) → idempotent** |
| `goals` | goals with measure type (milestones / numeric / habit) | type-specific field checks, deadline ≥ start |
| `goal_milestones` | milestones | owner check vs goal |
| `goal_entries` | numeric progress log (source of truth) | amount ≠ 0 |
| `calendar_events` | events incl. recurrence, buffers, fixed/flexible, source | end > start, buffers 0–240 |
| `tasks` | tasks with due date, priority, goal link, estimate | owner check vs goal |

A sign-up trigger creates the profile, preferences and a free entitlement row.

## Implemented — migrations `20261216000000_accounts_backup.sql`, `20261216000100_lock_platform_helper.sql` ✅ (live, Dec 2026)
| Table | Purpose | Key constraints |
|---|---|---|
| `backups` | one private JSON document per user per app store (habits, gym, money, …) | PK (user_id, store) · store must be one of 17 known stores (progress photos are never accepted) · JSON object only · ≤ 4 MB per store · owner-only RLS |

API permissions are explicit: signed-out requests (`anon`) have none; signed-in users get only what each table needs (`entitlements` read-only, `profiles` read/update, `user_preferences` no delete). Trigger functions can't be called through the API. Account deletion runs in the `delete-account` Edge Function and cascades to every table.

## Planned entities by phase
(Logical entities. They will be normalised sensibly rather than given one table each where that isn't needed.)

**P2 Productivity & education:** `routines`, `routine_items` · `subjects` · `study_sessions` (start, end, subject, source = timer/manual, interrupted flag) · `assignments` · `assessments` (exam date → calendar event via `source_ref`) · `grades` · `focus_sessions` · `journal_entries` (sensitive) · `journal_prompts` · `event_exceptions` (single-occurrence edits)

**P3 Fitness, sport, recovery:** `exercises` (global library + user custom, `owner_id` nullable) · `workout_routines`, `routine_exercises` · `workout_sessions`, `workout_sets` (weight, reps, RPE, set type) · `personal_records` (derived view/materialised) · `body_measurements` (sensitive) · `foods` (global + custom), `recipes`, `recipe_items`, `food_entries` (with `is_estimate`, `source`), `nutrition_goals`, `hydration_entries` · `sports`, `athlete_profiles`, `teams`, `training_sessions` (intensity, load), `matches`, `performance_records` · `recovery_entries`, `injuries`, `rehab_logs` (sensitive) · `sleep_entries`

**P4 Money:** `ledgers` (personal or business project) · `categories` · `transactions` (ledger_id, amount, type income/expense/transfer, `recurring_id`) · `recurring_transactions` · `budgets` · `savings_goals` (or goals.measure = savings) · `business_projects`

**P5 AI:** `documents` (storage path, mime, size, hash, status) · `document_chunks` (for retrieval; pgvector) · `quizzes`, `questions`, `quiz_attempts`, `attempt_answers` · `practice_exams` · `flashcard_decks`, `flashcards`, `review_log` (spaced repetition) · `ai_conversations`, `ai_messages` · `ai_proposals` (JSON payload, status proposed/approved/edited/rejected/applied, applied_changes) · `ai_usage` (tokens, cost, per day — server write only) · `scheduling_preferences` (in user_preferences.schedule)

**P6 Social (built Jan 2027):** `app_settings` (groups on/off, minimum age, group size) · `groups` · `group_members` (role owner/admin/member, one owner, mute) · `group_bans` · `group_invites` (code, expiry, max uses) · `invite_attempts` · `share_grants` (group, user, metric) · `shared_metrics` (user, metric, Monday week, value; deleted when no longer shared) · `group_goals` (together/each, up to 92 days) · `group_messages` (soft delete) · `user_blocks` · `reports` (with a message copy) · `moderation_log` · `blocked_terms` · view `moderation_queue`. `profiles.birth_year` is set at sign-up or once later. All reads are limited by RLS to the caller's groups; all writes go through functions (see `supabase/migrations/20270101000000_groups.sql`). **Still planned:** `group_resources` (files), group `challenges`.

**P7 Personalisation:** `custom_tracker_definitions` (field schema JSON) · `custom_tracker_entries` · `templates` (type, payload JSON, visibility) · `notifications` (scheduled/sent log) · `integrations` (provider, tokens encrypted server-side)

## Relationships (overview)
```
auth.users ─1:1─ profiles, user_preferences, entitlements
          ─1:N─ habits ─1:N─ habit_completions
          ─1:N─ goals ─1:N─ goal_milestones, goal_entries
                    └─0:1─ habits (habit-linked goal)
          ─1:N─ tasks ─0:1─ goals
          ─1:N─ calendar_events ─(source_ref)→ assessments / matches / training (P2–P3)
groups ─1:N─ group_memberships ─N:1─ users;  share_grants(user, group, metric)
```

## Local data
The app stores the same entities locally with matching UUIDs and field names (camelCase ↔ snake_case mapping in the sync layer). Times of day are minutes since midnight; calendar days are `YYYY-MM-DD` keys in the user's timezone.
