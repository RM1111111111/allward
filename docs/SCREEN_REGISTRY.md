# ALLWARD — Screen Registry

Generated from `docs/screen_registry_source.py`. Edit that file and re-run it to update this page.

**156 screens and detailed views** · **129 implemented** · **27 planned**

Status meanings: **Implemented** = a real, reachable screen backed by stored data. **Planned (Pn)** = designed and scheduled for roadmap phase *n*; not built. Tested: **E2E** = covered by `npm run test:e2e`, **Unit** = calculations covered by `npm test`, **Manual** = checked by hand only, **—** = not tested.

A feature counts as complete only when all of its screens are Implemented and tested. A designed dashboard alone does not count.


## Core & auth

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| AUTH-01 | Welcome | /welcome | Wordmark, AccentGlow, Button | — | — | Implemented | E2E |
| AUTH-02 | Sign in / create account | /sign-in | TextField, SegmentedControl, Notice | email, password, display name | Supabase Auth (email + password) | Implemented | E2E |
| AUTH-03 | Forgot password (email link or code) | /forgot-password, /reset-password | TextField, Notice, NewPasswordForm | email, new password | Supabase Auth (resetPasswordForEmail, verifyOtp, updateUser) | Implemented (reset link needs allward://** in Supabase Redirect URLs) | E2E + Unit |
| AUTH-04 | Email verification | /sign-in (notice) | Notice | — | Supabase Auth confirmation email | Implemented (link opens in browser; branded email + custom SMTP before launch) | E2E |
| AUTH-05 | Sign in with Apple / Google | /sign-in | Button | — | Apple, Google OAuth | Planned (P1b; needs Apple Developer + Google setup) | — |
| AUTH-06 | Keep phone data or use backup | /account-sync | Card, Button, ConfirmDialog | all backed-up stores | Supabase (backups table) | Implemented | E2E |
| CORE-01 | Entry gate / redirect | / | Redirect | onboardingComplete | — | Implemented | E2E |
| CORE-02 | Not found | /+not-found | EmptyState | — | — | Implemented (router default) | E2E |
| CORE-03 | Age & consent check | /onboarding/age | TextField, Notice | birth year | — | Planned (pre-launch; legal review) | — |

## Onboarding

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| ONB-01 | Name | /onboarding | StepHeader, TextField | profile | — | Implemented | E2E |
| ONB-02 | Feature selection (all 18) | /onboarding/features | FeaturePickCard, SectionHeader | enabledFeatures | Feature registry | Implemented | E2E |
| ONB-03 | Appearance | /onboarding/appearance | AppearanceEditor | appearance | — | Implemented | E2E |
| ONB-04 | Schedule basics (school, sleep) | /onboarding/schedule | TimeField, WeekdayPicker | schedule, events | — | Planned (P2) | — |
| ONB-05 | Notification permission | /onboarding/notifications | Notice, Button | notifications | expo-notifications | Not needed — asked in context (first reminder, or Settings → Notifications) | Unit |

## Navigation tabs

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| TAB-01 | Home dashboard | /home | WidgetView ×19, quick actions | all enabled features | — | Implemented | E2E |
| TAB-02 | Track library | /track | FeatureTile, TextField search | registry, summaries | — | Implemented | E2E |
| TAB-03 | Planner (day / month) | /planner | WeekStrip, MonthGrid, DayAgenda, Stat | events, tasks, schedule | — | Implemented | E2E |
| TAB-04 | Groups | /groups | ListGroup, Notice | — | Supabase (P6) | Implemented (status only — feature P6) | E2E |
| TAB-05 | ALLWARD AI (consent, sign-in, chat) | /ai | ChatBubble, ThinkingBubble, ListGroup, ConfirmDialog | ai chat (on phone), aiPermissions, ai_quota | Supabase Edge Function ai-chat → Claude Haiku 5.5 | Implemented | E2E + unit |
| TAB-06 | Dashboard editor | /dashboard-edit | Card, Toggle, SegmentedControl, IconButton | dashboard | — | Implemented | E2E |
| TAB-07 | Planned-feature detail | /feature/[id] | Notice, Card, Button | registry | — | Implemented | E2E |

## Habits

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| HAB-01 | Habits overview (day + all) | /habits | WeekStrip, ProgressRing, HabitRow | habits, completions | — | Implemented | E2E |
| HAB-02 | Create / edit habit | /habits/edit?id= | TextField, SegmentedControl, WeekdayPicker, ColorSwatches, TimeField, DateField | habit | — | Implemented | E2E |
| HAB-03 | Habit detail & statistics | /habits/[id] | Stat, Heatmap, BarChart, history grid | habit, completions, linked goals | — | Implemented | E2E + Unit |
| HAB-04 | Routines (morning/evening builder) | /habits/routines | List, drag order | routines | — | Planned (P2) | — |
| HAB-05 | Habit templates | /templates?kind=habits | Card, Sheet | templates | Templates | Implemented | E2E |
| HAB-06 | Link habit to tracker | /habits/edit (section) | Chip | linked tracker | Event bus | Planned (P3) | — |

## Goals

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| GOAL-01 | Goals overview | /goals | Card, ProgressBar | goals | — | Implemented | E2E |
| GOAL-02 | Create / edit goal | /goals/edit?id= | TextField, SegmentedControl, DateField, Chip | goal | — | Implemented | E2E |
| GOAL-03 | Goal detail (milestones, log, habit link, tasks) | /goals/[id] | ProgressRing, ListGroup, TextField | goal, entries, tasks, habit | Event bus | Implemented | E2E + Unit |
| GOAL-04 | AI goal breakdown | /goals/[id]/breakdown | AI proposal sheet | goal | AI service | Planned (P5) | — |
| GOAL-05 | Financial goal link | /goals/edit (section) | Chip | savings goal | Finance | Planned (P4) | — |

## Calendar & planner

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| PLAN-01 | Day view with free time | /planner | DayAgenda, Stat | events, schedule | Availability engine | Implemented | E2E + Unit |
| PLAN-02 | Month view | /planner (Month) | MonthGrid, MonthNav | events | — | Implemented | Manual |
| PLAN-03 | Week view (timeline grid) | /planner (Week) | Timeline grid | events | — | Planned (P2) | — |
| PLAN-04 | Create / edit event (recurring, buffers, conflict preview) | /planner/event?id= | Chip, TimeField, WeekdayPicker, Notice | event | Availability engine | Implemented | E2E + Unit |
| PLAN-05 | Create / edit task | /planner/task?id= | TextField, DateField, Chip | task, goals | — | Implemented | E2E |
| PLAN-06 | Timetable builder (school/uni) | /planner/timetable | Grid editor | recurring events | — | Planned (P2) | — |
| PLAN-07 | Edit single occurrence of a series | /planner/event (option) | Sheet | exceptions | — | Planned (P2) | — |
| PLAN-08 | Availability & sleep settings | /settings/schedule | TimeField, Chip, ListGroup | schedule | — | Implemented | E2E |
| PLAN-09 | AI schedule proposal review | /planner/proposal/[id] | Diff list, approve/edit/reject | ai_proposals | AI service | Planned (P5) | — |
| PLAN-10 | Calendar import (Google/Apple) | /settings/integrations/calendar | ListRow | — | Google Calendar API, EventKit | Planned (P7) | — |

## Study

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| STU-01 | Study overview (today, week chart, streak, deadlines) | /study | StatsCard, BarChart, ListGroup | sessions, subjects, assessments | — | Implemented | E2E + Unit |
| STU-02 | Subject editor | /study/subject-edit?id= | TextField, ColorSwatches | subject | — | Implemented | E2E |
| STU-03 | Subject detail (time, grades, assessments) | /study/subject?id= | StatsCard, ListGroup | subject, sessions, assessments | — | Implemented | Manual |
| STU-04 | Active study timer (survives leaving the screen) | /study/timer | Large timer, pause/resume | active timer (timestamps) | — | Implemented | E2E |
| STU-05 | Log / edit study session | /study/session?id= | Stepper, Chip, DateField | session | — | Implemented | E2E |
| STU-06 | Assessments list (assignments, exams, countdowns) | /study/assessments | ListGroup, Badge | assessments | — | Implemented | E2E |
| STU-07 | Assessment editor (due date, mark, weight) | /study/assessment?id= | TextField, NumberField, Chip | assessment | — | Implemented | E2E + Unit |
| STU-08 | Flashcard deck editor | /study/deck-edit?id= | TextField, Chip | deck | — | Implemented | E2E |
| STU-09 | Flashcard deck (cards, due count) | /study/deck?id= | ListGroup, TextField | deck, cards | — | Implemented | E2E |
| STU-10 | Flashcard editor | /study/card?id= | TextField | card | — | Implemented | Manual |
| STU-11 | Flashcard review (spaced repetition) | /study/review?deck= | Flip card, rating buttons | cards | — | Implemented | E2E + Unit |
| STU-12 | Revision planner | /study/revision | Plan list | exams, availability | Availability engine, AI | Planned (P5) | — |

## AI study tools

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| EDU-01 | AI Study Tools: materials | /education | ListGroup, Badge (weak topics), AiGate | study materials (on this phone only) | — | Implemented | E2E + Unit |
| EDU-02 | Add notes, PDF or photo | /education/add | SegmentedControl, TextField, Chip | material, PDF/photo file on the phone | expo-document-picker, expo-image-picker | Implemented | Unit |
| EDU-03 | Study summary | /education/result?id= (summary) | Card, ListGroup | generated summary | Supabase Edge Function ai-tools → Claude Haiku 5.5 | Implemented | Unit |
| EDU-04 | Make a summary, quiz, flashcards or exam | /education/material?id= | Tool rows, Chip (count), Toggle (weak topics) | material, generated | Supabase Edge Function ai-tools → Claude Haiku 5.5 | Implemented | Unit |
| EDU-05 | Take quiz | /education/result?id= (quiz) | Question card, options | quiz, attempts | — | Implemented | Unit |
| EDU-06 | Quiz results & explanations | /education/result?id= (after Check) | Stat, answer list | attempt | — | Implemented | Unit |
| EDU-07 | Practice exam | /education/result?id= (exam) | Long answers, marking guide | exam, answers | — | Implemented | Unit |
| EDU-08 | Exam marking feedback (AI feedback, not an official mark) | /education/result?id= (Mark my answer) | Card, Badge | marking | Supabase Edge Function ai-tools → Claude Haiku 5.5 | Implemented | Unit |
| EDU-09 | AI flashcards saved to a Study deck | /education/result?id= (flashcards) → /study/deck?id= | Card list, Button | decks, cards | — | Implemented | Unit |
| EDU-10 | Flashcard review (spaced repetition) | /study/review?deck= (same as STU-11) | Flip card | cards, review log | — | Implemented | E2E + Unit |
| EDU-11 | Weak topics | /education (badges) and /education/material (extra weight) | Badge, Toggle | quiz attempts, marked answers | — | Implemented | Unit |

## Focus & journal

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| FOC-01 | Focus timer (presets, pause, breaks, phone lock) | /focus | Ring timer, Chip, StatsCard, PhoneLockSettings/Status | active session, sessions, phone lock | — | Implemented | E2E + Unit |
| FOC-02 | Focus session editor / history item | /focus/session?id= | Stepper, TextField | session | — | Implemented | Manual |
| FOC-03 | Apps to block (Android app list; iPhone Screen Time picker) | /focus/block-apps | AppPicker (Android: permissions, search, suggestions, toggles; iPhone: FamilyActivityPicker) | chosen apps (this phone only) | Android: modules/focus-lock (Usage access, overlay); iOS Screen Time (needs Apple's Family Controls approval) | Implemented (not yet run on a phone) | Unit |
| JRN-01 | Journal home (prompt of the day, search, streak) | /journal | Card, ListGroup, TextField | entries | — | Implemented | E2E + Unit |
| JRN-03 | Journal lock (Face ID / Touch ID / fingerprint / passcode) | /journal (locked), /settings/privacy | JournalLock, Toggle | journalLocked (this phone only) | expo-local-authentication | Implemented (phone app only; not yet tried on a phone) | Unit + E2E (browser notice) |
| JRN-02 | Write / edit entry (mood, gratitude, prompt) | /journal/entry?id= | Multiline editor, RatingPicker | entry | — | Implemented | E2E |
| JRN-03 | Journal lock (passcode / Face ID) | /journal (gate) | — | — | expo-local-authentication | Planned (later) | — |

## Gym

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| GYM-01 | Gym overview (week, streak, routines, history) | /gym | StatsCard, Heatmap, ListGroup | workouts, routines | — | Implemented | E2E + Unit |
| GYM-02 | Exercise library + search (47 built-in + custom) | /gym/exercises | TextField, Chip, ExerciseList | exercises | — | Implemented | E2E |
| GYM-03 | Exercise detail: How to (verified true-3D demonstration — bench press, glute bridge, single-leg box squat, dumbbell curl, back squat, push-up, deadlift, overhead press, dumbbell row, lateral raise, Romanian deadlift, Bulgarian split squat, pull-up, barbell row, hip thrust, lat pulldown, leg press; others say '3D demonstration in production' — with play/pause, restart, 0.5×/1×/1.5× speed, phase progress bar (tap to seek), loop, muscle toggle, automatic 3/4-side-front camera plus drag to turn, full screen; steps, tips, mistakes, muscle map) + Progress (records, estimated 1RM, history) | /gym/exercise?id=&tab= | SegmentedControl, ExerciseDemo, MuscleMap, StatsCard, BarChart | exercise guides, workouts | — | Implemented | E2E + Unit |
| GYM-04 | Custom exercise editor | /gym/exercise-edit?id= | TextField, Chip | exercise | — | Implemented | Manual |
| GYM-05 | Routine builder | /gym/routine-edit?id= | ExercisePickerSheet, Stepper | routine | — | Implemented | Manual |
| GYM-06 | Active workout logger + rest timer + summary | /gym/workout | Set table, rest timer, PR badges | active workout | — | Implemented | E2E + Unit |
| GYM-08 | Progress photos (private grid, pose filter, add sheet) | /gym/photos | PhotoTile, Chip, Sheet, DateField | progress photos (private, on device) | — | Implemented | E2E + Unit |
| GYM-09 | Progress photo detail (edit, delete) | /gym/photo?id= | PhotoImage, TextField | progress photo | — | Implemented | E2E |
| GYM-10 | Before & after compare | /gym/compare?a=&b= | PhotoImage, thumbnail strips | progress photos | — | Implemented | E2E + Unit |
| GYM-07 | Body measurements | /gym/measurements | Chart, form | measurements (private) | — | Planned (later) | — |

## Nutrition

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| NUT-01 | Nutrition day (calories, macros, water, meals) | /nutrition | ProgressRing, ProgressBar, DayNav | food logs, water, targets | — | Implemented | E2E + Unit |
| NUT-02 | Add / edit food (per serving × servings) | /nutrition/food?id= | NumberField, Chip | food log | — | Implemented | E2E |
| NUT-03 | Saved foods | /nutrition/foods | ListGroup | saved foods | — | Implemented | E2E |
| NUT-04 | Nutrition targets | /nutrition/targets | NumberField | targets | — | Implemented | Manual |
| NUT-05 | Food database search | /nutrition/search | Search list | foods | Food database API | Planned (later) 🔒 | — |
| NUT-06 | Barcode scanner | /nutrition/scan | Camera view | — | expo-camera, barcode DB | Planned (later) 🔒 | — |
| NUT-07 | Photo food estimate (editable, estimates only) | /nutrition/photo | Camera, editable estimate, Chip | photo (not kept), food logs | Supabase Edge Function ai-tools → Claude Haiku 5.5 | Implemented | Unit |

## Sports, recovery & sleep

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| SPT-01 | Sports overview (load, ACWR, record, fixtures) | /sports | StatsCard, BarChart, ListGroup | sports, sessions, fixtures | — | Implemented | E2E + Unit |
| SPT-02 | Sport editor | /sports/sport-edit?id= | TextField, ColorSwatches | sport | — | Implemented | E2E |
| SPT-03 | Training / match session (RPE) | /sports/session?id= | Stepper, RatingPicker | session | — | Implemented | E2E + Unit |
| SPT-04 | Fixture editor (adds to Planner) | /sports/fixture?id= | DateField, TimeField, Toggle | fixture | Planner | Implemented | E2E |
| SPT-05 | Season planner / teams | /sports/season | Timeline | season | — | Planned (later) | — |
| REC-01 | Recovery overview (readiness, trend, injuries, phone health) | /recovery | StatsCard, BarChart, PhoneHealthCard | check-ins, injuries, sleep, phone health | Sleep, Apple Health / Health Connect | Implemented | E2E + Unit |
| REC-02 | Daily check-in | /recovery/check-in | RatingPicker ×3 | check-in | — | Implemented | E2E |
| REC-03 | Injury editor | /recovery/injury-edit?id= | Chip, DateField | injury (private) | — | Implemented | E2E |
| REC-04 | Injury detail (pain trend, rehab, notes) | /recovery/injury?id= | BarChart, ListGroup | injury | — | Implemented | Manual |
| SLP-01 | Sleep overview (consistency, debt, history) | /sleep | Card, StatsCard, BarChart | sleep logs | Planner sleep window | Implemented | E2E + Unit |
| SLP-02 | Log / edit night | /sleep/log?id= | TimeField, RatingPicker | sleep log | — | Implemented | E2E |
| SLP-03 | Apple Health / Health Connect (sleep, heart rate, HRV, steps, workouts) | /settings/health | ListGroup, Button, ConfirmDialog | phone health (device-only) | HealthKit / Health Connect (read-only) | Implemented 🔒 | Unit + E2E (web); not yet on a phone |

## Finances & business

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| FIN-01 | Money overview (month in/out/left, budgets, due recurring) | /finances | StatsCard, BarChart, ProgressRow | transactions, budgets, recurring | — | Implemented | E2E + Unit |
| FIN-02 | Transactions list + search | /finances/transactions | TextField, TxRow | transactions | — | Implemented | E2E |
| FIN-03 | Add / edit transaction | /finances/transaction?id= | NumberField, CategoryPicker | transaction | — | Implemented | E2E |
| FIN-04 | Budgets | /finances/budget | CategoryPicker, NumberField | budgets | — | Implemented | E2E + Unit |
| FIN-05 | Savings goal editor | /finances/goal-edit?id= | NumberField, DateField | savings goal | — | Implemented | E2E |
| FIN-06 | Savings goal detail (contributions, monthly needed) | /finances/goal?id= | ProgressRing, ListGroup | goal, contributions | — | Implemented | E2E + Unit |
| FIN-07 | Recurring payments & subscriptions | /finances/recurring | ListGroup | recurring | — | Implemented | E2E + Unit |
| FIN-08 | Recurring editor (skip next) | /finances/recurring-edit?id= | Chip, DateField | recurring | — | Implemented | E2E |
| FIN-09 | Money settings (currency, custom categories) | /finances/settings | Chip, TextField | currency, categories | — | Implemented | Manual |
| FIN-10 | Bank connection | /finances/bank | — | — | Open Banking / CDR | Planned (later) 🔒 | — |
| BUS-01 | Business overview | /business | Cards, StatsCard | projects | — | Implemented | E2E + Unit |
| BUS-02 | Project editor | /business/project-edit?id= | TextField, ColorSwatches | project | — | Implemented | E2E |
| BUS-03 | Project detail (profit, margin, per hour, milestones, timer) | /business/project?id= | StatsCard, BarChart, checklist | entries, milestones, sessions | — | Implemented | E2E + Unit |
| BUS-04 | Revenue / expense entry | /business/entry?id= | NumberField | entry | — | Implemented | E2E |
| BUS-05 | Work session (log time) | /business/session?id= | Stepper | work session | — | Implemented | E2E |
| BUS-06 | Invoices | /business/invoices | — | — | — | Planned (later) | — |

## Groups & challenges

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| GRP-01 | My groups (sign-in and birth-year gates) | /groups | ListGroup, Notice (extra safety), BirthYear card | memberships, age band | Supabase RPC my_group_status | Implemented | E2E + Unit + SQL |
| GRP-02 | Create group | /groups/new | TextField, kind chips | group | Supabase RPC create_group | Implemented | E2E + SQL |
| GRP-03 | Group home: progress, goals, leaderboard | /groups/group?id= | SegmentedControl, Cards, ProgressRow | shared weekly totals, goals | Supabase RPC group_board, group_goal_progress | Implemented | E2E + Unit + SQL |
| GRP-04 | Members & roles (make admin/owner, mute, remove, ban) | /groups/group?id= (Members tab) | ListGroup, Sheet, ConfirmDialog | memberships | Supabase RPC group_member_list, set_member_role, mute_member, remove_member | Implemented | E2E + SQL |
| GRP-05 | Invite codes / join by code | /groups/invite?id=, /groups/join | Chips, Share sheet, TextField | invites | Supabase RPC create_invite, preview_invite, join_group | Implemented | E2E + Unit + SQL |
| GRP-06 | What I share with this group | /groups/sharing?id= | Toggle per metric | share grants, weekly totals | Supabase RPC set_share, publish_metrics | Implemented | E2E + Unit + SQL |
| GRP-07 | Group chat (word filter, contact-detail block for under-18s) | /groups/group?id= (Chat tab) | Message list, polling every 5 s | messages | Supabase RPC group_chat, send_message, delete_message | Implemented | E2E + SQL |
| GRP-08 | Shared resources | /groups/resources | File list | resources | Storage | Planned (P6b) | — |
| GRP-09 | Report / block | /groups/report, /settings/blocked | ListGroup, TextField | reports, blocks | Supabase RPC report_content; founder's moderation_queue | Implemented | E2E + SQL |
| GRP-10 | Group goal editor | /groups/goal?id= | Chips, NumberField | group goals | Supabase RPC create_group_goal | Implemented | E2E + Unit |
| GRP-11 | Group settings (chat, leaderboard, delete) | /groups/settings?id= | Toggle, ConfirmDialog | group | Supabase RPC update_group, delete_group | Implemented | SQL |
| CHL-01 | Challenges overview + preset gallery | /challenges | Card, ProgressBar, Badge | challenges | — | Implemented | E2E |
| CHL-02 | Create / edit challenge (rules, length, strict mode) | /challenges/edit?id=&preset= | TextField, Stepper, Toggle | challenge | — | Implemented | E2E + Unit |
| CHL-03 | Challenge detail (daily checklist, day grid, restart) | /challenges/challenge?id= | RuleCheck, ProgressRing, Heatmap | challenge | Templates | Implemented | E2E + Unit |
| CHL-04 | Group challenges & leaderboard (opt-in, non-sensitive) | /challenges/[id]/leaderboard | Ranked list | participants | Supabase | Planned (P6) | — |

## ALLWARD AI

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| AI-01 | Assistant chat | /ai (in the AI tab) | Message list, composer, quick prompts | chat kept on the phone; allowed-feature summary | Supabase Edge Function ai-chat → Claude Haiku 5.5 | Implemented | E2E + unit |
| AI-02 | Suggestions to add (review, add or dismiss) | /ai (cards under a reply) | ProposalCard, Badge | suggestions on the reply; events, tasks, habits, goals | — | Implemented | Unit |
| AI-03 | Plan my day / week | /ai (Plan my day, Find free time) | Chat + suggestion cards | calendar, tasks, free time (if allowed) | Supabase Edge Function ai-chat → Claude Haiku 5.5 | Implemented | Unit |
| AI-04 | Weekly review | /weekly-review | Card, ListGroup | allowed features; saved reviews on the phone | Supabase Edge Function ai-tools → Claude Haiku 5.5 | Implemented | E2E + Unit |
| AI-05 | AI usage & limits | /ai (allowance line under the composer) | Caption | ai_usage, ai_plan_limits (ai_quota) | Supabase | Implemented (daily count and reset time; a full usage page comes later) | E2E + SQL |

## Custom trackers, templates & analytics

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| CUS-01 | Trackers overview (today, goals, quick tick) | /trackers | Card, ProgressBar | trackers, entries | — | Implemented | E2E + Unit |
| CUS-02 | Tracker builder (6 types, units, goals) | /trackers/edit?id= | Chip, SegmentedControl, NumberField | tracker | — | Implemented | E2E |
| CUS-03 | Tracker detail (streak, chart, history) | /trackers/tracker?id= | StatsCard, BarChart, ListGroup | tracker, entries | — | Implemented | E2E + Unit |
| CUS-04 | Log / edit tracker entry | /trackers/entry?tracker=&id= | NumberField, RatingPicker, DateField | entry | — | Implemented | E2E |
| TPL-01 | Template library + apply sheet | /templates?kind= | Chip, Card, Sheet | built-in + saved templates | Habits, Gym, Challenges, Money, Trackers | Implemented | E2E + Unit |
| TPL-02 | Save your own template | /templates/save | Chip, Toggle, TextField | current setups | Habits, Gym, Challenges, Money, Trackers | Implemented | E2E + Unit |
| ANL-01 | Analytics (week/month comparisons + automatic life report) | /analytics | SegmentedControl, ListGroup, Card | all enabled features' records | — | Implemented | E2E + Unit |
| ANL-02 | Yearly review | /analytics/year | Charts | all records | — | Planned (later) | — |

## Settings & account

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| SET-01 | Settings home | /settings | ListGroup, profile card | preferences | — | Implemented | E2E |
| SET-02 | Feature management | /settings/features | FeaturePickCard | enabledFeatures | — | Implemented | E2E |
| SET-03 | Appearance (mode, accent, hex, reset) | /settings/appearance | AppearanceEditor | appearance | — | Implemented | E2E |
| SET-04 | Notifications (permission, categories, daily time, bedtime & workout reminders, quiet hours, coming up, test) | /settings/notifications | Toggle, TimeField, WeekdayPicker, Chip | notifications, all reminder sources | expo-notifications (local) | Implemented | E2E + unit |
| SET-05 | AI data permissions, delete chat, turn AI off | /settings/ai | Toggle per feature, ConfirmDialog | aiPermissions, ai chat | — | Implemented | E2E |
| SET-06 | Data & privacy (export, erase) | /settings/privacy | ListGroup, ConfirmDialog | all | Share sheet | Implemented | Manual |
| SET-07 | Account, backup & subscription | /settings/account | TextField, ListGroup, Toggle, ConfirmDialog | profile, session, backup status, entitlement | Supabase (backups); RevenueCat (P8) | Implemented (purchases P8) | E2E |
| SET-08 | Paywall / plans | /paywall | Plan cards | offerings | RevenueCat, StoreKit, Play Billing | Planned (P8) | — |
| SET-09 | Restore purchases | /settings/account (action) | Button | entitlement | RevenueCat | Planned (P8) | — |
| SET-10 | Integrations (calendar, WHOOP and other wearables) | /settings/integrations | ListGroup | connections | Google, Apple calendars, WHOOP | Planned (P7) | — |
| SET-11 | Delete account | /settings/delete-account | Toggle, ConfirmDialog | account, backup, device data | Supabase Edge Function delete-account | Implemented | E2E |
