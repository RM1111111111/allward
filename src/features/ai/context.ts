/**
 * Builds the short summary of a person's data that goes with an ALLWARD AI
 * message. Pure: everything it reads is passed in.
 *
 * Privacy rules (see docs/SECURITY.md):
 * - Only features that are enabled AND allowed in Settings > AI permissions
 *   are included. Everything starts off.
 * - Summaries, not raw records: names, dates, times and totals.
 * - Free text the person wrote for themselves is never included: notes on
 *   habits, events, workouts, injuries, transactions, text trackers, and the
 *   journal (which can't be shared with AI at all).
 */
import type { FeatureId } from '@/features/registry/features';
import { currentStreak, daySummary, describeFrequency, isDueOn } from '@/features/habits/logic';
import type { CompletionMap, Habit } from '@/features/habits/types';
import { deadlineLabel, goalProgress } from '@/features/goals/logic';
import type { Goal } from '@/features/goals/types';
import { computeAvailability, occurrencesOn } from '@/features/planner/logic';
import type { CalendarEvent, SchedulePrefs, Task } from '@/features/planner/types';
import { countdownLabel, minutesBetween, upcomingAssessments } from '@/features/study/logic';
import type { Assessment, StudySession, Subject } from '@/features/study/types';
import type { FocusSession } from '@/features/focus/types';
import { finishedWorkouts, gymStreakWeeks, workoutsBetween } from '@/features/gym/logic';
import type { Exercise, Workout, WeightUnit } from '@/features/gym/types';
import { averageCalories, dayTotals, waterOn } from '@/features/nutrition/logic';
import type { FoodLog, NutritionTargets, WaterLog } from '@/features/nutrition/types';
import type { Fixture, Sport, SportSession } from '@/features/sports/types';
import { activeInjuries, checkInFor, readinessLabel, readinessScore } from '@/features/recovery/logic';
import type { CheckIn, Injury } from '@/features/recovery/types';
import { averageDuration, logFor, sleepDuration } from '@/features/sleep/logic';
import type { SleepLog } from '@/features/sleep/types';
import { budgetStatus, totals, upcomingRecurring } from '@/features/finances/logic';
import type { Budget, Category, Recurring, SavingsGoal, Transaction } from '@/features/finances/types';
import { minutesWorked, openMilestones, projectTotals } from '@/features/business/logic';
import type { BizEntry, Milestone as BizMilestone, Project, WorkSession } from '@/features/business/types';
import { challengeStatus, challengeStreak, completedDays, dayNumber } from '@/features/challenges/logic';
import type { Challenge } from '@/features/challenges/types';
import { periodValue } from '@/features/trackers/logic';
import type { Tracker, TrackerEntry } from '@/features/trackers/types';
import { addDays, formatDayShort, formatDuration, formatTime, startOfMonth, type DateKey } from '@/utilities/dates';

export const MAX_CONTEXT_CHARS = 6000;

export interface AiContextInputs {
  today: DateKey;
  nowMin: number;
  /** Features both enabled and allowed for AI. */
  allowed: FeatureId[];
  schedule: SchedulePrefs;
  habits: Habit[];
  completions: CompletionMap;
  goals: Goal[];
  events: CalendarEvent[];
  tasks: Task[];
  subjects: Subject[];
  studySessions: StudySession[];
  assessments: Assessment[];
  focusSessions: FocusSession[];
  workouts: Workout[];
  exercises: Exercise[];
  weightUnit: WeightUnit;
  foodLogs: FoodLog[];
  water: WaterLog[];
  nutritionTargets: NutritionTargets;
  sports: Sport[];
  sportSessions: SportSession[];
  fixtures: Fixture[];
  checkIns: CheckIn[];
  injuries: Injury[];
  sleepLogs: SleepLog[];
  sleepTargetMin: number;
  currency: string;
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  recurring: Recurring[];
  projects: Project[];
  bizEntries: BizEntry[];
  bizMilestones: BizMilestone[];
  workSessions: WorkSession[];
  challenges: Challenge[];
  trackers: Tracker[];
  trackerEntries: TrackerEntry[];
}

const day = (d: DateKey) => formatDayShort(d);
const range = (s: number, e: number) => `${formatTime(s)}–${formatTime(e)}`;

function money(cents: number, currency: string): string {
  const value = (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
  return `${currency} ${value}`;
}

type Section = (i: AiContextInputs) => string[];

const SECTIONS: Partial<Record<FeatureId, { title: string; build: Section }>> = {
  habits: {
    title: 'Habits',
    build: (i) => {
      const active = i.habits.filter((h) => !h.archived);
      if (!active.length) return ['No habits yet.'];
      const s = daySummary(active, i.completions, i.today);
      const lines = [`Today: ${s.done} of ${s.due} due habits done.`];
      for (const h of active.slice(0, 15)) {
        const days = i.completions[h.id];
        const status = days?.[i.today] === 'done' ? 'done today' : days?.[i.today] === 'rest' ? 'rest day today' : isDueOn(h, days, i.today) ? 'due today' : 'not due today';
        lines.push(`- ${h.name} (${describeFrequency(h.frequency)}): ${status}, ${currentStreak(h, days, i.today)}-day streak`);
      }
      return lines;
    },
  },
  goals: {
    title: 'Goals',
    build: (i) => {
      const open = i.goals.filter((g) => !g.archived && !g.completedAt);
      if (!open.length) return ['No open goals.'];
      return open.slice(0, 10).map((g) => {
        const p = goalProgress(g, g.measure.type === 'habit' ? i.completions[g.measure.habitId] : undefined);
        const due = deadlineLabel(g, i.today);
        const next = g.milestones.find((m) => !m.done);
        return `- ${g.title}: ${p.label} (${Math.round(p.ratio * 100)}%)${due ? `, ${due}` : ''}${next ? `, next milestone: ${next.title}` : ''}`;
      });
    },
  },
  calendar: {
    title: 'Calendar',
    build: (i) => {
      const lines: string[] = [];
      const avail = computeAvailability(i.events, i.today, i.schedule, i.nowMin);
      lines.push(`Awake hours: ${range(avail.window.start, avail.window.end)}. Free time left today: ${formatDuration(avail.totalFreeMin)}${avail.free.length ? ` (${avail.free.slice(0, 6).map((f) => range(f.start, f.end)).join(', ')})` : ''}.`);
      for (let d = 0; d < 7; d++) {
        const date = addDays(i.today, d);
        const occ = occurrencesOn(i.events, date);
        if (!occ.length) continue;
        lines.push(`${d === 0 ? 'Today' : day(date)}: ${occ.slice(0, 8).map((o) => `${o.event.title} ${range(o.start, o.end)}`).join('; ')}`);
      }
      const open = i.tasks.filter((t) => !t.done);
      const dated = open.filter((t) => t.date && t.date <= addDays(i.today, 7)).sort((a, b) => (a.date! < b.date! ? -1 : 1));
      const overdue = dated.filter((t) => t.date! < i.today).length;
      if (open.length) {
        lines.push(`Open tasks: ${open.length}${overdue ? ` (${overdue} overdue)` : ''}.`);
        for (const t of dated.slice(0, 10)) lines.push(`- ${t.title} (${t.date === i.today ? 'today' : day(t.date!)}${t.priority === 'high' ? ', high priority' : ''}${t.estimateMin ? `, about ${formatDuration(t.estimateMin)}` : ''})`);
      }
      return lines;
    },
  },
  study: {
    title: 'Study',
    build: (i) => {
      const name = (id: string | null) => i.subjects.find((s) => s.id === id)?.name ?? 'No subject';
      const weekFrom = addDays(i.today, -6);
      const lines = [`Studied ${formatDuration(minutesBetween(i.studySessions, weekFrom, i.today))} in the last 7 days.`];
      const subjects = i.subjects.filter((s) => !s.archived);
      if (subjects.length) lines.push(`Subjects: ${subjects.map((s) => `${s.name} (${formatDuration(minutesBetween(i.studySessions, weekFrom, i.today, s.id))} this week${s.weeklyTargetMin ? ` of ${formatDuration(s.weeklyTargetMin)} target` : ''})`).join(', ')}.`);
      const up = upcomingAssessments(i.assessments, i.today).slice(0, 8);
      if (up.length) {
        lines.push('Upcoming assessments:');
        for (const a of up) lines.push(`- ${a.title} (${a.kind}, ${name(a.subjectId)}) ${day(a.due)}, ${countdownLabel(a.due, i.today)}${a.weight ? `, worth ${a.weight}%` : ''}`);
      }
      return lines;
    },
  },
  focus: {
    title: 'Focus',
    build: (i) => {
      const recent = i.focusSessions.filter((s) => s.date >= addDays(i.today, -6));
      const min = recent.reduce((n, s) => n + s.actualMin, 0);
      return [`${recent.length} focus sessions in the last 7 days, ${formatDuration(min)} in total.`];
    },
  },
  gym: {
    title: 'Gym',
    build: (i) => {
      const done = finishedWorkouts(i.workouts);
      if (!done.length) return ['No workouts logged yet.'];
      const recent = workoutsBetween(done, addDays(i.today, -13), i.today).sort((a, b) => (a.date < b.date ? 1 : -1));
      const exName = (id: string) => i.exercises.find((e) => e.id === id)?.name ?? 'exercise';
      const lines = [`${recent.length} workouts in the last 14 days. Weekly streak: ${gymStreakWeeks(done, i.today)} weeks. Weights in ${i.weightUnit}.`];
      for (const w of recent.slice(0, 6)) {
        lines.push(`- ${day(w.date)}: ${w.name} — ${w.exercises.slice(0, 6).map((x) => exName(x.exerciseId)).join(', ')}`);
      }
      return lines;
    },
  },
  nutrition: {
    title: 'Nutrition',
    build: (i) => {
      const t = dayTotals(i.foodLogs, i.today);
      const g = i.nutritionTargets;
      const target = (v: number | null, unit: string) => (v ? ` of ${v}${unit} target` : '');
      const lines = [
        `Today so far: ${Math.round(t.calories)} kcal${target(g.calories, ' kcal')}, protein ${Math.round(t.protein)} g${target(g.protein, ' g')}, water ${waterOn(i.water, i.today)} ml${target(g.waterMl, ' ml')}.`,
      ];
      const avg = averageCalories(i.foodLogs, addDays(i.today, -7), addDays(i.today, -1));
      if (avg !== null) lines.push(`Average over logged days in the last week: ${Math.round(avg)} kcal.`);
      return lines;
    },
  },
  sports: {
    title: 'Sport',
    build: (i) => {
      const name = (id: string | null) => i.sports.find((s) => s.id === id)?.name ?? 'Sport';
      const lines: string[] = [];
      const active = i.sports.filter((s) => !s.archived);
      if (active.length) lines.push(`Plays: ${active.map((s) => `${s.name}${s.position ? ` (${s.position})` : ''}`).join(', ')}.`);
      const recent = i.sportSessions.filter((s) => s.date >= addDays(i.today, -13));
      if (recent.length) lines.push(`${recent.length} sessions in the last 14 days (${recent.slice(0, 6).map((s) => `${day(s.date)} ${s.kind} ${s.minutes} min, effort ${s.rpe}/10`).join('; ')}).`);
      const up = i.fixtures.filter((f) => f.date >= i.today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 5);
      for (const f of up) lines.push(`- Upcoming: ${name(f.sportId)} vs ${f.opponent} ${day(f.date)}${f.time !== null ? ` ${formatTime(f.time)}` : ''}`);
      return lines.length ? lines : ['Nothing logged yet.'];
    },
  },
  recovery: {
    title: 'Recovery',
    build: (i) => {
      const lines: string[] = [];
      const c = checkInFor(i.checkIns, i.today) ?? checkInFor(i.checkIns, addDays(i.today, -1));
      if (c) {
        const sleep = logFor(i.sleepLogs, c.date);
        const score = readinessScore(c, sleep ? sleepDuration(sleep.bedMin, sleep.wakeMin) : null, i.sleepTargetMin);
        lines.push(`Latest check-in (${c.date === i.today ? 'today' : 'yesterday'}): readiness ${score}/100 (${readinessLabel(score)}), soreness ${c.soreness}/5, fatigue ${c.fatigue}/5, energy ${c.energy}/5${c.restDay ? ', rest day' : ''}.`);
      } else lines.push('No check-in today or yesterday.');
      const inj = activeInjuries(i.injuries);
      if (inj.length) lines.push(`Current injuries: ${inj.map((x) => `${x.name} (${x.area}, ${x.status})`).join(', ')}.`);
      return lines;
    },
  },
  sleep: {
    title: 'Sleep',
    build: (i) => {
      const last = logFor(i.sleepLogs, i.today);
      const avg = averageDuration(i.sleepLogs, addDays(i.today, -6), i.today);
      const lines = [`Target: ${formatDuration(i.sleepTargetMin)} a night.`];
      if (last) lines.push(`Last night: bed ${formatTime(last.bedMin)}, woke ${formatTime(last.wakeMin)}${last.quality ? `, quality ${last.quality}/5` : ''}.`);
      lines.push(avg === null ? 'No sleep logged in the last 7 days.' : `Average over the last 7 days: ${formatDuration(Math.round(avg))}.`);
      return lines;
    },
  },
  finances: {
    title: 'Money',
    build: (i) => {
      const from = startOfMonth(i.today);
      const t = totals(i.transactions, from, i.today);
      const lines = [`This month so far: income ${money(t.income, i.currency)}, spending ${money(t.expense, i.currency)}.`];
      const cat = (id: string | null) => (id === null ? 'Overall' : i.categories.find((c) => c.id === id)?.name ?? 'Category');
      for (const b of budgetStatus(i.budgets, i.transactions, i.today).slice(0, 6)) {
        lines.push(`- Budget ${cat(b.budget.categoryId)}: ${money(b.spentCents, i.currency)} of ${money(b.budget.amountCents, i.currency)}`);
      }
      const goals = i.savingsGoals.filter((g) => !g.archived).slice(0, 4);
      for (const g of goals) {
        const saved = g.contributions.reduce((n, c) => n + c.amountCents, 0);
        lines.push(`- Saving for ${g.name}: ${money(saved, i.currency)} of ${money(g.targetCents, i.currency)}${g.deadline ? ` by ${day(g.deadline)}` : ''}`);
      }
      const due = upcomingRecurring(i.recurring, i.today, 14).slice(0, 5);
      if (due.length) lines.push(`Due in the next 2 weeks: ${due.map((r) => `${r.name} ${money(r.amountCents, i.currency)} ${day(r.nextDate)}`).join('; ')}.`);
      return lines;
    },
  },
  business: {
    title: 'Business',
    build: (i) => {
      const active = i.projects.filter((p) => p.status === 'active');
      if (!active.length) return ['No active projects.'];
      const from = startOfMonth(i.today);
      return active.slice(0, 5).map((p) => {
        const t = projectTotals(i.bizEntries, p.id, from, i.today);
        const next = openMilestones(i.bizMilestones.filter((m) => m.projectId === p.id))[0];
        return `- ${p.name}: this month revenue ${money(t.revenue, i.currency)}, profit ${money(t.profit, i.currency)}, ${formatDuration(minutesWorked(i.workSessions, p.id, from, i.today))} worked${next ? `, next milestone: ${next.title}${next.due ? ` (${day(next.due)})` : ''}` : ''}`;
      });
    },
  },
  challenges: {
    title: 'Challenges',
    build: (i) => {
      const live = i.challenges.filter((c) => challengeStatus(c, i.today) === 'active');
      if (!live.length) return ['No active challenge.'];
      return live.map((c) => `- ${c.name}: day ${dayNumber(c, i.today)} of ${c.durationDays}, ${completedDays(c)} days complete, ${challengeStreak(c, i.today)}-day streak`);
    },
  },
  customTrackers: {
    title: 'Custom trackers',
    build: (i) => {
      const list = i.trackers.filter((t) => !t.archived && t.type !== 'text');
      if (!list.length) return ['No trackers.'];
      return list.slice(0, 8).map((t) => {
        const v = periodValue(t, i.trackerEntries, i.today);
        const goal = t.goal ? `, goal ${t.goal.direction === 'atLeast' ? 'at least' : 'at most'} ${t.goal.target} a ${t.goal.period}` : '';
        return `- ${t.name}: ${v === null ? 'nothing logged' : `${v}${t.unit ? ` ${t.unit}` : ''}`} this ${t.goal?.period ?? 'day'}${goal}`;
      });
    },
  },
};

/** Features whose data can be summarised for AI. */
export const AI_SUMMARISED: FeatureId[] = Object.keys(SECTIONS) as FeatureId[];

/** The text sent as <allward_data>. Empty when nothing is allowed. */
export function buildAiContext(i: AiContextInputs): string {
  const parts: string[] = [];
  for (const id of i.allowed) {
    const section = SECTIONS[id];
    if (!section) continue;
    let lines: string[];
    try {
      lines = section.build(i);
    } catch {
      continue; // one malformed record never blocks the chat
    }
    if (lines.length) parts.push(`${section.title}:\n${lines.join('\n')}`);
  }
  const text = parts.join('\n\n');
  return text.length <= MAX_CONTEXT_CHARS ? text : `${text.slice(0, MAX_CONTEXT_CHARS - 40)}\n(summary shortened)`;
}
