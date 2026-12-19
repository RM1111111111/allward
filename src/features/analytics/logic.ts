/**
 * Cross-feature statistics and the automatic weekly report. Everything is
 * computed from the user's own records; nothing is estimated or invented.
 * Periods compare "so far" with the same number of days in the previous period.
 */
import { addDays, addMonths, diffDays, endOfMonth, formatDuration, rangeKeys, startOfMonth, startOfWeek, type DateKey } from '@/utilities/dates';
import { average, formatMoney, formatNumber, sum } from '@/utilities/format';
import type { FeatureId } from '@/features/registry/features';
import type { CompletionMap, Habit } from '@/features/habits/types';
import { daySummary } from '@/features/habits/logic';
import type { StudySession } from '@/features/study/types';
import { minutesBetween } from '@/features/study/logic';
import type { FocusSession } from '@/features/focus/types';
import { focusMinutesBetween } from '@/features/focus/logic';
import type { JournalEntry } from '@/features/journal/types';
import type { Workout } from '@/features/gym/types';
import { workoutsBetween, workoutVolume } from '@/features/gym/logic';
import type { SleepLog } from '@/features/sleep/types';
import { averageDuration } from '@/features/sleep/logic';
import type { CheckIn } from '@/features/recovery/types';
import { readinessFor } from '@/features/recovery/logic';
import type { SportSession } from '@/features/sports/types';
import { loadBetween } from '@/features/sports/logic';
import type { FoodLog } from '@/features/nutrition/types';
import { averageCalories } from '@/features/nutrition/logic';
import type { Transaction } from '@/features/finances/types';
import { totals } from '@/features/finances/logic';
import type { BizEntry, WorkSession } from '@/features/business/types';
import { minutesWorked, projectTotals } from '@/features/business/logic';
import type { Tracker, TrackerEntry } from '@/features/trackers/types';
import { rangeValue } from '@/features/trackers/logic';
import type { Challenge } from '@/features/challenges/types';
import { isDayComplete } from '@/features/challenges/logic';

export type Period = 'week' | 'month';

export interface Range { from: DateKey; to: DateKey }

/** Current period up to today, and the same-length stretch of the previous period. */
export function periodRanges(period: Period, today: DateKey): { current: Range; previous: Range; full: Range } {
  const from = period === 'week' ? startOfWeek(today) : startOfMonth(today);
  const fullTo = period === 'week' ? addDays(from, 6) : endOfMonth(today);
  const span = diffDays(from, today);
  const prevFrom = period === 'week' ? addDays(from, -7) : addMonths(from, -1);
  const prevEnd = period === 'week' ? addDays(prevFrom, 6) : endOfMonth(prevFrom);
  const prevTo = addDays(prevFrom, span) > prevEnd ? prevEnd : addDays(prevFrom, span);
  return { current: { from, to: today }, previous: { from: prevFrom, to: prevTo }, full: { from, to: fullTo } };
}

export type Format = 'duration' | 'count' | 'money' | 'percent' | 'number' | 'score';

export interface MetricRow {
  feature: FeatureId;
  key: string;
  label: string;
  current: number | null;
  previous: number | null;
  format: Format;
  unit?: string;
  /** Which direction counts as an improvement; null = neither. */
  better: 'higher' | 'lower' | null;
}

export interface AnalyticsData {
  enabled: FeatureId[];
  currency: string;
  habits: Habit[];
  completions: CompletionMap;
  study: StudySession[];
  focus: FocusSession[];
  journal: JournalEntry[];
  workouts: Workout[];
  sleep: SleepLog[];
  sleepTargetMin?: number;
  checkIns: CheckIn[];
  sports: SportSession[];
  food: FoodLog[];
  transactions: Transaction[];
  bizEntries: BizEntry[];
  bizSessions: WorkSession[];
  trackers: Tracker[];
  trackerEntries: TrackerEntry[];
  challenges: Challenge[];
}

function habitRate(d: AnalyticsData, r: Range): number | null {
  let due = 0; let done = 0;
  for (const day of rangeKeys(r.from, r.to)) { const s = daySummary(d.habits.filter((h) => !h.archived), d.completions, day); due += s.due; done += s.done; }
  return due ? done / due : null;
}

function nullIfZero(n: number, hasAny: boolean): number | null {
  return hasAny ? n : null;
}

export function buildMetrics(d: AnalyticsData, period: Period, today: DateKey): MetricRow[] {
  const { current: c, previous: p } = periodRanges(period, today);
  const on = (f: FeatureId) => d.enabled.includes(f);
  const rows: MetricRow[] = [];
  const add = (feature: FeatureId, key: string, label: string, fn: (r: Range) => number | null, format: Format, better: MetricRow['better'], unit?: string) =>
    rows.push({ feature, key, label, current: fn(c), previous: fn(p), format, better, unit });

  if (on('habits') && d.habits.length) add('habits', 'habitRate', 'Habits completed', (r) => habitRate(d, r), 'percent', 'higher');
  if (on('study') && d.study.length) add('study', 'study', 'Study time', (r) => minutesBetween(d.study, r.from, r.to), 'duration', 'higher');
  if (on('focus') && d.focus.length) add('focus', 'focus', 'Focus time', (r) => focusMinutesBetween(d.focus, r.from, r.to), 'duration', 'higher');
  if (on('journal') && d.journal.length) add('journal', 'journal', 'Journal entries', (r) => d.journal.filter((e) => e.date >= r.from && e.date <= r.to).length, 'count', 'higher');
  if (on('gym') && d.workouts.some((w) => w.endedAt)) {
    add('gym', 'workouts', 'Workouts', (r) => workoutsBetween(d.workouts, r.from, r.to).length, 'count', 'higher');
    add('gym', 'volume', 'Volume lifted', (r) => sum(workoutsBetween(d.workouts, r.from, r.to).map(workoutVolume)), 'number', 'higher', 'kg');
  }
  if (on('sleep') && d.sleep.length) add('sleep', 'sleep', 'Average sleep', (r) => { const a = averageDuration(d.sleep, r.from, r.to); return a === null ? null : Math.round(a); }, 'duration', 'higher');
  if (on('recovery') && d.checkIns.length) add('recovery', 'readiness', 'Average readiness', (r) => { const a = average(d.checkIns.filter((x) => x.date >= r.from && x.date <= r.to).map((x) => readinessFor(x, d.sleep, d.sleepTargetMin))); return a === null ? null : Math.round(a); }, 'score', 'higher');
  if (on('sports') && d.sports.length) add('sports', 'load', 'Training load', (r) => nullIfZero(loadBetween(d.sports, r.from, r.to), true), 'number', null, 'AU');
  if (on('nutrition') && d.food.length) add('nutrition', 'calories', 'Average calories (days logged)', (r) => { const a = averageCalories(d.food, r.from, r.to); return a === null ? null : Math.round(a); }, 'number', null, 'kcal');
  if (on('finances') && d.transactions.length) {
    add('finances', 'spent', 'Money spent', (r) => totals(d.transactions, r.from, r.to).expense, 'money', 'lower');
    add('finances', 'income', 'Money in', (r) => totals(d.transactions, r.from, r.to).income, 'money', 'higher');
  }
  if (on('business') && (d.bizEntries.length || d.bizSessions.length)) {
    add('business', 'profit', 'Business profit', (r) => projectTotals(d.bizEntries, undefined, r.from, r.to).profit, 'money', 'higher');
    add('business', 'hours', 'Business hours', (r) => minutesWorked(d.bizSessions, undefined, r.from, r.to), 'duration', 'higher');
  }
  if (on('customTrackers')) {
    for (const t of d.trackers.filter((x) => !x.archived && x.type !== 'text' && d.trackerEntries.some((e) => e.trackerId === x.id))) {
      add('customTrackers', `trk-${t.id}`, t.name, (r) => rangeValue(t, d.trackerEntries, r.from, r.to), t.type === 'duration' ? 'duration' : t.type === 'money' ? 'money' : t.type === 'rating' ? 'score' : 'number',
        t.goal ? (t.goal.direction === 'atLeast' ? 'higher' : 'lower') : null, t.type === 'checkbox' ? 'days' : t.unit);
    }
  }
  if (on('challenges') && d.challenges.length) {
    add('challenges', 'challengeDays', 'Challenge days completed', (r) => sum(d.challenges.map((ch) => rangeKeys(r.from, r.to).filter((day) => day >= ch.startDate && isDayComplete(ch, day)).length)), 'count', 'higher');
  }
  return rows;
}

export function formatMetric(v: number | null, f: Format, currency: string, unit?: string): string {
  if (v === null) return '–';
  switch (f) {
    case 'duration': return formatDuration(v);
    case 'percent': return `${Math.round(v * 100)}%`;
    case 'money': return formatMoney(v / 100, currency, true);
    case 'count': return formatNumber(v, 0);
    case 'score': return formatNumber(v, 1);
    case 'number': return `${formatNumber(v, v >= 100 ? 0 : 1)}${unit ? ' ' + (unit === 'days' && v === 1 ? 'day' : unit) : ''}`;
  }
}

/** Relative change; null if either side is missing or previous is 0. */
export function change(row: Pick<MetricRow, 'current' | 'previous'>): number | null {
  if (row.current === null || row.previous === null || row.previous === 0) return null;
  return (row.current - row.previous) / Math.abs(row.previous);
}

/** +1 improvement, -1 worse, 0 no meaningful change or no direction. */
export function verdict(row: MetricRow): -1 | 0 | 1 {
  const ch = change(row);
  if (ch === null || row.better === null || Math.abs(ch) < 0.05) return 0;
  const up = ch > 0;
  return (row.better === 'higher') === up ? 1 : -1;
}

export interface Report { headline: string; lines: string[] }

/** Plain-language weekly report built from the metrics (deterministic, not AI). */
export function buildReport(rows: MetricRow[], currency: string, periodLabel: string): Report {
  const withData = rows.filter((r) => r.current !== null && (r.current !== 0 || r.previous));
  if (!withData.length) return { headline: `Not enough data for ${periodLabel} yet`, lines: ['Log a few things in your features and your report fills in automatically.'] };
  const fmt = (r: MetricRow, v: number | null) => formatMetric(v, r.format, currency, r.unit);
  const scored = withData.map((r) => ({ r, ch: change(r), v: verdict(r) }));
  const ups = scored.filter((x) => x.v === 1).sort((a, b) => Math.abs(b.ch!) - Math.abs(a.ch!));
  const downs = scored.filter((x) => x.v === -1).sort((a, b) => Math.abs(b.ch!) - Math.abs(a.ch!));
  const lines: string[] = [];
  for (const x of ups.slice(0, 2)) lines.push(`${x.r.label}: ${fmt(x.r, x.r.current)}, ${x.r.better === 'lower' ? 'down' : 'up'} ${Math.round(Math.abs(x.ch!) * 100)}% on the same point last ${periodLabel.replace('this ', '')}.`);
  for (const x of downs.slice(0, 2)) lines.push(`Worth a look — ${x.r.label.toLowerCase()}: ${fmt(x.r, x.r.current)} vs ${fmt(x.r, x.r.previous)} last ${periodLabel.replace('this ', '')}.`);
  const habit = withData.find((r) => r.key === 'habitRate');
  if (habit && habit.current !== null && !lines.some((l) => l.startsWith('Habits'))) lines.push(`You completed ${Math.round(habit.current * 100)}% of your planned habits.`);
  const fresh = scored.filter((x) => x.r.previous === null || x.r.previous === 0).slice(0, 2);
  for (const x of fresh) if (lines.length < 5) lines.push(`${x.r.label}: ${fmt(x.r, x.r.current)} so far.`);
  const headline = ups.length > downs.length ? `A strong ${periodLabel.replace('this ', '')} so far` : downs.length > ups.length ? `A mixed ${periodLabel.replace('this ', '')} so far` : `Your ${periodLabel.replace('this ', '')} so far`;
  return { headline, lines: lines.length ? lines : ['Steady — no big changes compared with last time.'] };
}
