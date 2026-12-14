# ALLWARD — Security, Privacy & Safety

ALLWARD holds sensitive data and will be used by school students under 18. Privacy is part of the foundation, not an add-on.

> ⚠️ ALLWARD is **not** claimed to be legally compliant with anything yet. Before launch in Australia, get professional advice on the Privacy Act 1988 (APPs), the Children's Online Privacy Code (in development), the Online Safety Act and Basic Online Safety Expectations, and any social-media minimum-age rules that may apply to the Groups features. Check app-store age-rating and data-safety requirements as well.

## Current state (Phase 1)
| Area | State |
|---|---|
| Data location | Only on the device (AsyncStorage / localStorage). Nothing is transmitted. |
| Accounts | Device profile only; cloud auth not connected. The sign-in UI validates input but stores no passwords. |
| Export | ✅ Full JSON export (Settings → Data & privacy) |
| Erasure | ✅ Erase all local data, with confirmation |
| AI | ✅ Per-feature permissions, default off. No AI calls exist. |
| Secrets | None in the codebase. `EXPO_PUBLIC_*` variables are **public** by design; only the Supabase URL and anon key may ever go there. |

## Backend controls (migration written & tested locally)
- RLS on every table; owner-only by default; cross-user writes and reads tested and blocked.
- Parent-ownership trigger prevents attaching records to other users' data.
- Clients can only read entitlements; they can't grant themselves Premium (tested).
- `on delete cascade` from `auth.users` → **account deletion removes all data** (tested).
- Database constraints validate lengths, ranges and enums server-side.

## Requirements by phase
- **P1b:** email verification; Apple and Google sign-in; secure session storage (`expo-secure-store`); server-side account deletion (Edge Function using the service role); password reset; rate-limited auth.
- **P5:** AI keys only on the server; uploads checked for type, size and malware; private storage buckets; prompt-injection defences (see AI_SPEC.md); usage limits.
- **P6:** invite-only private groups; explicit per-metric share grants; admins can't read members' private records; report/block; moderation queue and audit log; no rankings on body weight, calories or other health metrics; age-appropriate defaults (e.g. under-18s can't be found by strangers).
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
