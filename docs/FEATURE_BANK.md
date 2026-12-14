# ALLWARD — Feature Bank

Every planned feature, including long-term ones. **Nothing is removed from this list without the founder's approval.** New requests are added here first, along with the architecture, screens and integrations they affect.

Status key: ✅ built and tested · 🟡 partly built · ⬜ planned (phase) · 🔒 needs an external service

The selectable features live in `src/features/registry/features.ts`. That registry drives onboarding, Track, the dashboard, AI permissions and entitlements.

## Habits & routines — Phase 1 ✅ / Phase 2
- ✅ Daily habits · ✅ Custom frequencies (daily, specific days, N× per week) · ✅ Streaks (daily and weekly) · ✅ Best streak · ✅ Completion history with back-filling · ✅ Flexible rest days (don't break streaks) · ✅ Heatmap · ✅ Weekly completion chart · ✅ Archive/restore · ✅ Routine grouping (morning/afternoon/evening/any time)
- 🟡 Reminders — time is saved; delivery arrives with native notifications (P7)
- ⬜ Morning & evening routine builder (P2) · ⬜ Linked tracker completion, e.g. a habit auto-completes when a workout is logged (P3)

## Goals — Phase 1 ✅ / later
- ✅ Short- and long-term goals · ✅ Milestones · ✅ Deadlines with countdown · ✅ Numerical goals (increasing or decreasing) with a progress log · ✅ Habit-linked goals (auto progress) · ✅ Actionable tasks linked to goals · ✅ Complete/reopen/archive
- ⬜ Financial goals linked to savings (P4) · ⬜ AI goal breakdowns (P5)

## Calendar & planner — Phase 1 ✅ / Phase 2 / Phase 5
- ✅ Day view with real free-time calculation · ✅ Month view · ✅ Week strip · ✅ Events with categories · ✅ Fixed vs flexible commitments · ✅ Recurring events (daily, weekly by day, end date) · ✅ Travel buffers · ✅ Sleep window and meal windows · ✅ Conflict detection (live, in the editor) · ✅ Tasks with due date, priority, estimate and goal link · ✅ Overdue tasks
- ⬜ Week timeline grid, timetable builder, single-occurrence edits (P2) · ⬜ Intelligent scheduling and AI proposals (P5) 🔒 · ⬜ Google/Apple calendar import (P7) 🔒

## Athlete scheduling (integrated, not a mode) — Phase 3 + 5
⬜ Schedule around school, university, sport, gym, work and travel · ⬜ Real available study, gym, free and recovery time *(engine built ✅ in P1)* · ⬜ Training, game, rest and exam days · ⬜ Re-plan when match times change or sessions are missed

## Study — Phase 2
⬜ Subjects · ⬜ Active study timer (survives leaving the screen) · ⬜ Pomodoro · ⬜ Daily/weekly stats · ⬜ Assignments · ⬜ Grades · ⬜ Assessments · ⬜ Exam countdowns · ⬜ Revision planning

## AI study tools — Phase 5 🔒
⬜ Document and note upload · ⬜ Quizzes · ⬜ Practice tests · ⬜ Full practice exams · ⬜ Flashcards · ⬜ Revision summaries · ⬜ Model answers · ⬜ Marking feedback (never presented as official) · ⬜ Weak-topic identification · ⬜ Spaced repetition

## Gym — Phase 3
⬜ Exercise library 🔒 (licensed dataset) · ⬜ Custom exercises · ⬜ Routines · ⬜ Sets/reps/weights · ⬜ Rest timers · ⬜ History · ⬜ Personal records · ⬜ Strength progression · ⬜ Progressive overload suggestions · ⬜ Body measurements (private)

## Nutrition — Phase 3 (+ AI in 5)
⬜ Manual food logging · ⬜ Food database 🔒 · ⬜ Barcode scanning 🔒 · ⬜ Meal diary · ⬜ Calories & macros · ⬜ Hydration · ⬜ Saved meals/recipes · ⬜ Statistics · ⬜ Photo recognition — editable estimates only (P5) 🔒

## Sports — Phase 3
⬜ Athlete profiles · ⬜ Multiple sports · ⬜ Training schedules · ⬜ Matches & fixtures · ⬜ Season planning · ⬜ Performance statistics · ⬜ Training intensity & workload · ⬜ Sporting goals · ⬜ Teams

## Recovery — Phase 3
⬜ Soreness/fatigue/energy · ⬜ Rest days · ⬜ Training workload · ⬜ Rehab exercises · ⬜ Injury journal · ⬜ Records of professional advice (no AI diagnosis or medical clearance)

## Sleep — Phase 3
⬜ Sleep logging · ⬜ Bedtime/wake · ⬜ Duration · ⬜ Consistency · ⬜ History · ⬜ Recovery insights · ⬜ HealthKit / Health Connect import (P7) 🔒 · ✅ Sleep window already protected in the planner

## Personal finances — Phase 4
⬜ Income & expenses · ⬜ Transactions · ⬜ Categories · ⬜ Recurring payments · ⬜ Subscriptions · ⬜ Budgets · ⬜ Savings goals · ⬜ Cash flow · ⬜ Analytics

## Business & side hustles — Phase 4
⬜ Multiple projects · ⬜ Revenue/expenses/profit · ⬜ Financial goals · ⬜ Milestones · ⬜ Business tasks · ⬜ Work sessions · ⬜ Project tracking · ⬜ Historical performance · ⬜ No double counting with personal finances (see ARCHITECTURE.md)

## Groups — Phase 6 🔒 (needs backend)
⬜ Private school, university, friendship, tutoring, study, sport, fitness, business and custom groups · ⬜ Invitations · ⬜ Members & permissions · ⬜ Activity · ⬜ Shared resources · ⬜ Communication · ⬜ Shared goals · ⬜ Accountability partners · ⬜ Optional comparisons · ⬜ Reporting, blocking, moderation

## Custom challenges — Phase 6
⬜ Individual & group · ⬜ Custom rules & durations · ⬜ Linked trackers · ⬜ Checklists · ⬜ Progress statistics · ⬜ Optional leaderboards (never on sensitive health metrics) · ⬜ e.g. 75-day, study, gym, savings, business challenges

## Journal — Phase 2
⬜ Private journaling · ⬜ Reflections · ⬜ Gratitude · ⬜ Optional mood · ⬜ Custom prompts · ⬜ Notes · ⬜ History · (never AI-readable by default)

## Focus — Phase 2 / 7
⬜ Pomodoro · ⬜ Focus sessions · ⬜ Break reminders · ⬜ History · ⬜ Statistics · ⬜ Screen-time / app blocking where platforms allow (P7) 🔒

## Custom trackers — Phase 7
⬜ Tracker builder: numbers, time, money, checkboxes, ratings, custom units, notes

## Templates — Phase 7
⬜ Routines · ⬜ Workouts · ⬜ Study plans · ⬜ Revision schedules · ⬜ Budgets · ⬜ Sport preparation · ⬜ Challenges

## ALLWARD AI — Phase 5 🔒
⬜ Daily and weekly planning · ⬜ Find free time · ⬜ Athlete scheduling · ⬜ Revision planning · ⬜ Quiz, exam and flashcard generation · ⬜ Document summaries · ⬜ Goal breakdowns · ⬜ Habit insights · ⬜ Gym summaries · ⬜ Nutrition estimates · ⬜ Spending and business summaries · ⬜ Weekly reviews · ✅ Per-feature AI data permissions (UI and stored settings) · ✅ Status screen · See AI_SPEC.md

## Analytics — Phase 2+
✅ Per-habit stats (streaks, rates, heatmap, weekly chart) · ⬜ Daily/weekly/monthly/yearly overviews · ⬜ Historical comparisons · ⬜ Per-tracker analytics · ⬜ Weekly life report (P5)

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
