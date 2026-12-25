jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// The phone connector is swapped for a fake: no Apple Health or Health Connect in tests.
jest.mock('@/services/healthSource', () => ({
  HEALTH_PLATFORM: 'apple_health',
  HRV_METRIC: 'sdnn',
  CAN_OPEN_HEALTH_SETTINGS: false,
  availability: jest.fn(),
  requestAccess: jest.fn(),
  readHealth: jest.fn(),
  openHealthSettings: jest.fn(),
  revokeAccess: jest.fn(),
}));

import {
  androidSleepKind, androidWorkoutKind, appleSleepKind, appleWorkoutKind, autoSyncDue, averageCaloriesWithHealth,
  caloriesSeriesWithHealth, compareToBaseline, daysFromRaw, isEmptySnapshot, KEEP_DAYS, mergeSnapshot, nightsFromSegments,
  nutritionDay, nutritionFromRaw, sleepLogsWithHealth, snapshotFromRaw, syncedLabel, toKcal, trendNote, workoutsFromRaw,
} from '@/features/health/logic';
import type { HealthDay, HealthNutritionDay, HealthSnapshot, RawHealthData, RawNutritionDay, RawSleepSegment } from '@/features/health/types';
import type { FoodLog } from '@/features/nutrition/types';
import type { SleepLog } from '@/features/sleep/types';
import { connectHealth, disconnectHealth, syncHealth, syncIfDue } from '@/services/health';
import { exportAllData, eraseAllData, useHealth, useNutrition, useSleep } from '@/state';
import { BACKUP_STORES } from '@/features/backup/logic';
import { currentAiContextInputs } from '@/services/ai';
import { addDays, toDateKey } from '@/utilities/dates';

const mockSource = jest.requireMock('@/services/healthSource') as Record<string, jest.Mock> & { HEALTH_PLATFORM: string | null };

/** A local time on 2026-12-<day>, as an ISO string. */
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString();
const seg = (kind: RawSleepSegment['kind'], d1: number, h1: number, m1: number, d2: number, h2: number, m2: number): RawSleepSegment =>
  ({ kind, start: at(d1, h1, m1), end: at(d2, h2, m2) });
const EMPTY_RAW: RawHealthData = { sleep: [], steps: [], restingHr: [], hrv: [], workouts: [], nutrition: [] };

describe('phone health: platform codes', () => {
  it('maps Apple sleep values and Health Connect sleep stages', () => {
    expect(appleSleepKind(0)).toBe('inBed');
    expect(appleSleepKind(2)).toBe('awake');
    expect([1, 3, 4, 5].map(appleSleepKind)).toEqual(['asleep', 'asleep', 'asleep', 'asleep']);
    expect(androidSleepKind(1)).toBe('awake');
    expect(androidSleepKind(3)).toBe('awake');
    expect([2, 4, 5, 6].map(androidSleepKind)).toEqual(['asleep', 'asleep', 'asleep', 'asleep']);
    expect(androidSleepKind(0)).toBeNull();
  });

  it('maps workout types and falls back to "other"', () => {
    expect(appleWorkoutKind(37)).toBe('running');
    expect(appleWorkoutKind(50)).toBe('strength');
    expect(appleWorkoutKind(63)).toBe('hiit');
    expect(appleWorkoutKind(3000)).toBe('other');
    expect(androidWorkoutKind(56)).toBe('running');
    expect(androidWorkoutKind(70)).toBe('strength');
    expect(androidWorkoutKind(0)).toBe('other');
    expect(androidWorkoutKind(999)).toBe('other');
  });

  it('converts energy to kcal and ignores nonsense', () => {
    expect(toKcal(400, 'kcal')).toBe(400);
    expect(toKcal(400, 'Cal')).toBe(400);
    expect(toKcal(1674, 'kJ')).toBe(400);
    expect(toKcal(0, 'kcal')).toBeNull();
    expect(toKcal(5, 'furlongs')).toBeNull();
  });
});

describe('phone health: sleep nights', () => {
  it('builds one night per morning, without awake gaps', () => {
    const nights = nightsFromSegments([
      seg('asleep', 17, 23, 0, 18, 2, 0),
      seg('awake', 18, 2, 0, 18, 2, 30),
      seg('asleep', 18, 2, 30, 18, 7, 0),
    ]);
    expect(nights).toEqual([{ date: '2026-12-18', bedMin: 23 * 60, wakeMin: 7 * 60, asleepMin: 450 }]);
  });

  it('doesn’t double count when a watch and a phone record the same night', () => {
    const nights = nightsFromSegments([
      seg('asleep', 17, 23, 0, 18, 7, 0),
      seg('asleep', 17, 23, 30, 18, 6, 30),
      seg('asleep', 18, 6, 0, 18, 7, 15),
    ]);
    expect(nights).toHaveLength(1);
    expect(nights[0].asleepMin).toBe(495);
    expect(nights[0].wakeMin).toBe(7 * 60 + 15);
  });

  it('ignores naps and keeps the main sleep', () => {
    const nights = nightsFromSegments([
      seg('asleep', 17, 22, 30, 18, 6, 30),
      seg('asleep', 18, 14, 0, 18, 14, 40),
    ]);
    expect(nights).toHaveLength(1);
    expect(nights[0].bedMin).toBe(22 * 60 + 30);
  });

  it('falls back to "in bed" when an app records nothing else', () => {
    const nights = nightsFromSegments([seg('inBed', 19, 23, 0, 20, 6, 0), seg('asleep', 18, 23, 0, 19, 7, 0)]);
    expect(nights.map((n) => n.date)).toEqual(['2026-12-19', '2026-12-20']);
    expect(nights[1].asleepMin).toBe(420);
  });

  it('drops broken samples', () => {
    expect(nightsFromSegments([{ kind: 'asleep', start: 'nope', end: at(18, 7) }, seg('asleep', 18, 7, 0, 18, 6, 0)])).toEqual([]);
  });
});

describe('phone health: days and workouts', () => {
  it('averages resting heart rate and HRV per day and keeps step totals', () => {
    const days = daysFromRaw({
      steps: [{ date: '2026-12-18', value: 9123.4 }, { date: '2026-12-19', value: 0 }],
      restingHr: [{ at: at(18, 6), value: 58 }, { at: at(18, 20), value: 61 }, { at: at(19, 6), value: -1 }],
      hrv: [{ at: at(19, 3), value: 48.6 }],
    });
    expect(days).toEqual([
      { date: '2026-12-18', steps: 9123, restingHr: 60, hrv: null },
      { date: '2026-12-19', steps: null, restingHr: null, hrv: 49 },
    ]);
  });

  it('keeps valid workouts once each, in order', () => {
    const list = workoutsFromRaw([
      { id: 'b', kind: 'running', start: at(18, 17), end: at(18, 17, 42), energyKcal: 410 },
      { id: 'a', kind: 'strength', start: at(18, 7), end: at(18, 8), energyKcal: null },
      { id: 'a', kind: 'strength', start: at(18, 7), end: at(18, 8), energyKcal: null },
      { id: 'c', kind: 'walking', start: at(18, 9), end: at(18, 9), energyKcal: null },
    ]);
    expect(list.map((w) => [w.id, w.durationMin, w.startMin])).toEqual([['a', 60, 420], ['b', 42, 1020]]);
  });

  it('replaces the synced window and forgets data older than the keep limit', () => {
    const today = '2026-12-19';
    const windowStart = addDays(today, -29);
    const stored: HealthSnapshot = {
      nights: [
        { date: addDays(today, -(KEEP_DAYS + 5)), bedMin: 0, wakeMin: 420, asleepMin: 420 },
        { date: addDays(today, -40), bedMin: 0, wakeMin: 420, asleepMin: 420 },
        { date: addDays(today, -1), bedMin: 0, wakeMin: 420, asleepMin: 420 },
      ],
      days: [], workouts: [], nutrition: [],
    };
    const fresh: HealthSnapshot = { nights: [{ date: today, bedMin: 60, wakeMin: 480, asleepMin: 400 }], days: [], workouts: [], nutrition: [] };
    const merged = mergeSnapshot(stored, fresh, windowStart, today);
    // The old in-window night is gone because the phone no longer has it.
    expect(merged.nights.map((n) => n.date)).toEqual([addDays(today, -40), today]);
  });
});

describe('phone health: using the data', () => {
  const manual: SleepLog = { id: 'm1', createdAt: 'x', date: '2026-12-18', bedMin: 1380, wakeMin: 420, quality: 4 };
  const nights = [
    { date: '2026-12-18', bedMin: 1320, wakeMin: 360, asleepMin: 400 },
    { date: '2026-12-19', bedMin: 1350, wakeMin: 390, asleepMin: 410 },
  ];

  it('fills in nights but never overrides the user’s own log', () => {
    const logs = sleepLogsWithHealth([manual], nights, 'apple_health');
    expect(logs).toHaveLength(2);
    expect(logs.find((l) => l.date === '2026-12-18')).toBe(manual);
    expect(logs.find((l) => l.date === '2026-12-19')).toMatchObject({ source: 'apple_health', asleepMin: 410, quality: null });
    expect(sleepLogsWithHealth([manual], nights, null)).toEqual([manual]);
  });

  it('compares with the user’s own normal only after a week of readings', () => {
    const today = '2026-12-19';
    const days: HealthDay[] = Array.from({ length: 6 }, (_, i) => ({ date: addDays(today, -(i + 1)), steps: null, restingHr: 60, hrv: 50 }));
    days.push({ date: today, steps: null, restingHr: 67, hrv: 40 });
    expect(compareToBaseline(days, 'restingHr', today)).toBeNull();
    days.push({ date: addDays(today, -7), steps: null, restingHr: 60, hrv: 50 });
    expect(compareToBaseline(days, 'restingHr', today)).toEqual({ date: today, value: 67, baseline: 60, diff: 7 });
    expect(trendNote('restingHr', compareToBaseline(days, 'restingHr', today))).toMatch(/above your normal/);
    expect(trendNote('hrv', compareToBaseline(days, 'hrv', today))).toMatch(/lower than your normal/);
    expect(trendNote('hrv', null)).toBeNull();
    // A reading more than 3 days old isn't "today".
    expect(compareToBaseline(days.filter((d) => d.date !== today), 'restingHr', addDays(today, 5))).toBeNull();
  });

  it('labels sync times and decides when an automatic sync is due', () => {
    const now = new Date(2026, 11, 19, 12, 0);
    expect(syncedLabel(null, now)).toBe('Not synced yet');
    expect(syncedLabel(new Date(2026, 11, 19, 11, 55).toISOString(), now)).toBe('Synced 5 min ago');
    expect(syncedLabel(new Date(2026, 11, 19, 9, 0).toISOString(), now)).toBe('Synced 3 h ago');
    expect(syncedLabel(new Date(2026, 11, 17, 12, 0).toISOString(), now)).toBe('Synced 2 days ago');
    expect(autoSyncDue(null, now)).toBe(true);
    expect(autoSyncDue(new Date(2026, 11, 19, 11, 30).toISOString(), now)).toBe(false);
    expect(autoSyncDue(new Date(2026, 11, 19, 10, 59).toISOString(), now)).toBe(true);
  });
});

describe('phone health: connecting and syncing', () => {
  const now = new Date(2026, 11, 19, 12, 0);
  const raw: RawHealthData = {
    sleep: [seg('asleep', 18, 23, 0, 19, 7, 0)],
    steps: [{ date: '2026-12-19', value: 4000 }],
    restingHr: [{ at: at(19, 6), value: 57 }],
    hrv: [],
    workouts: [{ id: 'w1', kind: 'running', start: at(18, 17), end: at(18, 17, 30), energyKcal: 300 }],
    nutrition: [],
  };

  beforeEach(async () => {
    await eraseAllData();
    jest.clearAllMocks();
    mockSource.HEALTH_PLATFORM = 'apple_health';
    mockSource.availability.mockResolvedValue('available');
    mockSource.requestAccess.mockResolvedValue(true);
    mockSource.readHealth.mockResolvedValue(raw);
    mockSource.revokeAccess.mockResolvedValue(false);
  });

  it('asks permission, then reads the last 30 days', async () => {
    const r = await connectHealth(now);
    expect(r).toEqual({ ok: true, sync: { ok: true, nights: 1, days: 1, workouts: 1, nutritionDays: 0, empty: false } });
    const [start, end] = mockSource.readHealth.mock.calls[0];
    expect(toDateKey(start)).toBe('2026-11-19');
    expect(end).toBe(now);
    const h = useHealth.getState();
    expect(h.platform).toBe('apple_health');
    expect(h.hrvMetric).toBe('sdnn');
    expect(h.lastSyncAt).toBe(now.toISOString());
    expect(h.nights).toEqual([{ date: '2026-12-19', bedMin: 1380, wakeMin: 420, asleepMin: 480 }]);
  });

  it('reads nothing when permission is refused or the phone can’t', async () => {
    mockSource.requestAccess.mockResolvedValueOnce(false);
    expect(await connectHealth(now)).toEqual({ ok: false, reason: 'denied' });
    mockSource.availability.mockResolvedValueOnce('not_installed');
    expect(await connectHealth(now)).toEqual({ ok: false, reason: 'not_installed' });
    expect(mockSource.readHealth).not.toHaveBeenCalled();
    expect(useHealth.getState().platform).toBeNull();
  });

  it('doesn’t sync when not connected, and reports a failed read without losing data', async () => {
    expect(await syncHealth(now)).toEqual({ ok: false, reason: 'not_connected' });
    await connectHealth(now);
    mockSource.readHealth.mockRejectedValueOnce(new Error('boom'));
    expect(await syncHealth(now)).toEqual({ ok: false, reason: 'failed' });
    expect(useHealth.getState().nights).toHaveLength(1);
  });

  it('says so when the health app had nothing', async () => {
    mockSource.readHealth.mockResolvedValueOnce(EMPTY_RAW);
    const r = await connectHealth(now);
    expect(r).toEqual({ ok: true, sync: { ok: true, nights: 0, days: 0, workouts: 0, nutritionDays: 0, empty: true } });
  });

  it('syncs automatically at most once an hour', async () => {
    await connectHealth(now);
    mockSource.readHealth.mockClear();
    expect(syncIfDue(new Date(now.getTime() + 30 * 60_000))).toBeNull();
    expect(mockSource.readHealth).not.toHaveBeenCalled();
    await syncIfDue(new Date(now.getTime() + 61 * 60_000));
    expect(mockSource.readHealth).toHaveBeenCalledTimes(1);
  });

  it('disconnects keeping or deleting what was read', async () => {
    await connectHealth(now);
    await disconnectHealth(true);
    expect(useHealth.getState()).toMatchObject({ platform: null, dataFrom: 'apple_health' });
    expect(useHealth.getState().nights).toHaveLength(1);
    expect(mockSource.revokeAccess).toHaveBeenCalled();
    await connectHealth(now);
    await disconnectHealth(false);
    expect(useHealth.getState()).toMatchObject({ platform: null, dataFrom: null, nights: [], days: [], workouts: [] });
  });

  it('never mixes data from two different health apps', async () => {
    await connectHealth(now);
    await disconnectHealth(true);
    useHealth.getState().connect('health_connect', now.toISOString(), 'rmssd');
    expect(useHealth.getState()).toMatchObject({ dataFrom: 'health_connect', nights: [], lastSyncAt: null });
  });
});

describe('phone health: privacy', () => {
  beforeEach(async () => {
    await eraseAllData();
    mockSource.availability.mockResolvedValue('available');
    mockSource.requestAccess.mockResolvedValue(true);
    mockSource.readHealth.mockResolvedValue({ ...EMPTY_RAW, sleep: [seg('asleep', 18, 23, 0, 19, 7, 0)] });
  });

  it('is never part of cloud backup', () => {
    expect(BACKUP_STORES).not.toContain('allward.health');
  });

  it('is never sent to ALLWARD AI', async () => {
    await connectHealth(new Date(2026, 11, 19, 12));
    expect(useHealth.getState().nights).toHaveLength(1);
    useSleep.getState().saveLog({ date: '2026-12-10', bedMin: 1380, wakeMin: 420, quality: 3 });
    const inputs = currentAiContextInputs();
    expect(inputs.sleepLogs.map((l) => l.date)).toEqual(['2026-12-10']);
  });

  it('food and water read from the phone are never sent to ALLWARD AI either', async () => {
    mockSource.readHealth.mockResolvedValue({ ...EMPTY_RAW, nutrition: [{ date: '2026-12-19', calories: 2100, protein: 120, carbs: 200, fat: 70, waterMl: 1500 }] });
    await connectHealth(new Date(2026, 11, 19, 12));
    expect(useHealth.getState().nutrition).toHaveLength(1);
    const inputs = currentAiContextInputs();
    expect(inputs.foodLogs).toEqual([]);
    expect(inputs.water).toEqual([]);
  });

  it('is included in “Export my data” and removed by “Erase everything”', async () => {
    await connectHealth(new Date(2026, 11, 19, 12));
    expect(exportAllData().phoneHealth).toMatchObject({ source: 'apple_health', nights: [{ date: '2026-12-19' }] });
    await eraseAllData();
    expect(useHealth.getState()).toMatchObject({ platform: null, nights: [] });
  });
});

describe('phone health: snapshot', () => {
  it('turns raw data into nights, days and workouts', () => {
    const s = snapshotFromRaw({ ...EMPTY_RAW, steps: [{ date: '2026-12-01', value: 10 }] });
    expect(s).toEqual({ nights: [], days: [{ date: '2026-12-01', steps: 10, restingHr: null, hrv: null }], workouts: [], nutrition: [] });
  });
});

describe('phone health: food and water', () => {
  const raw = (date: string, over: Partial<RawNutritionDay> = {}): RawNutritionDay =>
    ({ date, calories: null, protein: null, carbs: null, fat: null, waterMl: null, ...over });
  const hday = (date: string, over: Partial<HealthNutritionDay> = {}): HealthNutritionDay =>
    ({ date, calories: null, protein: null, carbs: null, fat: null, waterMl: null, ...over });
  const food = (date: string, calories: number, protein = 0): FoodLog => ({
    id: `f-${date}-${calories}`, createdAt: '', date, meal: 'lunch', name: 'Meal', servings: 1,
    calories, protein, carbs: 0, fat: 0, perServing: { calories, protein, carbs: 0, fat: 0 },
  });

  it('keeps days with food or drink, rounding sensibly and dropping zeros and impossible amounts', () => {
    expect(nutritionFromRaw([
      raw('2026-12-02', { calories: 2104.6, protein: 121.26, waterMl: 1499.6 }),
      raw('2026-12-01', { calories: 0, protein: 0, waterMl: 0 }),
      raw('2026-12-03', { calories: 250_000, fat: 65.04 }),
    ])).toEqual([
      hday('2026-12-02', { calories: 2105, protein: 121.3, waterMl: 1500 }),
      hday('2026-12-03', { fat: 65 }),
    ]);
  });

  it('a date read twice keeps the larger figure for each part', () => {
    expect(nutritionFromRaw([raw('2026-12-02', { calories: 1800 }), raw('2026-12-02', { calories: 1500, waterMl: 900 })]))
      .toEqual([hday('2026-12-02', { calories: 1800, waterMl: 900 })]);
  });

  it('fills in a day with no food logged in ALLWARD', () => {
    const d = nutritionDay([], [], [hday('2026-12-19', { calories: 2100, protein: 120, carbs: 210, fat: 70, waterMl: 1500 })], 'apple_health', '2026-12-19');
    expect(d).toEqual({ calories: 2100, protein: 120, carbs: 210, fat: 70, items: 0, waterMl: 1500, foodFrom: 'apple_health', waterFrom: 'apple_health' });
  });

  it('the user’s own log wins: food logged in ALLWARD replaces the health app’s totals, never adds to them', () => {
    const d = nutritionDay([food('2026-12-19', 600, 40)], [], [hday('2026-12-19', { calories: 2100, protein: 120, waterMl: 1500 })], 'apple_health', '2026-12-19');
    expect(d).toMatchObject({ calories: 600, protein: 40, items: 1, foodFrom: 'allward' });
    // Water is decided on its own: none logged here, so the health app's water still counts.
    expect(d).toMatchObject({ waterMl: 1500, waterFrom: 'apple_health' });
    const w = nutritionDay([], [{ date: '2026-12-19', ml: 500 }], [hday('2026-12-19', { waterMl: 1500 })], 'apple_health', '2026-12-19');
    expect(w).toMatchObject({ waterMl: 500, waterFrom: 'allward', foodFrom: null });
  });

  it('uses nothing from the health app once it is disconnected and its data deleted', () => {
    const d = nutritionDay([], [], [hday('2026-12-19', { calories: 2100 })], null, '2026-12-19');
    expect(d).toMatchObject({ calories: 0, foodFrom: null, waterFrom: null });
  });

  it('a day with only water from the health app has no food source', () => {
    expect(nutritionDay([], [], [hday('2026-12-19', { waterMl: 800 })], 'health_connect', '2026-12-19'))
      .toMatchObject({ calories: 0, foodFrom: null, waterMl: 800, waterFrom: 'health_connect' });
  });

  it('the week’s calories and average count filled-in days, and skip empty days rather than counting them as zero', () => {
    const health = [hday('2026-12-17', { calories: 2000 }), hday('2026-12-19', { calories: 1800 })];
    const logs = [food('2026-12-18', 2400), food('2026-12-19', 500)];
    const series = caloriesSeriesWithHealth(logs, health, 'apple_health', '2026-12-19', 3);
    expect(series).toEqual([
      { date: '2026-12-17', calories: 2000, fromHealth: true },
      { date: '2026-12-18', calories: 2400, fromHealth: false },
      { date: '2026-12-19', calories: 500, fromHealth: false },
    ]);
    expect(averageCaloriesWithHealth(logs, health, 'apple_health', '2026-12-13', '2026-12-19')).toBe(Math.round((2000 + 2400 + 500) / 3));
  });

  it('a sync stores food and water, replacing the synced window, and counts them', async () => {
    await eraseAllData();
    mockSource.availability.mockResolvedValue('available');
    mockSource.requestAccess.mockResolvedValue(true);
    mockSource.readHealth.mockResolvedValue({ ...EMPTY_RAW, nutrition: [raw('2026-12-18', { calories: 1900 }), raw('2026-12-19', { waterMl: 1200 })] });
    const r = await connectHealth(new Date(2026, 11, 19, 12));
    expect(r).toMatchObject({ ok: true, sync: { ok: true, nutritionDays: 2, empty: false } });
    expect(useHealth.getState().nutrition.map((d) => d.date)).toEqual(['2026-12-18', '2026-12-19']);
    // Deleted in the other app: gone here at the next sync.
    mockSource.readHealth.mockResolvedValue({ ...EMPTY_RAW, nutrition: [raw('2026-12-19', { waterMl: 1200 })] });
    await syncHealth(new Date(2026, 11, 19, 14));
    expect(useHealth.getState().nutrition.map((d) => d.date)).toEqual(['2026-12-19']);
    expect(exportAllData().phoneHealth).toMatchObject({ nutrition: [{ date: '2026-12-19', waterMl: 1200 }] });
    // Nothing read from the phone ever lands in the user's own (backed-up) food log.
    expect(useNutrition.getState().logs).toEqual([]);
    expect(useNutrition.getState().water).toEqual([]);
    await disconnectHealth(false);
    expect(useHealth.getState().nutrition).toEqual([]);
  });

  it('only food and water still counts as something read', () => {
    expect(isEmptySnapshot({ nights: [], days: [], workouts: [], nutrition: [hday('2026-12-19', { calories: 100 })] })).toBe(false);
  });
});
