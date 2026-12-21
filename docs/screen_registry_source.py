"""
Source for docs/SCREEN_REGISTRY.md. Edit the rows here, then run:
    python3 docs/screen_registry_source.py
Status: Implemented = real, working screen in the app. Planned (Pn) = designed, not built.
Tested: E2E = covered by tests/e2e/journey.js · Unit = logic covered by Jest · Manual = checked by hand · — = not tested.
"""
I, P = "Implemented", "Planned"
S = []  # (feature, id, name, route, components, data, integrations, status, tested)
def add(feature, rows):
    for r in rows: S.append((feature,) + r)

add("Core & auth", [
 ("AUTH-01","Welcome","/welcome","Wordmark, AccentGlow, Button","—","—",I,"E2E"),
 ("AUTH-02","Sign in / create account","/sign-in","TextField, SegmentedControl, Notice","email, password, display name","Supabase Auth (email + password)",I,"E2E"),
 ("AUTH-03","Forgot password","/sign-in/reset","TextField, Button","email","Supabase Auth",P+" (P1b)","—"),
 ("AUTH-04","Email verification","/sign-in (notice)","Notice","—","Supabase Auth confirmation email",I+" (link opens in browser; branded email + custom SMTP before launch)","E2E"),
 ("AUTH-05","Sign in with Apple / Google","/sign-in","Button","—","Apple, Google OAuth",P+" (P1b; needs Apple Developer + Google setup)","—"),
 ("AUTH-06","Keep phone data or use backup","/account-sync","Card, Button, ConfirmDialog","all backed-up stores","Supabase (backups table)",I,"E2E"),
 ("CORE-01","Entry gate / redirect","/","Redirect","onboardingComplete","—",I,"E2E"),
 ("CORE-02","Not found","/+not-found","EmptyState","—","—",I+" (router default)","E2E"),
 ("CORE-03","Age & consent check","/onboarding/age","TextField, Notice","birth year","—",P+" (pre-launch; legal review)","—"),
])
add("Onboarding", [
 ("ONB-01","Name","/onboarding","StepHeader, TextField","profile","—",I,"E2E"),
 ("ONB-02","Feature selection (all 18)","/onboarding/features","FeaturePickCard, SectionHeader","enabledFeatures","Feature registry",I,"E2E"),
 ("ONB-03","Appearance","/onboarding/appearance","AppearanceEditor","appearance","—",I,"E2E"),
 ("ONB-04","Schedule basics (school, sleep)","/onboarding/schedule","TimeField, WeekdayPicker","schedule, events","—",P+" (P2)","—"),
 ("ONB-05","Notification permission","/onboarding/notifications","Notice, Button","notifications","expo-notifications","Not needed — asked in context (first reminder, or Settings → Notifications)","Unit"),
])
add("Navigation tabs", [
 ("TAB-01","Home dashboard","/home","WidgetView ×19, quick actions","all enabled features","—",I,"E2E"),
 ("TAB-02","Track library","/track","FeatureTile, TextField search","registry, summaries","—",I,"E2E"),
 ("TAB-03","Planner (day / month)","/planner","WeekStrip, MonthGrid, DayAgenda, Stat","events, tasks, schedule","—",I,"E2E"),
 ("TAB-04","Groups","/groups","ListGroup, Notice","—","Supabase (P6)",I+" (status only — feature P6)","E2E"),
 ("TAB-05","ALLWARD AI (consent, sign-in, chat)","/ai","ChatBubble, ThinkingBubble, ListGroup, ConfirmDialog","ai chat (on phone), aiPermissions, ai_quota","Supabase Edge Function ai-chat → Claude Haiku 5.5",I,"E2E + unit"),
 ("TAB-06","Dashboard editor","/dashboard-edit","Card, Toggle, SegmentedControl, IconButton","dashboard","—",I,"E2E"),
 ("TAB-07","Planned-feature detail","/feature/[id]","Notice, Card, Button","registry","—",I,"E2E"),
])
add("Habits", [
 ("HAB-01","Habits overview (day + all)","/habits","WeekStrip, ProgressRing, HabitRow","habits, completions","—",I,"E2E"),
 ("HAB-02","Create / edit habit","/habits/edit?id=","TextField, SegmentedControl, WeekdayPicker, ColorSwatches, TimeField, DateField","habit","—",I,"E2E"),
 ("HAB-03","Habit detail & statistics","/habits/[id]","Stat, Heatmap, BarChart, history grid","habit, completions, linked goals","—",I,"E2E + Unit"),
 ("HAB-04","Routines (morning/evening builder)","/habits/routines","List, drag order","routines","—",P+" (P2)","—"),
 ("HAB-05","Habit templates","/templates?kind=habits","Card, Sheet","templates","Templates",I,"E2E"),
 ("HAB-06","Link habit to tracker","/habits/edit (section)","Chip","linked tracker","Event bus",P+" (P3)","—"),
])
add("Goals", [
 ("GOAL-01","Goals overview","/goals","Card, ProgressBar","goals","—",I,"E2E"),
 ("GOAL-02","Create / edit goal","/goals/edit?id=","TextField, SegmentedControl, DateField, Chip","goal","—",I,"E2E"),
 ("GOAL-03","Goal detail (milestones, log, habit link, tasks)","/goals/[id]","ProgressRing, ListGroup, TextField","goal, entries, tasks, habit","Event bus",I,"E2E + Unit"),
 ("GOAL-04","AI goal breakdown","/goals/[id]/breakdown","AI proposal sheet","goal","AI service",P+" (P5)","—"),
 ("GOAL-05","Financial goal link","/goals/edit (section)","Chip","savings goal","Finance",P+" (P4)","—"),
])
add("Calendar & planner", [
 ("PLAN-01","Day view with free time","/planner","DayAgenda, Stat","events, schedule","Availability engine",I,"E2E + Unit"),
 ("PLAN-02","Month view","/planner (Month)","MonthGrid, MonthNav","events","—",I,"Manual"),
 ("PLAN-03","Week view (timeline grid)","/planner (Week)","Timeline grid","events","—",P+" (P2)","—"),
 ("PLAN-04","Create / edit event (recurring, buffers, conflict preview)","/planner/event?id=","Chip, TimeField, WeekdayPicker, Notice","event","Availability engine",I,"E2E + Unit"),
 ("PLAN-05","Create / edit task","/planner/task?id=","TextField, DateField, Chip","task, goals","—",I,"E2E"),
 ("PLAN-06","Timetable builder (school/uni)","/planner/timetable","Grid editor","recurring events","—",P+" (P2)","—"),
 ("PLAN-07","Edit single occurrence of a series","/planner/event (option)","Sheet","exceptions","—",P+" (P2)","—"),
 ("PLAN-08","Availability & sleep settings","/settings/schedule","TimeField, Chip, ListGroup","schedule","—",I,"E2E"),
 ("PLAN-09","AI schedule proposal review","/planner/proposal/[id]","Diff list, approve/edit/reject","ai_proposals","AI service",P+" (P5)","—"),
 ("PLAN-10","Calendar import (Google/Apple)","/settings/integrations/calendar","ListRow","—","Google Calendar API, EventKit",P+" (P7)","—"),
])
add("Study", [
 ("STU-01","Study overview (today, week chart, streak, deadlines)","/study","StatsCard, BarChart, ListGroup","sessions, subjects, assessments","—",I,"E2E + Unit"),
 ("STU-02","Subject editor","/study/subject-edit?id=","TextField, ColorSwatches","subject","—",I,"E2E"),
 ("STU-03","Subject detail (time, grades, assessments)","/study/subject?id=","StatsCard, ListGroup","subject, sessions, assessments","—",I,"Manual"),
 ("STU-04","Active study timer (survives leaving the screen)","/study/timer","Large timer, pause/resume","active timer (timestamps)","—",I,"E2E"),
 ("STU-05","Log / edit study session","/study/session?id=","Stepper, Chip, DateField","session","—",I,"E2E"),
 ("STU-06","Assessments list (assignments, exams, countdowns)","/study/assessments","ListGroup, Badge","assessments","—",I,"E2E"),
 ("STU-07","Assessment editor (due date, mark, weight)","/study/assessment?id=","TextField, NumberField, Chip","assessment","—",I,"E2E + Unit"),
 ("STU-08","Flashcard deck editor","/study/deck-edit?id=","TextField, Chip","deck","—",I,"E2E"),
 ("STU-09","Flashcard deck (cards, due count)","/study/deck?id=","ListGroup, TextField","deck, cards","—",I,"E2E"),
 ("STU-10","Flashcard editor","/study/card?id=","TextField","card","—",I,"Manual"),
 ("STU-11","Flashcard review (spaced repetition)","/study/review?deck=","Flip card, rating buttons","cards","—",I,"E2E + Unit"),
 ("STU-12","Revision planner","/study/revision","Plan list","exams, availability","Availability engine, AI",P+" (P5)","—"),
])
add("AI study tools", [
 ("EDU-01","Document library","/ai/documents","List, upload button","documents","Supabase Storage",P+" (P5)","—"),
 ("EDU-02","Upload document","/ai/documents/upload","File picker, progress","file","expo-document-picker, Storage",P+" (P5)","—"),
 ("EDU-03","Document summary","/ai/documents/[id]","Markdown viewer","summary","AI service",P+" (P5)","—"),
 ("EDU-04","Quiz generator setup","/ai/quiz/new","Chip, Stepper","document","AI service",P+" (P5)","—"),
 ("EDU-05","Take quiz","/ai/quiz/[id]","Question card, options","quiz","—",P+" (P5)","—"),
 ("EDU-06","Quiz results & explanations","/ai/quiz/[id]/results","Stat, answer list","attempt","—",P+" (P5)","—"),
 ("EDU-07","Practice exam","/ai/exam/[id]","Timer, long answers","exam","AI marking",P+" (P5)","—"),
 ("EDU-08","Exam marking feedback","/ai/exam/[id]/feedback","Rubric list","feedback","AI service",P+" (P5)","—"),
 ("EDU-09","Flashcard decks","/ai/flashcards","Deck list","decks","—",P+" (P5)","—"),
 ("EDU-10","Flashcard review (spaced repetition)","/ai/flashcards/[id]/review","Flip card","cards, review log","—",P+" (P5)","—"),
 ("EDU-11","Weak topics","/ai/weak-topics","List, ProgressBar","attempts","—",P+" (P5)","—"),
])
add("Focus & journal", [
 ("FOC-01","Focus timer (presets, pause, breaks)","/focus","Ring timer, Chip, StatsCard","active session, sessions","—",I,"E2E + Unit"),
 ("FOC-02","Focus session editor / history item","/focus/session?id=","Stepper, TextField","session","—",I,"Manual"),
 ("FOC-03","App blocking / screen time","/focus/blocking","ListRow","—","iOS Screen Time API, Android",P+" (P7, platform permitting)","—"),
 ("JRN-01","Journal home (prompt of the day, search, streak)","/journal","Card, ListGroup, TextField","entries","—",I,"E2E + Unit"),
 ("JRN-02","Write / edit entry (mood, gratitude, prompt)","/journal/entry?id=","Multiline editor, RatingPicker","entry","—",I,"E2E"),
 ("JRN-03","Journal lock (passcode / Face ID)","/journal (gate)","—","—","expo-local-authentication",P+" (later)","—"),
])
add("Gym", [
 ("GYM-01","Gym overview (week, streak, routines, history)","/gym","StatsCard, Heatmap, ListGroup","workouts, routines","—",I,"E2E + Unit"),
 ("GYM-02","Exercise library + search (47 built-in + custom)","/gym/exercises","TextField, Chip, ExerciseList","exercises","—",I,"E2E"),
 ("GYM-03","Exercise detail: How to (verified true-3D demonstration — bench press, glute bridge, single-leg box squat, dumbbell curl, back squat, push-up, deadlift, overhead press, dumbbell row, lateral raise, Romanian deadlift, Bulgarian split squat, pull-up, barbell row, hip thrust, lat pulldown, leg press; others say '3D demonstration in production' — with play/pause, restart, 0.5×/1×/1.5× speed, phase progress bar (tap to seek), loop, muscle toggle, automatic 3/4-side-front camera plus drag to turn, full screen; steps, tips, mistakes, muscle map) + Progress (records, estimated 1RM, history)","/gym/exercise?id=&tab=","SegmentedControl, ExerciseDemo, MuscleMap, StatsCard, BarChart","exercise guides, workouts","—",I,"E2E + Unit"),
 ("GYM-04","Custom exercise editor","/gym/exercise-edit?id=","TextField, Chip","exercise","—",I,"Manual"),
 ("GYM-05","Routine builder","/gym/routine-edit?id=","ExercisePickerSheet, Stepper","routine","—",I,"Manual"),
 ("GYM-06","Active workout logger + rest timer + summary","/gym/workout","Set table, rest timer, PR badges","active workout","—",I,"E2E + Unit"),
 ("GYM-08","Progress photos (private grid, pose filter, add sheet)","/gym/photos","PhotoTile, Chip, Sheet, DateField","progress photos (private, on device)","—",I,"E2E + Unit"),
 ("GYM-09","Progress photo detail (edit, delete)","/gym/photo?id=","PhotoImage, TextField","progress photo","—",I,"E2E"),
 ("GYM-10","Before & after compare","/gym/compare?a=&b=","PhotoImage, thumbnail strips","progress photos","—",I,"E2E + Unit"),
 ("GYM-07","Body measurements","/gym/measurements","Chart, form","measurements (private)","—",P+" (later)","—"),
])
add("Nutrition", [
 ("NUT-01","Nutrition day (calories, macros, water, meals)","/nutrition","ProgressRing, ProgressBar, DayNav","food logs, water, targets","—",I,"E2E + Unit"),
 ("NUT-02","Add / edit food (per serving × servings)","/nutrition/food?id=","NumberField, Chip","food log","—",I,"E2E"),
 ("NUT-03","Saved foods","/nutrition/foods","ListGroup","saved foods","—",I,"E2E"),
 ("NUT-04","Nutrition targets","/nutrition/targets","NumberField","targets","—",I,"Manual"),
 ("NUT-05","Food database search","/nutrition/search","Search list","foods","Food database API",P+" (later) 🔒","—"),
 ("NUT-06","Barcode scanner","/nutrition/scan","Camera view","—","expo-camera, barcode DB",P+" (later) 🔒","—"),
 ("NUT-07","Photo food recognition (estimate)","/nutrition/photo","Camera, editable estimate","photo","AI vision",P+" (P5)","—"),
])
add("Sports, recovery & sleep", [
 ("SPT-01","Sports overview (load, ACWR, record, fixtures)","/sports","StatsCard, BarChart, ListGroup","sports, sessions, fixtures","—",I,"E2E + Unit"),
 ("SPT-02","Sport editor","/sports/sport-edit?id=","TextField, ColorSwatches","sport","—",I,"E2E"),
 ("SPT-03","Training / match session (RPE)","/sports/session?id=","Stepper, RatingPicker","session","—",I,"E2E + Unit"),
 ("SPT-04","Fixture editor (adds to Planner)","/sports/fixture?id=","DateField, TimeField, Toggle","fixture","Planner",I,"E2E"),
 ("SPT-05","Season planner / teams","/sports/season","Timeline","season","—",P+" (later)","—"),
 ("REC-01","Recovery overview (readiness, trend, injuries, phone health)","/recovery","StatsCard, BarChart, PhoneHealthCard","check-ins, injuries, sleep, phone health","Sleep, Apple Health / Health Connect",I,"E2E + Unit"),
 ("REC-02","Daily check-in","/recovery/check-in","RatingPicker ×3","check-in","—",I,"E2E"),
 ("REC-03","Injury editor","/recovery/injury-edit?id=","Chip, DateField","injury (private)","—",I,"E2E"),
 ("REC-04","Injury detail (pain trend, rehab, notes)","/recovery/injury?id=","BarChart, ListGroup","injury","—",I,"Manual"),
 ("SLP-01","Sleep overview (consistency, debt, history)","/sleep","Card, StatsCard, BarChart","sleep logs","Planner sleep window",I,"E2E + Unit"),
 ("SLP-02","Log / edit night","/sleep/log?id=","TimeField, RatingPicker","sleep log","—",I,"E2E"),
 ("SLP-03","Apple Health / Health Connect (sleep, heart rate, HRV, steps, workouts)","/settings/health","ListGroup, Button, ConfirmDialog","phone health (device-only)","HealthKit / Health Connect (read-only)",I+" 🔒","Unit + E2E (web); not yet on a phone"),
])
add("Finances & business", [
 ("FIN-01","Money overview (month in/out/left, budgets, due recurring)","/finances","StatsCard, BarChart, ProgressRow","transactions, budgets, recurring","—",I,"E2E + Unit"),
 ("FIN-02","Transactions list + search","/finances/transactions","TextField, TxRow","transactions","—",I,"E2E"),
 ("FIN-03","Add / edit transaction","/finances/transaction?id=","NumberField, CategoryPicker","transaction","—",I,"E2E"),
 ("FIN-04","Budgets","/finances/budget","CategoryPicker, NumberField","budgets","—",I,"E2E + Unit"),
 ("FIN-05","Savings goal editor","/finances/goal-edit?id=","NumberField, DateField","savings goal","—",I,"E2E"),
 ("FIN-06","Savings goal detail (contributions, monthly needed)","/finances/goal?id=","ProgressRing, ListGroup","goal, contributions","—",I,"E2E + Unit"),
 ("FIN-07","Recurring payments & subscriptions","/finances/recurring","ListGroup","recurring","—",I,"E2E + Unit"),
 ("FIN-08","Recurring editor (skip next)","/finances/recurring-edit?id=","Chip, DateField","recurring","—",I,"E2E"),
 ("FIN-09","Money settings (currency, custom categories)","/finances/settings","Chip, TextField","currency, categories","—",I,"Manual"),
 ("FIN-10","Bank connection","/finances/bank","—","—","Open Banking / CDR",P+" (later) 🔒","—"),
 ("BUS-01","Business overview","/business","Cards, StatsCard","projects","—",I,"E2E + Unit"),
 ("BUS-02","Project editor","/business/project-edit?id=","TextField, ColorSwatches","project","—",I,"E2E"),
 ("BUS-03","Project detail (profit, margin, per hour, milestones, timer)","/business/project?id=","StatsCard, BarChart, checklist","entries, milestones, sessions","—",I,"E2E + Unit"),
 ("BUS-04","Revenue / expense entry","/business/entry?id=","NumberField","entry","—",I,"E2E"),
 ("BUS-05","Work session (log time)","/business/session?id=","Stepper","work session","—",I,"E2E"),
 ("BUS-06","Invoices","/business/invoices","—","—","—",P+" (later)","—"),
])
add("Groups & challenges", [
 ("GRP-01","My groups","/groups","Group list","memberships","Supabase",P+" (P6)","—"),
 ("GRP-02","Create group","/groups/new","Form, type chips","group","Supabase",P+" (P6)","—"),
 ("GRP-03","Group home (activity, shared goals)","/groups/[id]","Feed, cards","group data","Supabase Realtime",P+" (P6)","—"),
 ("GRP-04","Members & roles","/groups/[id]/members","ListGroup","memberships","—",P+" (P6)","—"),
 ("GRP-05","Invite / join by code","/groups/join","TextField, share sheet","invitations","Deep links",P+" (P6)","—"),
 ("GRP-06","What I share with this group","/groups/[id]/sharing","Toggles per metric","share grants","—",P+" (P6)","—"),
 ("GRP-07","Group chat","/groups/[id]/chat","Message list","messages","Realtime, moderation",P+" (P6)","—"),
 ("GRP-08","Shared resources","/groups/[id]/resources","File list","resources","Storage",P+" (P6)","—"),
 ("GRP-09","Report / block","/groups/report","Form","reports","Moderation queue",P+" (P6)","—"),
 ("CHL-01","Challenges overview + preset gallery","/challenges","Card, ProgressBar, Badge","challenges","—",I,"E2E"),
 ("CHL-02","Create / edit challenge (rules, length, strict mode)","/challenges/edit?id=&preset=","TextField, Stepper, Toggle","challenge","—",I,"E2E + Unit"),
 ("CHL-03","Challenge detail (daily checklist, day grid, restart)","/challenges/challenge?id=","RuleCheck, ProgressRing, Heatmap","challenge","Templates",I,"E2E + Unit"),
 ("CHL-04","Group challenges & leaderboard (opt-in, non-sensitive)","/challenges/[id]/leaderboard","Ranked list","participants","Supabase",P+" (P6)","—"),
])
add("ALLWARD AI", [
 ("AI-01","Assistant chat","/ai (in the AI tab)","Message list, composer, quick prompts","chat kept on the phone; allowed-feature summary","Supabase Edge Function ai-chat → Claude Haiku 5.5",I,"E2E + unit"),
 ("AI-02","Proposed action review","/ai/proposals/[id]","Diff, approve/edit/reject","ai_proposals","—",P+" (P5)","—"),
 ("AI-03","Plan my day / week","/ai/plan","Timeline proposal","availability","AI + availability engine",P+" (P5)","—"),
 ("AI-04","Weekly life report","/ai/report","Stats + narrative","analytics","AI service",P+" (P5)","—"),
 ("AI-05","AI usage & limits","/ai (allowance line under the composer)","Caption","ai_usage, ai_plan_limits (ai_quota)","Supabase",I+" (daily count and reset time; a full usage page comes later)","E2E + SQL"),
])
add("Custom trackers, templates & analytics", [
 ("CUS-01","Trackers overview (today, goals, quick tick)","/trackers","Card, ProgressBar","trackers, entries","—",I,"E2E + Unit"),
 ("CUS-02","Tracker builder (6 types, units, goals)","/trackers/edit?id=","Chip, SegmentedControl, NumberField","tracker","—",I,"E2E"),
 ("CUS-03","Tracker detail (streak, chart, history)","/trackers/tracker?id=","StatsCard, BarChart, ListGroup","tracker, entries","—",I,"E2E + Unit"),
 ("CUS-04","Log / edit tracker entry","/trackers/entry?tracker=&id=","NumberField, RatingPicker, DateField","entry","—",I,"E2E"),
 ("TPL-01","Template library + apply sheet","/templates?kind=","Chip, Card, Sheet","built-in + saved templates","Habits, Gym, Challenges, Money, Trackers",I,"E2E + Unit"),
 ("TPL-02","Save your own template","/templates/save","Chip, Toggle, TextField","current setups","Habits, Gym, Challenges, Money, Trackers",I,"E2E + Unit"),
 ("ANL-01","Analytics (week/month comparisons + automatic life report)","/analytics","SegmentedControl, ListGroup, Card","all enabled features' records","—",I,"E2E + Unit"),
 ("ANL-02","Yearly review","/analytics/year","Charts","all records","—",P+" (later)","—"),
])
add("Settings & account", [
 ("SET-01","Settings home","/settings","ListGroup, profile card","preferences","—",I,"E2E"),
 ("SET-02","Feature management","/settings/features","FeaturePickCard","enabledFeatures","—",I,"E2E"),
 ("SET-03","Appearance (mode, accent, hex, reset)","/settings/appearance","AppearanceEditor","appearance","—",I,"E2E"),
 ("SET-04","Notifications (permission, categories, daily time, bedtime & workout reminders, quiet hours, coming up, test)","/settings/notifications","Toggle, TimeField, WeekdayPicker, Chip","notifications, all reminder sources","expo-notifications (local)",I,"E2E + unit"),
 ("SET-05","AI data permissions, delete chat, turn AI off","/settings/ai","Toggle per feature, ConfirmDialog","aiPermissions, ai chat","—",I,"E2E"),
 ("SET-06","Data & privacy (export, erase)","/settings/privacy","ListGroup, ConfirmDialog","all","Share sheet",I,"Manual"),
 ("SET-07","Account, backup & subscription","/settings/account","TextField, ListGroup, Toggle, ConfirmDialog","profile, session, backup status, entitlement","Supabase (backups); RevenueCat (P8)",I+" (purchases P8)","E2E"),
 ("SET-08","Paywall / plans","/paywall","Plan cards","offerings","RevenueCat, StoreKit, Play Billing",P+" (P8)","—"),
 ("SET-09","Restore purchases","/settings/account (action)","Button","entitlement","RevenueCat",P+" (P8)","—"),
 ("SET-10","Integrations (calendar, WHOOP and other wearables)","/settings/integrations","ListGroup","connections","Google, Apple calendars, WHOOP",P+" (P7)","—"),
 ("SET-11","Delete account","/settings/delete-account","Toggle, ConfirmDialog","account, backup, device data","Supabase Edge Function delete-account",I,"E2E"),
])

impl = sum(1 for s in S if s[7].startswith(I))
out = ["# ALLWARD — Screen Registry", "",
"Generated from `docs/screen_registry_source.py`. Edit that file and re-run it to update this page.", "",
f"**{len(S)} screens and detailed views** · **{impl} implemented** · **{len(S)-impl} planned**", "",
"Status meanings: **Implemented** = a real, reachable screen backed by stored data. **Planned (Pn)** = designed and scheduled for roadmap phase *n*; not built. "
"Tested: **E2E** = covered by `npm run test:e2e`, **Unit** = calculations covered by `npm test`, **Manual** = checked by hand only, **—** = not tested.", "",
"A feature counts as complete only when all of its screens are Implemented and tested. A designed dashboard alone does not count.", ""]
cur = None
for s in S:
    if s[0] != cur:
        cur = s[0]
        out += ["", f"## {cur}", "", "| ID | Screen | Route | Components | Data | Integrations | Status | Tested |", "|---|---|---|---|---|---|---|---|"]
    out.append("| " + " | ".join(s[1:]) + " |")
open("docs/SCREEN_REGISTRY.md", "w").write("\n".join(out) + "\n")
print(len(S), "screens;", impl, "implemented")
