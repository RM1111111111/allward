import { addMonths, endOfMonth, startOfMonth } from '@/utilities/dates';
import { budgetStatus, byCategory, dueDates, monthlyEquivalent, monthlyNeeded, monthSeries, nextOccurrence, savedCents, searchTransactions, toCents, totals, upcomingRecurring, validateAmount } from '@/features/finances/logic';
import type { Recurring, SavingsGoal, Transaction } from '@/features/finances/types';
import { milestoneProgress, minutesWorked, openMilestones, profitPerHour, profitSeries, projectTotals } from '@/features/business/logic';
import type { BizEntry, Milestone } from '@/features/business/types';

const tx = (date: string, kind: 'income' | 'expense', amount: number, categoryId: string | null = null, note?: string): Transaction => ({ id: date + amount + kind, createdAt: date, date, kind, amountCents: toCents(amount), categoryId, note });

describe('month helpers', () => {
  test('start, end and add months (clamped)', () => {
    expect(startOfMonth('2026-12-14')).toBe('2026-12-01');
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
  });
});

describe('finances', () => {
  const txs = [tx('2026-12-01', 'income', 1000), tx('2026-12-03', 'expense', 49.99, 'food', 'Woolies'), tx('2026-12-05', 'expense', 20.01, 'food'), tx('2026-12-06', 'expense', 30, 'fun'), tx('2026-11-30', 'expense', 500, 'food')];
  test('cents avoid float drift', () => {
    expect(toCents(0.1) + toCents(0.2)).toBe(30);
    expect(totals(txs, '2026-12-01', '2026-12-31')).toEqual({ income: 100000, expense: 10000, net: 90000, count: 4 });
  });
  test('by category sorted', () => {
    expect(byCategory(txs, 'expense', '2026-12-01', '2026-12-31')).toEqual([{ categoryId: 'food', cents: 7000 }, { categoryId: 'fun', cents: 3000 }]);
  });
  test('budgets per category and overall, current month only', () => {
    const st = budgetStatus([{ id: 'a', createdAt: '', categoryId: 'food', amountCents: 5000 }, { id: 'b', createdAt: '', categoryId: null, amountCents: 20000 }], txs, '2026-12-20');
    expect(st[0]).toMatchObject({ spentCents: 7000, leftCents: -2000 });
    expect(st[0].ratio).toBeCloseTo(1.4);
    expect(st[1]).toMatchObject({ spentCents: 10000, ratio: 0.5 });
  });
  test('month series', () => {
    const s = monthSeries(txs, '2026-12-14', 2);
    expect(s.map((m) => m.month)).toEqual(['2026-11-01', '2026-12-01']);
    expect(s[0].expense).toBe(50000);
  });
  test('savings goals', () => {
    const g: SavingsGoal = { id: 'g', createdAt: '', name: 'Car', color: '', targetCents: 120000, deadline: '2027-06-14', archived: false, contributions: [{ id: '1', date: '2026-12-01', amountCents: 30000 }, { id: '2', date: '2026-12-02', amountCents: -10000 }] };
    expect(savedCents(g)).toBe(20000);
    expect(monthlyNeeded(g, '2026-12-14')).toBe(Math.ceil(100000 / 6));
    expect(monthlyNeeded({ ...g, deadline: null }, '2026-12-14')).toBeNull();
    expect(monthlyNeeded({ ...g, targetCents: 100 }, '2026-12-14')).toBe(0);
  });
  test('recurring due dates and normalisation', () => {
    const r: Recurring = { id: 'r', createdAt: '', name: 'Gym', kind: 'expense', amountCents: 1500, categoryId: null, frequency: 'weekly', nextDate: '2026-12-01', subscription: true, active: true };
    expect(dueDates(r, '2026-12-14')).toEqual(['2026-12-01', '2026-12-08']);
    expect(dueDates({ ...r, active: false }, '2026-12-14')).toEqual([]);
    expect(nextOccurrence('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(monthlyEquivalent({ amountCents: 1200, frequency: 'yearly' })).toBe(100);
    expect(monthlyEquivalent({ amountCents: 1000, frequency: 'weekly' })).toBe(4333);
    expect(upcomingRecurring([{ ...r, nextDate: '2026-12-20' }, { ...r, id: 'x', nextDate: '2027-02-01' }], '2026-12-14').map((x) => x.id)).toEqual(['r']);
  });
  test('validation and search', () => {
    expect(validateAmount(null)).toMatch(/Enter/);
    expect(validateAmount(0)).toMatch(/more than 0/);
    expect(validateAmount(12.5)).toBeNull();
    expect(searchTransactions(txs, 'woolies', () => '').length).toBe(1);
    expect(searchTransactions(txs, 'Food', (id) => (id === 'food' ? 'Food' : '')).length).toBe(3);
  });
});

describe('business', () => {
  const e = (date: string, kind: 'revenue' | 'expense', cents: number, projectId = 'p'): BizEntry => ({ id: date + kind + cents, createdAt: date, projectId, date, kind, amountCents: cents });
  const entries = [e('2026-12-01', 'revenue', 50000), e('2026-12-02', 'expense', 10000), e('2026-11-02', 'revenue', 20000), e('2026-12-03', 'revenue', 99999, 'other')];
  test('totals, margin, filtering', () => {
    expect(projectTotals(entries, 'p')).toEqual({ revenue: 70000, expenses: 10000, profit: 60000, margin: 60000 / 70000 });
    expect(projectTotals(entries, 'p', '2026-12-01', '2026-12-31').profit).toBe(40000);
    expect(projectTotals([], 'p').margin).toBeNull();
  });
  test('time and profit per hour', () => {
    const s = [{ id: '1', createdAt: '', projectId: 'p', date: '2026-12-01', minutes: 90 }, { id: '2', createdAt: '', projectId: 'q', date: '2026-12-01', minutes: 30 }];
    expect(minutesWorked(s, 'p')).toBe(90);
    expect(profitPerHour(60000, 90)).toBe(40000);
    expect(profitPerHour(100, 0)).toBeNull();
  });
  test('profit series and milestones', () => {
    expect(profitSeries(entries, '2026-12-14', 'p', 2).map((m) => m.profit)).toEqual([20000, 40000]);
    const m = (id: string, due: string | null, done = false): Milestone => ({ id, createdAt: id, projectId: 'p', title: id, due, doneAt: done ? 'x' : null });
    const ms = [m('c', null), m('b', '2026-12-20'), m('a', '2026-12-10'), m('d', '2026-12-01', true)];
    expect(openMilestones(ms).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(milestoneProgress(ms)).toEqual({ done: 1, total: 4, ratio: 0.25 });
  });
});
