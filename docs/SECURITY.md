# ALLWARD — Security, Privacy & Safety

ALLWARD holds sensitive data and will be used by school students under 18. Privacy is part of the foundation, not an add-on.

> ⚠️ ALLWARD is **not** claimed to be legally compliant with anything yet. Before launch in Australia, get professional advice on the Privacy Act 1988 (APPs), the Children's Online Privacy Code (in development), the Online Safety Act and Basic Online Safety Expectations, and any social-media minimum-age rules that may apply to the Groups features. Check app-store age-rating and data-safety requirements as well.

## Current state (Phase 1b — accounts and cloud backup live, Dec 2026)
| Area | State |
|---|---|
| Data location | On the device (AsyncStorage / localStorage). When signed in, a backup copy goes to the person's private rows in Supabase (Sydney, `ap-southeast-2`). Progress photos never leave the device. |
| Accounts | Supabase Auth, email + password, email confirmation on. Passwords are handled only by Supabase Auth; the app never stores them. Sessions are kept in app storage and refreshed only while the app is open. |
| Backup | `public.backups`: one row per user per store; owner-only RLS; fixed list of stores (photos excluded); 4 MB per-store limit. Automatic backup runs only after the sign-in flow has settled which data to keep, so a new phone can't overwrite a good backup with an empty app. |
| Export | ✅ Full JSON export (Settings → Data & privacy) |
| Erasure | ✅ Erase all local data (signs out first; the cloud backup stays until the account is deleted) |
| Account deletion | ✅ In-app (Settings → Account → Delete my account) through the `delete-account` Edge Function. The account id comes from the verified session, never the request. `on delete cascade` removes every row, including backups. |
| AI | ✅ Server-side only: the app calls the `ai-chat` Edge Function (signed-in users only, verify_jwt on); the Anthropic key is a Supabase secret and never reaches the app or the repo. The person turns AI on after a plain-language explanation. Per-feature permissions, default off; the phone sends a summary of allowed features only (names, dates, totals); notes, journal, photos and text trackers are never sent. The data is wrapped in a tagged block the system prompt treats as data, not instructions, and the tag can't be closed from inside (prompt-injection defence). Requests are validated and size-capped on the server. Daily allowance enforced atomically in the database (`ai_consume`, `ai_finish`: service role only); users can only read their own counts. No message content is stored or logged by ALLWARD; only daily counts and token totals. Chats are kept on the phone and excluded from backup. |
| Phone health (Apple Health / Health Connect) | ✅ Read-only (no write permission requested; no background delivery). Read permission is asked by the phone's own screen, per data type. Data is stored only on the phone, in its own store: excluded from cloud backup and from ALLWARD AI summaries (tested). Included in Export my data; removed by Erase all data, Delete data from Apple Health, or disconnecting without keeping. Not used for advertising. Health Connect access is revoked on disconnect; on iPhone the screen explains where to remove access in Settings → Health. |
| Notifications | ✅ Local only (`expo-notifications`, remote push switched off in the config plugin): scheduled on the device, no push tokens, no server. Lock-screen exposure kept low: bill reminders are opt-in and never show amounts; journal, nutrition, recovery and body data never appear in reminders. |
| Secrets | None in the codebase. The app ships the Supabase URL and **publishable** key (`src/config/cloud.ts`), which are public by design; RLS decides what any request may do. Secret keys exist only inside Supabase (Edge Functions read them from the platform). |

## Backend controls (live on the Supabase project and tested locally on PostgreSQL 16)
- RLS on every table; owner-only by default; cross-user writes and reads tested and blocked.
- **Explicit API grants** (migration 0002): signed-out (`anon`) requests have no table privileges at all; signed-in users get exactly the privileges each table needs (e.g. read-only `entitlements`, no deletes on `profiles`). Tested.
- Internal trigger functions can't be called through the API; helper functions have a fixed `search_path`; the platform's `rls_auto_enable()` helper is locked down. Supabase's security advisor reports no issues (checked 2026-12-16).
- Parent-ownership trigger prevents attaching records to other users' data.
- Clients can only read entitlements; they can't grant themselves Premium (tested).
- `on delete cascade` from `auth.users` → **account deletion removes all data**, backups included (tested).
- Database constraints validate lengths, ranges and enums server-side; the sign-up trigger trims names so sign-up can't fail on a long name.

## Requirements by phase
- **P1b (done Jan 2027):** password reset by email link or code (Supabase doesn't reveal whether an email has an account; the link signs the phone in only for that account; a new password must pass the same rules); journal lock with the phone's own Face ID / Touch ID / fingerprint / passcode (ALLWARD never receives biometric data; unlocking lasts until the app goes to the background; export asks too).
- **P1b (remaining):** Apple and Google sign-in; custom SMTP with branded emails (Supabase's built-in sender only reaches the team's own addresses and is heavily rate-limited); consider encrypting the stored session with `expo-secure-store`; review Supabase Auth rate limits and enable leaked-password protection.
- **P1b (done):** email verification; server-side account deletion; owner-only cloud backup.
- **P5:** AI keys only on the server; uploads checked for type, size and malware; private storage buckets; prompt-injection defences (see AI_SPEC.md); usage limits.
- **P6 (done Jan 2027, migration `20270101000000_groups.sql`, tests `supabase/tests/groups_test.sql`):** invite-only private groups with no search or directory; 8-character codes from a secure random source, with expiry, use limits and 20 look-ups per 10 minutes; per-group, per-metric share grants (only study/focus minutes, workouts, sport sessions, habit check-ins are even possible: a check constraint has no value for sensitive data); admins can't read members' records; every write goes through `security definer` functions checked against `auth.uid()`, and clients can't write group tables directly (except their own blocks); report (with a copy of the message), block, mute, remove and ban; moderation queue (`moderation_queue`, founder only) and moderation log; chat word filter, 10 messages a minute, and links, emails, phone numbers and social handles blocked in any group with a possible under-18 member; accounts 13+ by birth year (checked in the app and by the sign-up trigger), birth year set once; minimum age adjustable in `app_settings`; no rankings on body weight, calories or other health metrics.
- **P6 follow-ups:** alert email to the founder on a new report; a reviewer tool for reports (today: the Supabase dashboard); legal review of the age rules (including Australia's under-16 social media rules); image/file sharing needs its own scanning before it's built.
- **P8:** dependency audit, penetration test, privacy policy, store data-safety forms, incident-response plan.

## Data classification
| Class | Examples | Default |
|---|---|---|
| Sensitive | finances, journal, nutrition, body measurements, health/recovery/injury, documents, sleep | Private; never shared with groups; AI only with explicit per-feature permission |
| Personal | habits, goals, calendar, study, gym, sports | Private; can be shared by explicit per-metric grant |
| Account | name, email, birth year | Private |

## Safety principles
No encouragement of unsafe exercise, restrictive eating, sleep deprivation or harmful competitions. The planner warns when the sleep window is under 8 hours. AI never diagnoses or gives medical clearance. AI marks are never presented as official.

## Reporting a vulnerability
Until a security contact exists, report privately to the founder. Never open a public issue for a vulnerability.
