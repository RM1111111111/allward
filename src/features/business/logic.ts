import { addMonths, endOfMonth, startOfMonth, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import type { BizEntry, Milestone, WorkSession } from './types';

const within = (d: DateKey, from?: DateKey, to?: DateKey) => (!from || d >= from) && (!to || d <= to);

export function projectTotals(entries: BizEntry[], projectId?: string, from?: DateKey, to?: DateKey) {
  const xs = entries.filter((e) => (!projectId || e.projectId === projectId) && within(e.date, from, to));
  const revenue = sum(xs.filter((e) => e.kind === 'revenue').map((e) => e.amountCents));
  const expenses = sum(xs.filter((e) => e.kind === 'expense').map((e) => e.amountCents));
  const profit = revenue - expenses;
  return { revenue, expenses, profit, margin: revenue > 0 ? profit / revenue : null };
}

export function minutesWorked(sessions: WorkSession[], projectId?: string, from?: DateKey, to?: DateKey): number {
  return sum(sessions.filter((s) => (!projectId || s.projectId === projectId) && within(s.date, from, to)).map((s) => s.minutes));
}

/** Profit per hour worked, in cents (null until some time is logged). */
export function profitPerHour(profitCents: number, minutes: number): number | null {
  if (minutes <= 0) return null;
  return Math.round(profitCents / (minutes / 60));
}

export function profitSeries(entries: BizEntry[], date: DateKey, projectId?: string, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const m = addMonths(startOfMonth(date), i - (n - 1));
    return { month: m, ...projectTotals(entries, projectId, m, endOfMonth(m)) };
  });
}

export function milestoneProgress(ms: Milestone[]): { done: number; total: number; ratio: number } {
  const done = ms.filter((m) => m.doneAt).length;
  return { done, total: ms.length, ratio: ms.length ? done / ms.length : 0 };
}

/** Open milestones, soonest due first (undated last). */
export function openMilestones(ms: Milestone[]): Milestone[] {
  return ms.filter((m) => !m.doneAt).sort((a, b) => (a.due ?? '9999') < (b.due ?? '9999') ? -1 : (a.due ?? '9999') > (b.due ?? '9999') ? 1 : a.createdAt < b.createdAt ? -1 : 1);
}
