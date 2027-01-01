# ALLWARD — Test Plan

## How to run
```bash
npm run typecheck   # TypeScript, app + tests
npm run lint        # ESLint (eslint-config-expo): must show 0 errors
npm test            # Jest unit tests (calculations)
npm run test:e2e    # builds the web app and drives a full user journey in Chromium
npm run test:db     # applies SQL migrations to a throwaway PostgreSQL and runs RLS tests
```
`test:e2e` needs Playwright (`npm i -D playwright && npx playwright install chromium`). `test:db` needs PostgreSQL installed locally.

## Latest results (2026-12-19, development container)
| Suite | Result |
|---|---|
| Typecheck | ✅ 0 errors (app + tests; `ai-chat` also type-checked against `@anthropic-ai/sdk` 1.22.0) |
| Unit (Jest) | ✅ 248 / 248 passed (18 suites), incl. phone health (sleep merging across watch and phone, baselines, 30-day sync window, connect / permission refused / read failure with a fake phone, never backed up or sent to AI), and AI server rules (validation, history trimming, data tag, refusals), privacy of AI summaries (only allowed features, never notes or journal, size cap) and the AI service |
| ALLWARD AI (`tests/e2e/ai.js`, fake server) | ✅ 29 / 29 — explain-first consent, sign-in required, only allowed data sent, reply and allowance shown, not-switched-on / retry / daily-limit messages, chat stays on the phone and out of backup, new chat, turn off |
| Apple Health / Health Connect (`tests/e2e/health.js`, web) | ✅ 17 / 17 — honest web notice, what is read and privacy explained, phone nights fill in Sleep with the person's log winning, Recovery shows resting HR and HRV against their normal, steps and workouts |
| Reminders (`tests/e2e/reminders.js`) | ✅ 25 / 25 — old settings upgraded, honest web notice, habit/event reminder times and quiet-hours warnings, category switches, workout and bedtime reminders, live "Coming up" list, master switch |
| Feature browser checks (`tests/e2e/features.js`) | ✅ 81 / 81, 0 console errors |
| Journey (`tests/e2e/journey.js`) | ✅ 23 / 23 (now runs on a fixed weekday: on a Saturday two weekday-only checks failed with or without this change) |
| Accounts & backup (`tests/e2e/accounts.js`, fake Supabase server) | ✅ 26 / 26 — sign-up, sign-in errors, first backup, photos never uploaded, automatic backup sends only changed data, sign out keeps data, restore on a new phone, keep-this-phone choice, delete account |
| Database RLS + permissions (PostgreSQL 16) | ✅ all assertions passed, incl. backups owner-only, size and store limits, anon has no access, delete cascades, AI daily limit (11th free message refused, failed calls refunded, expired premium counts as free), users can't change usage or call server-only functions |
| Live Supabase project | ✅ 5 migrations applied, security advisor clean, privileges on the AI functions checked live. `ai-chat` called live on 19 Dec with the founder's key and a temporary test account: real reply, allowance counted 1 of 10, failed calls refunded; the test account was then deleted. `delete-account` hasn't been called live. |
| Native device | ⚠️ Not yet run — needs a development build; notifications and Apple Health / Health Connect on a real phone still need checking. `expo prebuild` (throwaway copy) confirmed the HealthKit entitlement, read-only usage text, Android health read permissions, Health Connect permission-rationale entries and minSdk 26 |

## First results (2026-12-14)
| Suite | Result |
|---|---|
| Typecheck | ✅ 0 errors |
| Unit (Jest) | ✅ 53 / 53 passed — dates, colour contrast and theming, habits, goals, planner and availability, registry, dashboard layout, entitlements, event bus |
| E2E journey (web build, 390×844) | ✅ 22 / 22 checks, 0 console errors |
| Database RLS (PostgreSQL 16 + auth stub) | ✅ all assertions passed |
| Native iOS/Android device run | ⚠️ **Not yet run.** The founder should run it in Expo Go or a dev build (README). |

## Acceptance criteria from the Master Plan
| Criterion | Status |
|---|---|
| Customisation: accent green → blue updates buttons, navigation, rings and charts, and persists after restart | ✅ E2E (tab colour = rgb(77,163,255) after reload) + unit |
| Athlete scheduling (partial): school + training + travel buffers + sleep → free time never overlaps commitments | ✅ Unit (engine). AI proposal part ⬜ P5 |
| Finances: $500 income − $125 expenses = $375; editing/deleting updates totals | ⬜ P4 |
| Gym: create workout, log sets, finish, reopen; PRs from stored data | ⬜ P3 |
| Study: timer survives leaving the screen; elapsed time correct in stats | ⬜ P2 |
| Groups: shared study hours visible; nothing else leaks | ⬜ P6 (RLS foundations ✅) |
| AI education: grounded quiz from uploaded notes, saved results with explanations | ⬜ P5 |

## Phase 1 coverage
**E2E journey checks:** welcome for new users · empty-name validation · all 18 features offered · onboarding → personalised Home · habit validation · completion updates summary · habit-linked goal progress · un-completing recalculates goal (no double count) · live conflict warning · end-before-start blocked · planner shows real free gaps · task linked to goal · Home widgets show real data · accent persists after reload · light mode · reset restores default · hidden widget disappears · disabling a feature hides its widgets · re-enabling restores data · search by scope · planned features labelled honestly · unknown route doesn't crash.

**Edge cases covered by unit tests:** DST boundaries, leap years, month/year rollover, Monday-start weeks, rest days, weekday-only habits, weekly quotas, start-date bounds, decreasing numeric goals, bedtime after midnight, time already passed today, back-to-back events not counted as conflicts, corrupt dashboard layouts, single-feature and zero-feature dashboards, expired trials, duplicate event ids, failing event subscribers, mid-tone accents that can't reach contrast.

## Still to add
Component render tests (React Native Testing Library) · navigation tests on native · time-zone change tests once sync exists · recurring-event exception tests (P2) · interrupted-timer tests (P2) · accessibility audit (VoiceOver/TalkBack) · network-interruption tests against the live server · per-record sync-conflict tests (when live sync replaces backup) · subscription sandbox tests (P8) · performance budget with 2+ years of data.

## Rules
Never mark a test as passed unless it ran. Never hide errors behind success messages. A feature is "complete" only when its screens are implemented **and** its acceptance criteria pass.
