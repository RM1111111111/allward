import { bestStreak, completionRate, currentStreak, daySummary, isDueOn, validateHabitInput } from '@/features/habits/logic';
import type { Habit } from '@/features/habits/types';

const base = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime',
  reminderMin: null, startDate: '2026-12-01', archived: false, createdAt: '', ...over,
});

describe('habit streaks', () => {
  it('counts consecutive days and tolerates today not yet done', () => {
    const days = { '2026-12-11': 'done', '2026-12-12': 'done', '2026-12-13': 'done' } as const;
    expect(currentStreak(base(), days, '2026-12-14')).toBe(3);
    expect(currentStreak(base(), { ...days, '2026-12-14': 'done' }, '2026-12-14')).toBe(4);
  });
  it('breaks on a missed day', () => {
    const days = { '2026-12-10': 'done', '2026-12-12': 'done', '2026-12-13': 'done' } as const;
    expect(currentStreak(base(), days, '2026-12-14')).toBe(2);
  });
  it('rest days do not break or count', () => {
    const days = { '2026-12-11': 'done', '2026-12-12': 'rest', '2026-12-13': 'done' } as const;
    expect(currentStreak(base(), days, '2026-12-14')).toBe(2);
  });
  it('weekday habits skip unscheduled days', () => {
    const h = base({ frequency: { type: 'weekdays', days: [1, 3, 5] } }); // Mon Wed Fri
    // 2026-12-07 Mon, 09 Wed, 11 Fri; today Mon 14 not yet done
    const days = { '2026-12-07': 'done', '2026-12-09': 'done', '2026-12-11': 'done' } as const;
    expect(currentStreak(h, days, '2026-12-14')).toBe(3);
    expect(isDueOn(h, days, '2026-12-15')).toBe(false); // Tuesday
  });
  it('times-per-week habits measure streaks in weeks and drop off the list once met', () => {
    const h = base({ frequency: { type: 'timesPerWeek', count: 2 }, startDate: '2026-11-30' });
    const days = { '2026-11-30': 'done', '2026-12-02': 'done', '2026-12-08': 'done', '2026-12-09': 'done', '2026-12-14': 'done', '2026-12-15': 'done' } as const;
    expect(currentStreak(h, days, '2026-12-16')).toBe(3);
    expect(isDueOn(h, days, '2026-12-16')).toBe(false);
    expect(bestStreak(h, days, '2026-12-16')).toBe(3);
  });
  it('best streak finds the longest historic run', () => {
    const days = { '2026-12-01': 'done', '2026-12-02': 'done', '2026-12-03': 'done', '2026-12-05': 'done' } as const;
    expect(bestStreak(base(), days, '2026-12-06')).toBe(3);
  });
  it('never counts before the start date', () => {
    expect(currentStreak(base({ startDate: '2026-12-14' }), { '2026-12-13': 'done' }, '2026-12-14')).toBe(0);
  });
});

describe('habit stats', () => {
  it('completion rate excludes rest days', () => {
    const days = { '2026-12-01': 'done', '2026-12-02': 'rest', '2026-12-03': 'done' } as const;
    expect(completionRate(base(), days, '2026-12-01', '2026-12-04')).toBeCloseTo(2 / 3);
  });
  it('day summary counts due and done', () => {
    const h1 = base();
    const h2 = base({ id: 'h2', frequency: { type: 'weekdays', days: [2] } }); // Tuesdays only
    const s = daySummary([h1, h2], { h1: { '2026-12-14': 'done' } }, '2026-12-14');
    expect(s).toEqual({ due: 1, done: 1, ratio: 1 });
  });
  it('archived habits are never due', () => {
    expect(isDueOn(base({ archived: true }), undefined, '2026-12-14')).toBe(false);
  });
  it('validates input', () => {
    expect(validateHabitInput({ name: ' ', frequency: { type: 'daily' } })).toMatch(/name/);
    expect(validateHabitInput({ name: 'Run', frequency: { type: 'weekdays', days: [] } })).toMatch(/day/);
    expect(validateHabitInput({ name: 'Run', frequency: { type: 'daily' } })).toBeNull();
  });
});
