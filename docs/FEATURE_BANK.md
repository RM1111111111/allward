# ALLWARD — Feature Bank

Every planned feature, including long-term ones. **Nothing is removed from this list without the founder's approval.** New requests are added here first, along with the architecture, screens and integrations they affect.

Status key: ✅ built and tested · 🟡 partly built · ⬜ planned (phase) · 🔒 needs an external service

The selectable features live in `src/features/registry/features.ts`. That registry drives onboarding, Track, the dashboard, AI permissions and entitlements.

## Habits & routines — Phase 1 ✅ / Phase 2
- ✅ Daily habits · ✅ Custom frequencies (daily, specific days, N× per week) · ✅ Streaks (daily and weekly) · ✅ Best streak · ✅ Completion history with back-filling · ✅ Flexible rest days (don't break streaks) · ✅ Heatmap · ✅ Weekly completion chart · ✅ Archive/restore · ✅ Routine grouping (morning/afternoon/evening/any time)
- 🟡 Reminders — time is saved; delivery arrives with native notifications (P7)
- ✅ Morning & evening routine templates (Templates) · ⬜ Linked tracker completion, e.g. a habit auto-completes when a workout is logged (P3)

## Goals — Phase 1 ✅ / later
- ✅ Short- and long-term goals · ✅ Milestones · ✅ Deadlines with countdown · ✅ Numerical goals (increasing or decreasing) with a progress log · ✅ Habit-linked goals (auto progress) · ✅ Actionable tasks linked to goals · ✅ Complete/reopen/archive
- ⬜ Financial goals linked to savings (P4) · ⬜ AI goal breakdowns (P5)

## Calendar & planner — Phase 1 ✅ / Phase 2 / Phase 5
- ✅ Day view with real free-time calculation · ✅ Month view · ✅ Week strip · ✅ Events with categories · ✅ Fixed vs flexible commitments · ✅ Recurring events (daily, weekly by day, end date) · ✅ Travel buffers · ✅ Sleep window and meal windows · ✅ Conflict detection (live, in the editor) · ✅ Tasks with due date, priority, estimate and goal link · ✅ Overdue tasks
- ⬜ Week timeline grid, timetable builder, single-occurrence edits (P2) · ✅ AI suggestions you add with one tap (events, tasks; with clash warnings) · ⬜ Intelligent scheduling beyond chat (P5) 🔒 · ⬜ Google/Apple calendar import (P7) 🔒

## Athlete scheduling (integrated, not a mode) — Phase 3 + 5
⬜ Schedule around school, university, sport, gym, work and travel · ⬜ Real available study, gym, free and recovery time *(engine built ✅ in P1)* · ⬜ Training, game, rest and exam days · ⬜ Re-plan when match times change or sessions are missed

## Study — ✅ built (local) / later
✅ Subjects · ✅ Active study timer (timestamp-based, survives leaving the screen) · ✅ Manual session logging · ✅ Daily/weekly stats and streak · ✅ Assignments, exams, quizzes and projects with due dates · ✅ Marks and weights → subject grade average · ✅ Exam countdowns · ✅ Flashcard decks with spaced-repetition review · ⬜ Revision planning (with AI, P5) · 🟡 Pomodoro — use Focus

## AI study tools — Phase 5
✅ Notes, PDF and photo upload (kept on the phone) · ✅ Quizzes (5/10/15) · ✅ Practice exams with marking guides (5/8/12 questions) · ✅ AI-generated flashcards, saved into a Study deck for spaced repetition · ✅ Revision summaries · ✅ Model answers · ✅ Marking feedback (labelled "AI feedback — not an official mark") · ✅ Weak-topic identification · ⬜ Practice tests (short timed quizzes) · ⬜ DOCX upload

## Gym — ✅ built (local) / later
✅ Exercise library (47 built-in, written by ALLWARD) · ✅ Custom exercises · ✅ Routines · ✅ Sets/reps/weights, bodyweight and timed sets · ✅ Rest timer · ✅ History · ✅ Personal records + estimated 1RM · ✅ Previous-performance hints · ✅ kg/lb · ✅ Weekly streak · ✅ How-to guides for every built-in exercise (steps, tips, common mistakes, muscle map; written by ALLWARD) · ✅ Muscle pictures on every exercise in lists, routines and workouts · ✅ Animated demonstrations for every built-in exercise (a realistic 3D human shown as a clean white mannequin from a three-quarter angle, MakeHuman CC0 body; the real muscle areas light up, main bright and helping pale; pause and slow motion) · ✅ Your own how-to notes on custom exercises · ✅ Progress photos (private, poses, weight, before/after compare) · ⬜ Progressive overload suggestions · ⬜ Body measurements (private) · ⬜ Realistic exercise videos from a licensed library (optional later; needs the founder's decision on cost and licence) · ⬜ Health app sync 🔒 (see INTEGRATIONS_PLAN.md)

## Nutrition — ✅ manual logging built / later
✅ Manual food logging by meal · ✅ Calories & macros against your own targets · ✅ Hydration · ✅ Saved foods · ✅ Copy a previous day · ✅ Logging streak and averages · ⬜ Food database 🔒 · ⬜ Barcode scanning 🔒 · ⬜ Photo recognition — editable estimates only (P5) 🔒 (see INTEGRATIONS_PLAN.md)

## Sports — ✅ built (local) / later
✅ Multiple sports · ✅ Training and match sessions with RPE · ✅ Training load (min × RPE) and acute:chronic ratio · ✅ Fixtures (optionally added to the Planner) · ✅ Results and win/loss record · ⬜ Athlete profiles · ⬜ Season planning · ⬜ Teams · ⬜ Sport-specific statistics · ⬜ Wearables 🔒

## Recovery — ✅ built (local)
✅ Daily soreness/fatigue/energy check-in · ✅ Readiness score (uses sleep if logged) · ✅ Rest days · ✅ Injury journal with pain trend, rehab exercises and notes of professional advice · ✅ No AI diagnosis or medical clearance (shown in app) · ✅ Resting heart rate and HRV from Apple Health / Health Connect, against your own normal 🔒 · ✅ Steps and recent workouts from the phone · ⬜ Readiness that uses HRV and resting heart rate · ⬜ WHOOP direct

## Sleep — ✅ built (local) / later
✅ Sleep logging (bed/wake, across midnight) · ✅ Duration and quality · ✅ Bedtime consistency · ✅ Sleep debt against your target · ✅ History · ✅ Offer to update the Planner sleep window from your averages · ✅ Sleep window protected in the planner · ✅ Apple Health / Health Connect sleep import (read-only; your own log wins) 🔒

## Personal finances — ✅ built (local) / later
✅ Income & expenses · ✅ Transactions with search · ✅ Default + custom categories · ✅ Recurring payments & subscriptions (log when due, skip) · ✅ Category and overall budgets · ✅ Savings goals with contributions and monthly-needed · ✅ Cash-flow summary and 6-month chart · ✅ Currency choice · ⬜ Bank connections 🔒 · ⬜ Receipt scanning · ⬜ Spreadsheet export · ⬜ AI spending insights (P5)

## Business & side hustles — ✅ built (local) / later
✅ Multiple projects · ✅ Revenue/expenses/profit and margin · ✅ Milestones · ✅ Work sessions with a timer and profit per hour · ✅ Historical profit chart · ✅ Kept separate from personal finances (no double counting) · ⬜ Business task lists (use Planner tasks for now) · ⬜ Invoices · ⬜ Payment platform connections 🔒

## Groups — Phase 6 ✅ built (Jan 2027)
✅ Private school, university, friendship, tutoring, study, sport, fitness, business and custom groups · ✅ Invitations (8-character codes with expiry and use limits; no search) · ✅ Members & permissions (owner, admin, member; hand over ownership) · ✅ Per-group, per-metric sharing of weekly totals (off by default; sensitive data never shareable) · ✅ Activity: weekly progress board · ✅ Communication: group chat with word filter · ✅ Shared goals (together or each person) · ✅ Optional comparisons: leaderboard, off by default, shared metrics only · ✅ Reporting, blocking, mute, remove and ban · ✅ Age: 13+ at sign-up, extra safety under 18 · ⬜ Shared resources (files) · ⬜ Accountability partners (use a group of two for now) · ⬜ Push notifications for new messages · ⬜ Instant chat (it refreshes every 5 seconds)

## Custom challenges — ✅ personal challenges built / Phase 6 for groups
✅ Custom rules & durations · ✅ Daily checklists · ✅ Strict mode (miss a day → restart) · ✅ Restart and history of attempts · ✅ Progress statistics and day grid · ✅ Presets (75-day, study, gym, no-spend, early riser, digital detox) · ⬜ Group challenges with badges (group goals cover the basics) · ⬜ Linked trackers that auto-tick rules · ⬜ Optional leaderboards (never on sensitive health metrics)

## Journal — ✅ built (local)
✅ Private journaling · ✅ Daily prompt · ✅ Gratitude · ✅ Optional mood · ✅ History and search · ✅ Streak · (never AI-readable by default) · ⬜ Custom prompt lists · ⬜ Passcode / Face ID lock

## Focus — ✅ built (local) / Phase 7
✅ Pomodoro presets and custom lengths · ✅ Focus sessions with breaks (timestamp-based) · ✅ History · ✅ Statistics · ✅ Phone lock for focus and study (Dec 2026): **Stay in ALLWARD** on every phone (leaving is noticed, nudged and recorded per session; Android ignores the screen turning off; "don't count it" for a locked screen or a call), **Block distracting apps** (Jan 2027: the person picks which apps are blocked, every other app keeps working) on Android (ALLWARD's own module `modules/focus-lock`: choose from the phone's apps with suggestions like Instagram and TikTok; an ALLWARD screen covers a blocked app; needs Usage access and Display over other apps) and on iPhone (Screen Time, built but switched off until Apple approves the Family Controls entitlement). ~~Lock phone to ALLWARD~~ (Android screen pinning) was replaced by app blocking at the founder's request, Jan 2027 · ⬜ Break reminders (installed app) · ⬜ Focus sounds

## Custom trackers — ✅ built (local)
✅ Tracker builder: numbers (custom units), time, money, yes/no, ratings, notes · ✅ Daily or weekly goals (at least / at most) · ✅ Streaks · ✅ 14-day chart and history · ✅ Archive · ⬜ Link to habits and goals · ⬜ Reminders

## Templates — ✅ built (local) / later
✅ Routine (habit) templates · ✅ Workout templates · ✅ Budget templates (shares of your own total) · ✅ Challenge templates · ✅ Tracker templates · ✅ Save your own · ✅ Re-applying skips duplicates · ⬜ Study plans & revision schedules (with AI Study Tools) · ⬜ Sport preparation · ⬜ Community sharing

## ALLWARD AI — Phase 5 🔒
✅ Daily and weekly planning (chat suggestions) · ✅ Find free time · 🟡 Athlete scheduling (load and recovery rules in the prompt; no dedicated tool) · ✅ Revision planning (chat suggestions) · ✅ Quiz, exam and flashcard generation · ✅ Document summaries · ✅ Goal breakdowns (goal suggestions with milestones) · 🟡 Habit insights, gym, spending and business summaries (through chat from the allowed summary) · ✅ Nutrition estimates from a photo · ✅ Weekly reviews · ✅ Per-feature AI data permissions (UI and stored settings) · ✅ Status screen · See AI_SPEC.md

## Analytics — ✅ built (local) / later
✅ Per-feature stats inside each feature · ✅ Weekly and monthly overview across every enabled feature · ✅ Fair comparisons (same number of days last period) · ✅ Per-tracker analytics · ✅ Automatic weekly/monthly life report from records (clearly not AI) · ⬜ Yearly review · ⬜ AI insights (P5) · ⬜ PDF export

## Notifications — Phase 7 🔒
✅ Preferences: master switch, categories, quiet hours (saved) · ⬜ Native delivery · ⬜ AI recommendations

## Personalisation — Phase 1 ✅
✅ Feature selection · ✅ Dark/light/system · ✅ Accent presets · ✅ Custom hex · ✅ Automatic contrast adjustment · ✅ Live preview · ✅ Per-habit/goal colours · ✅ Dashboard show/hide, reorder, resize · ✅ Reset to default · ✅ Persistent · ⬜ Cross-device sync (needs accounts) 🔒 · ⬜ Per-feature colour overrides · ⬜ Home-screen widgets (P7)

## Account & subscription
✅ Device profile · ✅ Data export (JSON) · ✅ Erase all data · ✅ Entitlement logic (tested) · 🟡 Sign-in UI (cloud auth not connected) · ⬜ Cloud accounts, Apple/Google sign-in (P1b) 🔒 · ⬜ Purchases, trial, restore, management (P8) 🔒 · ⬜ Cloud account deletion (P1b)

## Change log of feature decisions
| Date | Decision |
|---|---|
| 2026-12-14 | Initial feature bank created from the founder's Master Development Plan. All features retained. |
| 2026-12-14 | Batches 1–4 built local-first: Study (with manual flashcards), Focus, Journal, Gym, Sleep, Recovery, Sports, Nutrition, Finances, Business, Custom trackers, Challenges (personal), Templates, Analytics. Nothing removed; AI, Groups, integrations and sync remain planned. |
