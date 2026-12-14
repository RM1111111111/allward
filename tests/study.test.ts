import { averageGrade, countdownLabel, dayStreak, dueCards, minutesBetween, newCardState, reviewCard, validateAssessment, weekSeries } from '@/features/study/logic';
import type { Assessment, FlashCard, StudySession } from '@/features/study/types';

const sess = (date: string, minutes: number, subjectId: string | null = 'a'): StudySession => ({ id: date + minutes, createdAt: '', subjectId, date, minutes, source: 'manual' });
const asmt = (p: Partial<Assessment>): Assessment => ({ id: Math.random().toString(), createdAt: '', subjectId: 'a', title: 'x', kind: 'test', due: '2026-12-20', done: true, score: null, outOf: null, weight: null, ...p });

describe('study time', () => {
  const sessions = [sess('2026-12-14', 30), sess('2026-12-14', 15, 'b'), sess('2026-12-16', 60), sess('2026-12-21', 10)];
  it('sums minutes in a range and per subject', () => {
    expect(minutesBetween(sessions, '2026-12-14', '2026-12-20')).toBe(105);
    expect(minutesBetween(sessions, '2026-12-14', '2026-12-20', 'b')).toBe(15);
  });
  it('builds a Monday-based week', () => {
    const w = weekSeries(sessions, '2026-12-16'); // Wednesday
    expect(w[0]).toEqual({ date: '2026-12-14', minutes: 45 });
    expect(w).toHaveLength(7);
  });
  it('counts streaks without breaking on an empty today', () => {
    const days = new Set(['2026-12-12', '2026-12-13']);
    expect(dayStreak(days, '2026-12-14')).toBe(2);
    expect(dayStreak(new Set([...days, '2026-12-14']), '2026-12-14')).toBe(3);
    expect(dayStreak(days, '2026-12-15')).toBe(0);
  });
});

describe('assessments', () => {
  it('labels countdowns', () => {
    expect(countdownLabel('2026-12-14', '2026-12-14')).toBe('Due today');
    expect(countdownLabel('2026-12-15', '2026-12-14')).toBe('Due tomorrow');
    expect(countdownLabel('2026-12-24', '2026-12-14')).toBe('In 10 days');
    expect(countdownLabel('2026-12-11', '2026-12-14')).toBe('3 days overdue');
  });
  it('averages grades, weighted only when every result is weighted', () => {
    expect(averageGrade([asmt({ score: 40, outOf: 50 }), asmt({ score: 30, outOf: 50 })])).toBeCloseTo(0.7);
    expect(averageGrade([asmt({ score: 40, outOf: 50, weight: 75 }), asmt({ score: 20, outOf: 50, weight: 25 })])).toBeCloseTo(0.7);
    expect(averageGrade([asmt({ score: 40, outOf: 50, weight: 75 }), asmt({ score: 20, outOf: 50 })])).toBeCloseTo(0.6);
    expect(averageGrade([asmt({})])).toBeNull();
  });
  it('validates marks', () => {
    expect(validateAssessment({ title: '', score: null, outOf: null, weight: null })).toMatch(/title/);
    expect(validateAssessment({ title: 'a', score: 5, outOf: null, weight: null })).toMatch(/both/);
    expect(validateAssessment({ title: 'a', score: 5, outOf: 0, weight: null })).toMatch(/more than zero/);
    expect(validateAssessment({ title: 'a', score: 5, outOf: 10, weight: 120 })).toMatch(/Weight/);
    expect(validateAssessment({ title: 'a', score: 5, outOf: 10, weight: 20 })).toBeNull();
  });
});

describe('spaced repetition', () => {
  const base: FlashCard = { id: 'c', createdAt: '', deckId: 'd', front: 'f', back: 'b', ...newCardState('2026-12-14') };
  it('new cards are due immediately', () => {
    expect(dueCards([base], '2026-12-14')).toHaveLength(1);
  });
  it('good answers grow the interval; again resets it', () => {
    const r1 = reviewCard(base, 'good', '2026-12-14');
    expect(r1.intervalDays).toBe(1);
    expect(r1.due).toBe('2026-12-15');
    const r2 = reviewCard(r1, 'good', '2026-12-15');
    expect(r2.intervalDays).toBe(6);
    const r3 = reviewCard(r2, 'good', '2026-12-21');
    expect(r3.intervalDays).toBe(15);
    const lapse = reviewCard(r3, 'again', '2027-01-05');
    expect(lapse).toMatchObject({ intervalDays: 1, reps: 0, lapses: 1 });
    expect(lapse.ease).toBeLessThan(r3.ease);
  });
  it('easy is faster than hard and ease never drops below 1.3', () => {
    expect(reviewCard(base, 'easy', '2026-12-14').intervalDays).toBeGreaterThan(reviewCard(base, 'hard', '2026-12-14').intervalDays);
    let c = base;
    for (let i = 0; i < 20; i++) c = reviewCard(c, 'again', '2026-12-14');
    expect(c.ease).toBe(1.3);
  });
});
