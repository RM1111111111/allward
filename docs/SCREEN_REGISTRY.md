# ALLWARD — Screen Registry

Generated from `docs/screen_registry_source.py`. Edit that file and re-run it to update this page.

**154 screens and detailed views** · **32 implemented** · **122 planned**

Status meanings: **Implemented** = a real, reachable screen backed by stored data. **Planned (Pn)** = designed and scheduled for roadmap phase *n*; not built. Tested: **E2E** = covered by `npm run test:e2e`, **Unit** = calculations covered by `npm test`, **Manual** = checked by hand only, **—** = not tested.

A feature counts as complete only when all of its screens are Implemented and tested. A designed dashboard alone does not count.


## Core & auth

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| AUTH-01 | Welcome | /welcome | Wordmark, AccentGlow, Button | — | — | Implemented | E2E |
| AUTH-02 | Sign in / create account | /sign-in | TextField, SegmentedControl, Notice | email, password | Supabase Auth (not connected) | Implemented (UI; cloud auth pending) | Manual |
| AUTH-03 | Forgot password | /sign-in/reset | TextField, Button | email | Supabase Auth | Planned (P1b) | — |
| AUTH-04 | Email verification | /sign-in/verify | EmptyState | — | Supabase Auth | Planned (P1b) | — |
| AUTH-05 | Sign in with Apple / Google | /sign-in | Button | — | Apple, Google OAuth | Planned (P1b) | — |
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
| ONB-05 | Notification permission | /onboarding/notifications | Notice, Button | notifications | expo-notifications | Planned (P7) | — |

## Navigation tabs

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| TAB-01 | Home dashboard | /home | WidgetView ×7, quick actions | all enabled features | — | Implemented | E2E |
| TAB-02 | Track library | /track | FeatureTile, TextField search | registry, summaries | — | Implemented | E2E |
| TAB-03 | Planner (day / month) | /planner | WeekStrip, MonthGrid, DayAgenda, Stat | events, tasks, schedule | — | Implemented | E2E |
| TAB-04 | Groups | /groups | ListGroup, Notice | — | Supabase (P6) | Implemented (status only — feature P6) | E2E |
| TAB-05 | ALLWARD AI | /ai | ListGroup, Notice | aiPermissions | AI provider (P5) | Implemented (status only — feature P5) | E2E |
| TAB-06 | Dashboard editor | /dashboard-edit | Card, Toggle, SegmentedControl, IconButton | dashboard | — | Implemented | E2E |
| TAB-07 | Planned-feature detail | /feature/[id] | Notice, Card, Button | registry | — | Implemented | E2E |

## Habits

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| HAB-01 | Habits overview (day + all) | /habits | WeekStrip, ProgressRing, HabitRow | habits, completions | — | Implemented | E2E |
| HAB-02 | Create / edit habit | /habits/edit?id= | TextField, SegmentedControl, WeekdayPicker, ColorSwatches, TimeField, DateField | habit | — | Implemented | E2E |
| HAB-03 | Habit detail & statistics | /habits/[id] | Stat, Heatmap, BarChart, history grid | habit, completions, linked goals | — | Implemented | E2E + Unit |
| HAB-04 | Routines (morning/evening builder) | /habits/routines | List, drag order | routines | — | Planned (P2) | — |
| HAB-05 | Habit templates | /templates?type=habit | Card | templates | — | Planned (P7) | — |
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
| STU-01 | Study dashboard | /study | Stat, BarChart, subject list | sessions, subjects | — | Planned (P2) | — |
| STU-02 | Subjects list & editor | /study/subjects | ListGroup, ColorSwatches | subjects | — | Planned (P2) | — |
| STU-03 | Active study timer | /study/timer | Large timer, Pomodoro toggle | active session | Background timer | Planned (P2) | — |
| STU-04 | Session history | /study/sessions | List, filters | sessions | — | Planned (P2) | — |
| STU-05 | Assignments | /study/assignments | List, DateField | assignments | Calendar | Planned (P2) | — |
| STU-06 | Assessments & exams + countdown | /study/exams | Countdown card | assessments | Calendar | Planned (P2) | — |
| STU-07 | Grades | /study/grades | Table, charts | grades | — | Planned (P2) | — |
| STU-08 | Revision planner | /study/revision | Plan list | exams, availability | Availability engine, AI | Planned (P2/P5) | — |
| STU-09 | Study statistics | /study/stats | BarChart, Stat | sessions | — | Planned (P2) | — |

## AI study tools

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| EDU-01 | Document library | /ai/documents | List, upload button | documents | Supabase Storage | Planned (P5) | — |
| EDU-02 | Upload document | /ai/documents/upload | File picker, progress | file | expo-document-picker, Storage | Planned (P5) | — |
| EDU-03 | Document summary | /ai/documents/[id] | Markdown viewer | summary | AI service | Planned (P5) | — |
| EDU-04 | Quiz generator setup | /ai/quiz/new | Chip, Stepper | document | AI service | Planned (P5) | — |
| EDU-05 | Take quiz | /ai/quiz/[id] | Question card, options | quiz | — | Planned (P5) | — |
| EDU-06 | Quiz results & explanations | /ai/quiz/[id]/results | Stat, answer list | attempt | — | Planned (P5) | — |
| EDU-07 | Practice exam | /ai/exam/[id] | Timer, long answers | exam | AI marking | Planned (P5) | — |
| EDU-08 | Exam marking feedback | /ai/exam/[id]/feedback | Rubric list | feedback | AI service | Planned (P5) | — |
| EDU-09 | Flashcard decks | /ai/flashcards | Deck list | decks | — | Planned (P5) | — |
| EDU-10 | Flashcard review (spaced repetition) | /ai/flashcards/[id]/review | Flip card | cards, review log | — | Planned (P5) | — |
| EDU-11 | Weak topics | /ai/weak-topics | List, ProgressBar | attempts | — | Planned (P5) | — |

## Focus & journal

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| FOC-01 | Focus timer | /focus | Large ring timer | session | Background timer | Planned (P2) | — |
| FOC-02 | Focus history & stats | /focus/history | BarChart, list | sessions | — | Planned (P2) | — |
| FOC-03 | App blocking / screen time | /focus/blocking | ListRow | — | iOS Screen Time API, Android | Planned (P7, platform permitting) | — |
| JRN-01 | Journal home | /journal | Entry list, prompt card | entries | — | Planned (P2) | — |
| JRN-02 | Write / edit entry | /journal/entry?id= | Multiline editor, mood | entry | — | Planned (P2) | — |
| JRN-03 | Prompts manager | /journal/prompts | ListGroup | prompts | — | Planned (P2) | — |

## Gym

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| GYM-01 | Gym dashboard | /gym | Stat, recent workouts | sessions | — | Planned (P3) | — |
| GYM-02 | Exercise library + search | /gym/exercises | Search, filter chips | exercises | Licensed exercise dataset | Planned (P3) | — |
| GYM-03 | Exercise detail & progression | /gym/exercises/[id] | Line chart, PR list | sets | — | Planned (P3) | — |
| GYM-04 | Custom exercise editor | /gym/exercises/edit | TextField, Chip | exercise | — | Planned (P3) | — |
| GYM-05 | Routines list | /gym/routines | Card list | routines | — | Planned (P3) | — |
| GYM-06 | Routine builder | /gym/routines/edit | Reorderable list | routine | — | Planned (P3) | — |
| GYM-07 | Active workout logger | /gym/workout | Set table, rest timer, previous values | active session | Event bus | Planned (P3) | — |
| GYM-08 | Workout summary | /gym/workout/summary | Stat, PR badges | session | — | Planned (P3) | — |
| GYM-09 | Workout history | /gym/history | Calendar list | sessions | — | Planned (P3) | — |
| GYM-10 | Workout detail & edit | /gym/history/[id] | Set table | session | — | Planned (P3) | — |
| GYM-11 | Personal records | /gym/records | List | PRs | — | Planned (P3) | — |
| GYM-12 | Body measurements | /gym/measurements | Chart, form | measurements (private) | — | Planned (P3) | — |

## Nutrition

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| NUT-01 | Nutrition dashboard (calories, macros, water) | /nutrition | ProgressRing ×4 | entries, goals | — | Planned (P3) | — |
| NUT-02 | Meal diary (day) | /nutrition/diary | Meal sections | entries | — | Planned (P3) | — |
| NUT-03 | Food search | /nutrition/search | Search list | foods | Food database API | Planned (P3) | — |
| NUT-04 | Barcode scanner | /nutrition/scan | Camera view | — | expo-camera, barcode DB | Planned (P3) | — |
| NUT-05 | Photo food recognition (estimate) | /nutrition/photo | Camera, editable estimate | photo | AI vision | Planned (P5) | — |
| NUT-06 | Food entry editor | /nutrition/entry | Portion stepper | entry | — | Planned (P3) | — |
| NUT-07 | Saved meals & recipes | /nutrition/saved | List | recipes | — | Planned (P3) | — |
| NUT-08 | Hydration log | /nutrition/water | Quick-add buttons | hydration | — | Planned (P3) | — |
| NUT-09 | Nutrition goals | /nutrition/goals | TextField | targets | — | Planned (P3) | — |
| NUT-10 | Nutrition statistics | /nutrition/stats | BarChart | entries | — | Planned (P3) | — |

## Sports, recovery & sleep

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| SPT-01 | Sports dashboard | /sports | Upcoming fixtures, workload | sports data | — | Planned (P3) | — |
| SPT-02 | Athlete profile | /sports/profile | Form | athlete profile | — | Planned (P3) | — |
| SPT-03 | Sports & teams manager | /sports/teams | ListGroup | sports, teams | — | Planned (P3) | — |
| SPT-04 | Training log & editor | /sports/training | Form, RPE slider | training sessions | Calendar | Planned (P3) | — |
| SPT-05 | Fixtures & matches | /sports/fixtures | List | matches | Calendar | Planned (P3) | — |
| SPT-06 | Match detail & performance | /sports/matches/[id] | Stats form | performance | — | Planned (P3) | — |
| SPT-07 | Season planner | /sports/season | Timeline | season | — | Planned (P3) | — |
| SPT-08 | Training workload | /sports/workload | Chart (acute:chronic) | sessions | — | Planned (P3) | — |
| SPT-09 | Athlete schedule (AI) | /sports/schedule | Proposal review | availability | Availability engine, AI | Planned (P5) | — |
| REC-01 | Recovery check-in | /recovery | Sliders (soreness, fatigue, energy) | recovery entries | — | Planned (P3) | — |
| REC-02 | Recovery history | /recovery/history | Chart | entries | — | Planned (P3) | — |
| REC-03 | Injury journal | /recovery/injuries | List, editor | injuries (private) | — | Planned (P3) | — |
| REC-04 | Rehab exercises log | /recovery/rehab | Checklist | rehab logs | — | Planned (P3) | — |
| SLP-01 | Sleep log | /sleep | TimeField, quality | sleep entries | — | Planned (P3) | — |
| SLP-02 | Sleep history & consistency | /sleep/history | BarChart | sleep entries | HealthKit/Health Connect (P7) | Planned (P3) | — |

## Finances & business

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| FIN-01 | Finance dashboard (cash flow) | /finances | Stat, BarChart | transactions | — | Planned (P4) | — |
| FIN-02 | Transactions list | /finances/transactions | Grouped list, filters | transactions | — | Planned (P4) | — |
| FIN-03 | Add / edit transaction | /finances/transaction | Amount keypad, category chips | transaction | — | Planned (P4) | — |
| FIN-04 | Categories | /finances/categories | ListGroup | categories | — | Planned (P4) | — |
| FIN-05 | Budgets | /finances/budgets | ProgressBar list | budgets | — | Planned (P4) | — |
| FIN-06 | Savings goals | /finances/savings | ProgressRing | savings goals | Goals | Planned (P4) | — |
| FIN-07 | Recurring payments & subscriptions | /finances/recurring | List | recurring | — | Planned (P4) | — |
| FIN-08 | Financial analytics | /finances/stats | Charts | transactions | — | Planned (P4) | — |
| BUS-01 | Business projects | /business | Project cards | projects | — | Planned (P4) | — |
| BUS-02 | Project dashboard (revenue, expenses, profit) | /business/[id] | Stat, chart | business transactions | — | Planned (P4) | — |
| BUS-03 | Business transaction editor | /business/[id]/transaction | Form | transaction | — | Planned (P4) | — |
| BUS-04 | Milestones & tasks | /business/[id]/tasks | Checklist | tasks | Planner | Planned (P4) | — |
| BUS-05 | Work sessions | /business/[id]/sessions | Timer, list | sessions | Focus | Planned (P4) | — |
| BUS-06 | Business reports | /business/[id]/report | Charts | history | — | Planned (P4) | — |

## Groups & challenges

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| GRP-01 | My groups | /groups | Group list | memberships | Supabase | Planned (P6) | — |
| GRP-02 | Create group | /groups/new | Form, type chips | group | Supabase | Planned (P6) | — |
| GRP-03 | Group home (activity, shared goals) | /groups/[id] | Feed, cards | group data | Supabase Realtime | Planned (P6) | — |
| GRP-04 | Members & roles | /groups/[id]/members | ListGroup | memberships | — | Planned (P6) | — |
| GRP-05 | Invite / join by code | /groups/join | TextField, share sheet | invitations | Deep links | Planned (P6) | — |
| GRP-06 | What I share with this group | /groups/[id]/sharing | Toggles per metric | share grants | — | Planned (P6) | — |
| GRP-07 | Group chat | /groups/[id]/chat | Message list | messages | Realtime, moderation | Planned (P6) | — |
| GRP-08 | Shared resources | /groups/[id]/resources | File list | resources | Storage | Planned (P6) | — |
| GRP-09 | Report / block | /groups/report | Form | reports | Moderation queue | Planned (P6) | — |
| CHL-01 | Challenges list | /challenges | Cards | challenges | — | Planned (P6) | — |
| CHL-02 | Create challenge (rules, duration, linked trackers) | /challenges/new | Multi-step form | challenge | Event bus | Planned (P6) | — |
| CHL-03 | Challenge detail & daily checklist | /challenges/[id] | Checklist, ProgressRing | progress | — | Planned (P6) | — |
| CHL-04 | Leaderboard (opt-in, non-sensitive) | /challenges/[id]/leaderboard | Ranked list | participants | — | Planned (P6) | — |

## ALLWARD AI

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| AI-01 | Assistant chat | /ai/chat | Message list, composer | conversations | AI service | Planned (P5) | — |
| AI-02 | Proposed action review | /ai/proposals/[id] | Diff, approve/edit/reject | ai_proposals | — | Planned (P5) | — |
| AI-03 | Plan my day / week | /ai/plan | Timeline proposal | availability | AI + availability engine | Planned (P5) | — |
| AI-04 | Weekly life report | /ai/report | Stats + narrative | analytics | AI service | Planned (P5) | — |
| AI-05 | AI usage & limits | /settings/ai/usage | ProgressBar | usage records | — | Planned (P5) | — |

## Custom trackers, templates & analytics

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| CUS-01 | Custom trackers list | /trackers | Cards | definitions | — | Planned (P7) | — |
| CUS-02 | Tracker builder | /trackers/new | Field-type picker | definition | — | Planned (P7) | — |
| CUS-03 | Tracker log & history | /trackers/[id] | Entry form, chart | entries | — | Planned (P7) | — |
| TPL-01 | Template library | /templates | Grid | templates | — | Planned (P7) | — |
| TPL-02 | Template detail / apply | /templates/[id] | Preview, Button | template | — | Planned (P7) | — |
| ANL-01 | Analytics overview (day/week/month/year) | /analytics | Charts, comparisons | all records | — | Planned (P2) | — |
| ANL-02 | Per-tracker analytics | /analytics/[feature] | Charts | feature records | — | Planned (P2) | — |

## Settings & account

| ID | Screen | Route | Components | Data | Integrations | Status | Tested |
|---|---|---|---|---|---|---|---|
| SET-01 | Settings home | /settings | ListGroup, profile card | preferences | — | Implemented | E2E |
| SET-02 | Feature management | /settings/features | FeaturePickCard | enabledFeatures | — | Implemented | E2E |
| SET-03 | Appearance (mode, accent, hex, reset) | /settings/appearance | AppearanceEditor | appearance | — | Implemented | E2E |
| SET-04 | Notifications (categories, quiet hours) | /settings/notifications | Toggle, TimeField | notifications | expo-notifications (P7) | Implemented (prefs saved; delivery P7) | Manual |
| SET-05 | AI data permissions | /settings/ai | Toggle per feature | aiPermissions | — | Implemented | Manual |
| SET-06 | Data & privacy (export, erase) | /settings/privacy | ListGroup, ConfirmDialog | all | Share sheet | Implemented | Manual |
| SET-07 | Account & subscription | /settings/account | TextField, Card, Notice | profile, entitlement | RevenueCat (P8) | Implemented (purchases P8) | Manual |
| SET-08 | Paywall / plans | /paywall | Plan cards | offerings | RevenueCat, StoreKit, Play Billing | Planned (P8) | — |
| SET-09 | Restore purchases | /settings/account (action) | Button | entitlement | RevenueCat | Planned (P8) | — |
| SET-10 | Integrations (calendar, health, wearables) | /settings/integrations | ListGroup | connections | Google, Apple, Health | Planned (P7) | — |
| SET-11 | Delete cloud account | /settings/account/delete | ConfirmDialog | account | Supabase (server function) | Planned (P1b) | — |
