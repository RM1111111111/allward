import { estimate1RM, exerciseRecord, exercisesFromRoutine, fromDisplayWeight, gymStreakWeeks, lastPerformance, newRecordsIn, toDisplayWeight, workoutVolume, doneSets, searchExercises, BUILT_IN_EXERCISES } from '@/features/gym/logic';
import type { Workout } from '@/features/gym/types';
import { averageBedtime, bedtimeVariation, sleepDebt, sleepDuration, validateSleep, nightsSeries } from '@/features/sleep/logic';
import type { SleepLog } from '@/features/sleep/types';
import { daysSinceRest, painTrend, readinessBand, readinessFor, readinessLabel, readinessScore, readinessSeries } from '@/features/recovery/logic';
import { acwr, inferResult, loadBetween, record, sessionLoad, upcomingFixtures, validateSession } from '@/features/sports/logic';
import type { SportSession } from '@/features/sports/types';
import { averageCalories, caloriesFromMacros, dayTotals, loggedDayStreak, recentFoods, scaleMacros, validateFood } from '@/features/nutrition/logic';
import type { FoodLog } from '@/features/nutrition/types';

const w = (id: string, date: string, sets: [number, number][], ended = true, exerciseId = 'ex-bench'): Workout => ({
  id, createdAt: date, date, name: 'W', startedAt: `${date}T10:00:00.000Z`, endedAt: ended ? `${date}T11:00:00.000Z` : null,
  exercises: [{ exerciseId, sets: sets.map(([weight, reps]) => ({ weight, reps, done: true })) }],
});

describe('gym', () => {
  test('Epley 1RM', () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 10)).toBeCloseTo(133.33, 1);
    expect(estimate1RM(0, 5)).toBe(0);
  });
  test('volume and sets count only completed sets', () => {
    const x = w('a', '2026-12-01', [[100, 5], [100, 5]]);
    x.exercises[0].sets.push({ weight: 100, reps: 5, done: false });
    expect(workoutVolume(x)).toBe(1000);
    expect(doneSets(x)).toBe(2);
  });
  test('records and history ignore unfinished workouts', () => {
    const list = [w('a', '2026-12-01', [[100, 5]]), w('b', '2026-12-03', [[105, 5]]), w('c', '2026-12-05', [[200, 5]], false)];
    const r = exerciseRecord(list, 'ex-bench');
    expect(r.bestWeight).toBe(105);
    expect(r.history.map((h) => h.date)).toEqual(['2026-12-01', '2026-12-03']);
    expect(r.totalSets).toBe(2);
  });
  test('new PR detected only when beating an earlier best', () => {
    const a = w('a', '2026-12-01', [[100, 5]]);
    const b = w('b', '2026-12-03', [[105, 5]]);
    expect(newRecordsIn([a, b], b)).toEqual(['ex-bench']);
    expect(newRecordsIn([a], a)).toEqual([]); // first time isn't a "PR"
    const c = w('c', '2026-12-05', [[90, 5]]);
    expect(newRecordsIn([a, b, c], c)).toEqual([]);
  });
  test('last performance and routine pre-fill', () => {
    const list = [w('a', '2026-12-01', [[60, 8], [62.5, 8]])];
    expect(lastPerformance(list, 'ex-bench')?.length).toBe(2);
    const ex = exercisesFromRoutine({ id: 'r', createdAt: '', name: 'R', exercises: [{ exerciseId: 'ex-bench', sets: 3, reps: 8 }] }, (id) => lastPerformance(list, id));
    expect(ex[0].sets.map((s) => s.weight)).toEqual([60, 62.5, 62.5]);
    expect(ex[0].sets.every((s) => !s.done && s.reps === 8)).toBe(true);
    const timed = exercisesFromRoutine({ id: 'r', createdAt: '', name: 'R', exercises: [{ exerciseId: 'ex-plank', sets: 2, reps: 60 }] }, () => null, () => true);
    expect(timed[0].sets[0]).toMatchObject({ seconds: 60, reps: null });
  });
  test('unit conversion round-trips', () => {
    expect(toDisplayWeight(100, 'lb')).toBeCloseTo(220.5, 1);
    expect(fromDisplayWeight(toDisplayWeight(100, 'kg'), 'kg')).toBe(100);
  });
  test('weekly streak', () => {
    // 2026-12-14 is a Monday
    const list = [w('a', '2026-12-08', [[1, 1]]), w('b', '2026-12-01', [[1, 1]]), w('c', '2026-11-20', [[1, 1]])];
    expect(gymStreakWeeks(list, '2026-12-14')).toBe(2);
  });
  test('exercise search', () => {
    expect(searchExercises(BUILT_IN_EXERCISES, 'squat', null).length).toBeGreaterThanOrEqual(2);
    expect(searchExercises(BUILT_IN_EXERCISES, '', 'core').every((e) => e.muscle === 'core')).toBe(true);
    expect(new Set(BUILT_IN_EXERCISES.map((e) => e.id)).size).toBe(BUILT_IN_EXERCISES.length);
  });
});

const s = (date: string, bed: number, wake: number): SleepLog => ({ id: date, createdAt: date, date, bedMin: bed, wakeMin: wake, quality: null });

describe('sleep', () => {
  test('duration across midnight', () => {
    expect(sleepDuration(23 * 60, 7 * 60)).toBe(480);
    expect(sleepDuration(60, 9 * 60)).toBe(480);
    expect(sleepDuration(14 * 60, 15 * 60 + 30)).toBe(90); // nap
  });
  test('validation', () => {
    expect(validateSleep({ bedMin: null, wakeMin: 420 })).toMatch(/both/);
    expect(validateSleep({ bedMin: 420, wakeMin: 420 })).toMatch(/same/);
    expect(validateSleep({ bedMin: 1380, wakeMin: 420 })).toBeNull();
  });
  test('average bedtime handles midnight wrap', () => {
    const logs = [s('2026-12-10', 23 * 60 + 30, 420), s('2026-12-11', 30, 480)];
    expect(averageBedtime(logs, '2026-12-01', '2026-12-31')).toBe(0); // 23:30 & 00:30 → 00:00
  });
  test('variation needs 3 nights, debt never negative', () => {
    const logs = [s('2026-12-10', 1380, 420), s('2026-12-11', 1380, 420)];
    expect(bedtimeVariation(logs, '2026-12-01', '2026-12-31')).toBeNull();
    logs.push(s('2026-12-12', 1380, 420));
    expect(bedtimeVariation(logs, '2026-12-01', '2026-12-31')).toBe(0);
    expect(sleepDebt(logs, '2026-12-01', '2026-12-31', 480)).toBe(0);
    expect(sleepDebt([s('2026-12-12', 0, 360)], '2026-12-01', '2026-12-31', 480)).toBe(120);
  });
  test('nights series fills gaps with null', () => {
    const series = nightsSeries([s('2026-12-14', 1380, 420)], '2026-12-14', 3);
    expect(series.map((x) => x.minutes)).toEqual([null, null, 480]);
  });
});

describe('recovery', () => {
  test('readiness extremes and sleep', () => {
    expect(readinessScore({ soreness: 1, fatigue: 1, energy: 5, mood: 5 })).toBe(100);
    expect(readinessScore({ soreness: 5, fatigue: 5, energy: 1, mood: 1 })).toBe(0);
    const base = readinessScore({ soreness: 3, fatigue: 3, energy: 3, mood: null });
    expect(base).toBe(50);
    expect(readinessScore({ soreness: 3, fatigue: 3, energy: 3, mood: null }, 120)).toBeLessThan(base);
    expect(readinessScore({ soreness: 3, fatigue: 3, energy: 3, mood: null }, 480)).toBeGreaterThan(base);
    expect(readinessLabel(80)).toBe('Feeling ready');
    expect(readinessLabel(10)).toBe('Prioritise rest');
  });
  test('every screen gets the same readiness: ratings plus that morning’s sleep against the target', () => {
    const check = { id: 'c', createdAt: '2026-12-19', date: '2026-12-19', soreness: 2, fatigue: 2, energy: 4, mood: 4, restDay: false };
    const logs: SleepLog[] = [{ id: 's', createdAt: '2026-12-19', date: '2026-12-19', bedMin: 23 * 60, wakeMin: 7 * 60 + 15, quality: 4 }];
    // 8h15m slept, target 8h → the sleep part is full marks.
    expect(readinessFor(check, logs, 480)).toBe(readinessScore(check, 495, 480));
    // A 10h target lowers it; no sleep logged leaves sleep out entirely.
    expect(readinessFor(check, logs, 600)).toBeLessThan(readinessFor(check, logs, 480));
    expect(readinessFor(check, [], 480)).toBe(readinessScore(check));
    // The 7-day chart uses the same number as today's card.
    const series = readinessSeries([check], '2026-12-19', 7, logs, 600);
    expect(series[6].score).toBe(readinessFor(check, logs, 600));
    expect(series[0].score).toBeNull();
  });
  test('readiness bands match the wording', () => {
    expect([readinessBand(81), readinessLabel(81)]).toEqual(['good', 'Feeling ready']);
    expect([readinessBand(60), readinessLabel(60)]).toEqual(['moderate', 'Moderate']);
    expect(readinessBand(40)).toBe('low');
    expect(readinessBand(10)).toBe('low');
  });
  test('days since rest', () => {
    const c = (date: string, restDay: boolean) => ({ id: date, createdAt: date, date, soreness: 1, fatigue: 1, energy: 1, mood: null, restDay });
    expect(daysSinceRest([], '2026-12-14')).toBeNull();
    expect(daysSinceRest([c('2026-12-10', true), c('2026-12-12', false)], '2026-12-14')).toBe(4);
  });
  test('pain trend sorted, skips null', () => {
    const t = painTrend({ id: 'i', createdAt: '', name: '', area: '', startDate: '2026-12-01', status: 'active', rehabExercises: [],
      notes: [{ id: '2', date: '2026-12-05', pain: 3, text: '' }, { id: '1', date: '2026-12-02', pain: 6, text: '' }, { id: '3', date: '2026-12-06', pain: null, text: '' }] });
    expect(t.map((x) => x.pain)).toEqual([6, 3]);
  });
});

const ss = (date: string, minutes: number, rpe: number, extra: Partial<SportSession> = {}): SportSession => ({ id: date + minutes, createdAt: date, sportId: 's', date, kind: 'training', minutes, rpe, ...extra });

describe('sports', () => {
  test('session load and totals', () => {
    expect(sessionLoad({ minutes: 60, rpe: 7 })).toBe(420);
    expect(loadBetween([ss('2026-12-01', 60, 5), ss('2026-12-02', 30, 8)], '2026-12-01', '2026-12-02')).toBe(540);
  });
  test('ACWR needs 3 weeks of history', () => {
    expect(acwr([ss('2026-12-10', 60, 5)], '2026-12-14')).toBeNull();
    // build 28 consecutive days ending 2026-12-14
    const days: SportSession[] = [];
    for (let i = 0; i < 28; i++) { const d = new Date(Date.UTC(2026, 10, 17 + i)); days.push(ss(d.toISOString().slice(0, 10), 60, 5)); }
    expect(acwr(days, '2026-12-14')).toBe(1);
  });
  test('results and record', () => {
    expect(inferResult(2, 1)).toBe('win');
    expect(inferResult(1, 1)).toBe('draw');
    expect(inferResult(null, 1)).toBeNull();
    const r = record([ss('2026-12-01', 60, 7, { kind: 'match', result: 'win' }), ss('2026-12-02', 60, 7, { kind: 'match', result: 'loss' }), ss('2026-12-03', 60, 7)]);
    expect(r).toEqual({ played: 2, win: 1, loss: 1, draw: 0 });
  });
  test('fixtures sorted by date then time; validation', () => {
    const f = (id: string, date: string, time: number | null) => ({ id, createdAt: '', sportId: null, date, time, opponent: id, home: null });
    expect(upcomingFixtures([f('b', '2026-12-20', 900), f('a', '2026-12-20', 600), f('old', '2026-12-01', 0)], '2026-12-14').map((x) => x.id)).toEqual(['a', 'b']);
    expect(validateSession({ minutes: null, rpe: 5 })).toMatch(/how long/);
    expect(validateSession({ minutes: 60, rpe: null })).toMatch(/hard/);
  });
});

const fl = (date: string, name: string, calories: number, createdAt = date, protein: number | null = null): FoodLog => ({ id: name + date, createdAt, date, meal: 'lunch', name, servings: 1, calories, protein, carbs: null, fat: null, perServing: { calories, protein, carbs: null, fat: null } });

describe('nutrition', () => {
  test('scaling and macro-derived calories', () => {
    expect(scaleMacros({ calories: 200, protein: 10, carbs: null, fat: 5 }, 1.5)).toEqual({ calories: 300, protein: 15, carbs: null, fat: 7.5 });
    expect(caloriesFromMacros(10, 20, 5)).toBe(165);
    expect(caloriesFromMacros(null, null, null)).toBeNull();
  });
  test('totals, averages skip empty days, streak', () => {
    const logs = [fl('2026-12-14', 'Oats', 300, '1', 10), fl('2026-12-14', 'Rice', 400), fl('2026-12-12', 'Toast', 200)];
    expect(dayTotals(logs, '2026-12-14')).toMatchObject({ calories: 700, protein: 10, items: 2 });
    expect(averageCalories(logs, '2026-12-08', '2026-12-14')).toBe(450);
    expect(loggedDayStreak(logs, '2026-12-14')).toBe(1);
  });
  test('recent foods are distinct, newest first', () => {
    const logs = [fl('2026-12-12', 'Oats', 300, '2026-12-12T1'), fl('2026-12-14', 'oats', 300, '2026-12-14T1'), fl('2026-12-13', 'Rice', 400, '2026-12-13T1')];
    expect(recentFoods(logs).map((l) => l.name)).toEqual(['oats', 'Rice']);
  });
  test('validation', () => {
    expect(validateFood({ name: '', calories: 1, servings: 1 })).toMatch(/name/);
    expect(validateFood({ name: 'x', calories: null, servings: 1 })).toMatch(/calories/);
    expect(validateFood({ name: 'x', calories: 0, servings: 1 })).toBeNull();
  });
});
