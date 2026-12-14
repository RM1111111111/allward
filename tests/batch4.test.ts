import { dayValue, goalMet, periodValue, rangeValue, series, trackerStats, trackerStreak, validateEntry } from '@/features/trackers/logic';
import type { Tracker, TrackerEntry } from '@/features/trackers/types';
import { challengeStatus, challengeStreak, completedDays, dayNumber, endDate, firstMissedDay, isDayComplete, validateChallenge } from '@/features/challenges/logic';
import type { Challenge } from '@/features/challenges/types';
import { filterTemplates, splitBudget, templateSummary } from '@/features/templates/logic';
import { BUILT_IN_TEMPLATES } from '@/features/templates/builtins';
import { BUILT_IN_EXERCISES } from '@/features/gym/logic';
import { DEFAULT_CATEGORIES } from '@/features/finances/types';
import { buildMetrics, buildReport, change, formatMetric, periodRanges, verdict, type AnalyticsData } from '@/features/analytics/logic';

const T = (p: Partial<Tracker>): Tracker => ({ id: 't', createdAt: '', name: 'Water', color: '', type: 'number', aggregate: 'sum', goal: null, archived: false, ...p });
let n = 0;
const E = (date: string, value: number | null, text?: string): TrackerEntry => ({ id: String(n++), createdAt: String(n).padStart(4, '0'), trackerId: 't', date, value, text });

describe('custom trackers', () => {
  const entries = [E('2026-12-14', 3), E('2026-12-14', 2), E('2026-12-13', 8), E('2026-12-12', 8)];
  test('aggregates per day', () => {
    expect(dayValue(T({}), entries, '2026-12-14')).toBe(5);
    expect(dayValue(T({ aggregate: 'last' }), entries, '2026-12-14')).toBe(2);
    expect(dayValue(T({ aggregate: 'average' }), entries, '2026-12-14')).toBe(2.5);
    expect(dayValue(T({ type: 'checkbox' }), entries, '2026-12-14')).toBe(1);
    expect(dayValue(T({}), entries, '2026-12-01')).toBeNull();
  });
  test('range: sum for additive, average for ratings', () => {
    expect(rangeValue(T({}), entries, '2026-12-12', '2026-12-14')).toBe(21);
    expect(rangeValue(T({ type: 'rating' }), [E('2026-12-13', 4), E('2026-12-14', 2)], '2026-12-12', '2026-12-14')).toBe(3);
  });
  test('goals and streaks', () => {
    const t = T({ goal: { target: 8, period: 'day', direction: 'atLeast' } });
    expect(goalMet(t, 8)).toBe(true);
    expect(goalMet(t, null)).toBe(false);
    expect(goalMet(T({ goal: { target: 180, period: 'day', direction: 'atMost' } }), 200)).toBe(false);
    expect(trackerStreak(t, entries, '2026-12-14')).toBe(2); // today 5 < 8 → counts from yesterday
    expect(trackerStreak(T({}), entries, '2026-12-14')).toBe(3);
    const weekly = T({ goal: { target: 20, period: 'week', direction: 'atLeast' } });
    expect(periodValue(weekly, entries, '2026-12-14')).toBe(5); // Monday: only today in this week
  });
  test('series, stats and validation', () => {
    expect(series(T({}), entries, '2026-12-14', 3).map((x) => x.value)).toEqual([8, 8, 5]);
    expect(trackerStats(T({}), entries)).toMatchObject({ daysLogged: 3, total: 21, best: 8, first: '2026-12-12' });
    expect(validateEntry(T({}), null, '')).toMatch(/value/);
    expect(validateEntry(T({ type: 'text' }), null, ' ')).toMatch(/note/);
    expect(validateEntry(T({ type: 'checkbox' }), null, '')).toBeNull();
    expect(validateEntry(T({ type: 'rating' }), 6, '')).toMatch(/1 to 5/);
  });
});

const C = (p: Partial<Challenge>): Challenge => ({ id: 'c', createdAt: '', name: 'C', color: '', startDate: '2026-12-10', durationDays: 7, rules: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], strict: false, checks: {}, ...p });

describe('challenges', () => {
  test('days and completion', () => {
    const c = C({ checks: { '2026-12-10': ['a', 'b'], '2026-12-11': ['a'], '2026-12-12': ['a', 'b'], '2026-12-13': ['b', 'a'] } });
    expect(endDate(c)).toBe('2026-12-16');
    expect(dayNumber(c, '2026-12-14')).toBe(5);
    expect(dayNumber(c, '2026-12-01')).toBe(0);
    expect(isDayComplete(c, '2026-12-11')).toBe(false);
    expect(completedDays(c)).toBe(3);
    expect(challengeStreak(c, '2026-12-14')).toBe(2);
  });
  test('status: strict fails on a missed past day, flexible keeps going', () => {
    const checks = { '2026-12-10': ['a', 'b'], '2026-12-11': ['a'] };
    expect(challengeStatus(C({ strict: true, checks }), '2026-12-14')).toBe('failed');
    expect(firstMissedDay(C({ strict: true, checks }), '2026-12-14')).toBe('2026-12-11');
    expect(challengeStatus(C({ checks }), '2026-12-14')).toBe('active');
    expect(challengeStatus(C({}), '2026-12-01')).toBe('upcoming');
    expect(challengeStatus(C({}), '2026-12-20')).toBe('completed');
    expect(challengeStatus(C({ endedAt: 'x' }), '2026-12-14')).toBe('ended');
    // today not yet done doesn't fail a strict challenge
    expect(challengeStatus(C({ strict: true, startDate: '2026-12-14' }), '2026-12-14')).toBe('active');
  });
  test('validation', () => {
    expect(validateChallenge({ name: '', durationDays: 7, rules: ['x'] })).toMatch(/Name/);
    expect(validateChallenge({ name: 'x', durationDays: 0, rules: ['x'] })).toMatch(/1 to 365/);
    expect(validateChallenge({ name: 'x', durationDays: 7, rules: [' '] })).toMatch(/rule/);
  });
});

describe('templates', () => {
  test('budget split adds up exactly', () => {
    const parts = splitBudget(100001, [{ categoryId: 'a', share: 0.3 }, { categoryId: 'b', share: 0.3 }, { categoryId: 'c', share: 0.4 }]);
    expect(parts.reduce((s, p) => s + p.amountCents, 0)).toBe(100001);
    expect(parts[2].amountCents).toBe(40001);
  });
  test('built-ins reference real exercises and categories, shares sum to 1', () => {
    const ex = new Set(BUILT_IN_EXERCISES.map((e) => e.id));
    const cats = new Set(DEFAULT_CATEGORIES.map((c) => c.id));
    for (const t of BUILT_IN_TEMPLATES) {
      if (t.kind === 'gym') t.data.routines.forEach((r) => r.exercises.forEach((e) => expect(ex.has(e.exerciseId)).toBe(true)));
      if (t.kind === 'budgets') { t.data.shares.forEach((s) => expect(cats.has(s.categoryId)).toBe(true)); expect(t.data.shares.reduce((a, s) => a + s.share, 0)).toBeCloseTo(1); }
      expect(templateSummary(t).length).toBeGreaterThan(0);
    }
    expect(new Set(BUILT_IN_TEMPLATES.map((t) => t.id)).size).toBe(BUILT_IN_TEMPLATES.length);
    expect(filterTemplates(BUILT_IN_TEMPLATES, 'gym', '').every((t) => t.kind === 'gym')).toBe(true);
    expect(filterTemplates(BUILT_IN_TEMPLATES, null, 'push').length).toBe(1);
  });
});

const empty: AnalyticsData = { enabled: [], currency: 'AUD', habits: [], completions: {}, study: [], focus: [], journal: [], workouts: [], sleep: [], checkIns: [], sports: [], food: [], transactions: [], bizEntries: [], bizSessions: [], trackers: [], trackerEntries: [], challenges: [] };

describe('analytics', () => {
  test('period ranges compare like with like', () => {
    expect(periodRanges('week', '2026-12-16')).toMatchObject({ current: { from: '2026-12-14', to: '2026-12-16' }, previous: { from: '2026-12-07', to: '2026-12-09' } });
    expect(periodRanges('month', '2026-03-31')).toMatchObject({ current: { from: '2026-03-01' }, previous: { from: '2026-02-01', to: '2026-02-28' } });
  });
  test('only enabled features with data produce rows', () => {
    const d = { ...empty, enabled: ['study' as const, 'finances' as const], study: [{ id: '1', createdAt: '', subjectId: null, date: '2026-12-15', minutes: 90, note: undefined, source: 'manual' as const }, { id: '2', createdAt: '', subjectId: null, date: '2026-12-08', minutes: 60, source: 'manual' as const }] };
    const rows = buildMetrics(d as AnalyticsData, 'week', '2026-12-16');
    expect(rows.map((r) => r.key)).toEqual(['study']);
    expect(rows[0]).toMatchObject({ current: 90, previous: 60 });
    expect(change(rows[0])).toBeCloseTo(0.5);
    expect(verdict(rows[0])).toBe(1);
    const report = buildReport(rows, 'AUD', 'this week');
    expect(report.lines[0]).toMatch(/Study time: 1h 30m, up 50%/);
  });
  test('lower-is-better and formatting; empty report', () => {
    expect(verdict({ feature: 'finances', key: 'spent', label: 'Money spent', current: 50, previous: 100, format: 'money', better: 'lower' })).toBe(1);
    expect(formatMetric(12345, 'money', 'AUD')).toBe('$123.45');
    expect(formatMetric(0.856, 'percent', 'AUD')).toBe('86%');
    expect(formatMetric(null, 'count', 'AUD')).toBe('–');
    expect(buildReport([], 'AUD', 'this week').headline).toMatch(/Not enough data/);
  });
});
