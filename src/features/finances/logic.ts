import { addDays, addMonths, endOfMonth, startOfMonth, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import type { Budget, Frequency, Recurring, SavingsGoal, Transaction, TxKind } from './types';

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function inRange(t: { date: DateKey }, from: DateKey, to: DateKey): boolean {
  return t.date >= from && t.date <= to;
}

export function totals(txs: Transaction[], from: DateKey, to: DateKey) {
  const xs = txs.filter((t) => inRange(t, from, to));
  const income = sum(xs.filter((t) => t.kind === 'income').map((t) => t.amountCents));
  const expense = sum(xs.filter((t) => t.kind === 'expense').map((t) => t.amountCents));
  return { income, expense, net: income - expense, count: xs.length };
}

export function byCategory(txs: Transaction[], kind: TxKind, from: DateKey, to: DateKey): { categoryId: string | null; cents: number }[] {
  const map = new Map<string | null, number>();
  for (const t of txs) if (t.kind === kind && inRange(t, from, to)) map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountCents);
  return [...map.entries()].map(([categoryId, cents]) => ({ categoryId, cents })).sort((a, b) => b.cents - a.cents);
}

export interface BudgetStatus { budget: Budget; spentCents: number; ratio: number; leftCents: number }

/** Spending against each monthly budget for the month containing `date`. */
export function budgetStatus(budgets: Budget[], txs: Transaction[], date: DateKey): BudgetStatus[] {
  const from = startOfMonth(date);
  const to = endOfMonth(date);
  return budgets.map((b) => {
    const spentCents = sum(txs.filter((t) => t.kind === 'expense' && inRange(t, from, to) && (b.categoryId === null || t.categoryId === b.categoryId)).map((t) => t.amountCents));
    return { budget: b, spentCents, ratio: b.amountCents > 0 ? spentCents / b.amountCents : 0, leftCents: b.amountCents - spentCents };
  });
}

/** Last `n` months (oldest first) of income and spending, ending with the month containing `date`. */
export function monthSeries(txs: Transaction[], date: DateKey, n = 6) {
  return Array.from({ length: n }, (_, i) => {
    const m = addMonths(startOfMonth(date), i - (n - 1));
    return { month: m, ...totals(txs, m, endOfMonth(m)) };
  });
}

export function savedCents(g: SavingsGoal): number {
  return sum(g.contributions.map((c) => c.amountCents));
}

/** How much a month you'd need to save to hit the target by the deadline (null without a deadline). */
export function monthlyNeeded(g: SavingsGoal, today: DateKey): number | null {
  if (!g.deadline) return null;
  const left = g.targetCents - savedCents(g);
  if (left <= 0) return 0;
  let months = 0;
  let d = today;
  while (d < g.deadline && months < 600) { d = addMonths(d, 1); months++; }
  return Math.ceil(left / Math.max(1, months));
}

export function nextOccurrence(date: DateKey, f: Frequency): DateKey {
  switch (f) {
    case 'weekly': return addDays(date, 7);
    case 'fortnightly': return addDays(date, 14);
    case 'monthly': return addMonths(date, 1);
    case 'quarterly': return addMonths(date, 3);
    case 'yearly': return addMonths(date, 12);
  }
}

/** Due dates (≤ today) not yet logged for an active recurring item. Capped to avoid runaway loops. */
export function dueDates(r: Recurring, today: DateKey, cap = 24): DateKey[] {
  if (!r.active) return [];
  const out: DateKey[] = [];
  let d = r.nextDate;
  while (d <= today && out.length < cap) { out.push(d); d = nextOccurrence(d, r.frequency); }
  return out;
}

/** Recurring cost normalised to a month (for "subscriptions cost you $X a month"). */
export function monthlyEquivalent(r: Pick<Recurring, 'amountCents' | 'frequency'>): number {
  const per = { weekly: 52 / 12, fortnightly: 26 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[r.frequency];
  return Math.round(r.amountCents * per);
}

export function upcomingRecurring(list: Recurring[], today: DateKey, days = 14): Recurring[] {
  const end = addDays(today, days);
  return list.filter((r) => r.active && r.nextDate > today && r.nextDate <= end).sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1));
}

export function validateAmount(amount: number | null): string | null {
  if (amount === null) return 'Enter an amount.';
  if (amount <= 0) return 'The amount must be more than 0.';
  if (amount > 100_000_000) return 'That amount is too large.';
  return null;
}

export function searchTransactions(txs: Transaction[], q: string, categoryName: (id: string | null) => string): Transaction[] {
  const s = q.trim().toLowerCase();
  if (!s) return txs;
  return txs.filter((t) => (t.note ?? '').toLowerCase().includes(s) || categoryName(t.categoryId).toLowerCase().includes(s) || (t.amountCents / 100).toFixed(2).includes(s));
}
