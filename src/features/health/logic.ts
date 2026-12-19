/**
 * Pure rules for phone health data (Apple Health / Health Connect).
 *
 * Adapters read raw samples from the phone; everything here turns them into
 * the nights, days and workouts ALLWARD shows. No platform code, so it is
 * unit-tested directly.
 */
import { addDays, toDateKey, type DateKey } from '@/utilities/dates';
import { average } from '@/utilities/format';
import type { SleepLog } from '@/features/sleep/types';
import type {
  HealthDay, HealthNight, HealthPlatform, HealthSnapshot, HealthWorkout, HrvMetric,
  RawHealthData, RawPoint, RawSleepSegment, WorkoutKind,
} from './types';

/** How far back each sync reads. */
export const SYNC_DAYS = 30;
/** How long synced data is kept on the phone. */
export const KEEP_DAYS = 90;
/** Automatic syncs happen at most this often (when the app opens). */
export const AUTO_SYNC_EVERY_MS = 60 * 60 * 1000;

const MIN = 60_000;
/** Awake gaps shorter than this stay part of the same night. */
const SAME_NIGHT_GAP_MIN = 60;
/** Shorter blocks are naps, not a night's sleep. */
const MIN_NIGHT_MIN = 120;
/** Anything longer is treated as bad data. */
const MAX_SEGMENT_MIN = 18 * 60;

export const PLATFORM_NAME: Record<HealthPlatform, string> = {
  apple_health: 'Apple Health',
  health_connect: 'Health Connect',
};

export const HRV_LABEL: Record<HrvMetric, string> = {
  sdnn: 'HRV (SDNN)',
  rmssd: 'HRV (RMSSD)',
};

export const WORKOUT_LABEL: Record<WorkoutKind, string> = {
  running: 'Run', walking: 'Walk', cycling: 'Ride', swimming: 'Swim', strength: 'Strength',
  hiit: 'HIIT', cardio: 'Cardio', yoga: 'Yoga & mobility', hiking: 'Hike', rowing: 'Row',
  sport: 'Sport', other: 'Workout',
};

// ---------- Workout types ----------

/** Apple HealthKit HKWorkoutActivityType raw values → ALLWARD kinds. */
const APPLE_WORKOUTS: Partial<Record<number, WorkoutKind>> = {
  37: 'running', 52: 'walking', 13: 'cycling', 74: 'cycling', 46: 'swimming',
  20: 'strength', 50: 'strength', 59: 'strength',
  63: 'hiit', 11: 'hiit', 30: 'hiit', 64: 'hiit', 65: 'hiit',
  16: 'cardio', 44: 'cardio', 68: 'cardio', 69: 'cardio', 73: 'cardio', 77: 'cardio', 14: 'cardio', 15: 'cardio', 78: 'cardio',
  57: 'yoga', 66: 'yoga', 62: 'yoga', 29: 'yoga', 72: 'yoga', 58: 'yoga', 33: 'yoga', 80: 'yoga',
  24: 'hiking', 35: 'rowing', 31: 'rowing',
  1: 'sport', 3: 'sport', 4: 'sport', 5: 'sport', 6: 'sport', 8: 'sport', 9: 'sport', 10: 'sport', 23: 'sport',
  25: 'sport', 27: 'sport', 28: 'sport', 34: 'sport', 36: 'sport', 41: 'sport', 42: 'sport', 43: 'sport',
  47: 'sport', 48: 'sport', 49: 'sport', 51: 'sport', 54: 'sport', 56: 'sport', 79: 'sport', 21: 'sport', 22: 'sport', 75: 'sport',
};

/** Health Connect ExerciseSessionRecord.exerciseType values → ALLWARD kinds. */
const ANDROID_WORKOUTS: Partial<Record<number, WorkoutKind>> = {
  56: 'running', 57: 'running', 79: 'walking', 8: 'cycling', 9: 'cycling', 73: 'swimming', 74: 'swimming',
  70: 'strength', 81: 'strength', 13: 'strength',
  1: 'strength', 3: 'strength', 6: 'strength', 7: 'strength', 15: 'strength', 17: 'strength', 18: 'strength', 19: 'strength',
  20: 'strength', 21: 'strength', 22: 'strength', 23: 'strength', 24: 'strength', 30: 'strength', 42: 'strength',
  43: 'strength', 49: 'strength', 67: 'strength', 77: 'strength',
  36: 'hiit', 10: 'hiit', 12: 'hiit', 40: 'hiit', 41: 'hiit',
  25: 'cardio', 26: 'cardio', 68: 'cardio', 69: 'cardio', 16: 'cardio',
  83: 'yoga', 48: 'yoga', 71: 'yoga', 33: 'yoga',
  37: 'hiking', 53: 'rowing', 54: 'rowing', 46: 'rowing',
  2: 'sport', 4: 'sport', 5: 'sport', 11: 'sport', 14: 'sport', 27: 'sport', 28: 'sport', 29: 'sport', 31: 'sport',
  32: 'sport', 34: 'sport', 35: 'sport', 38: 'sport', 44: 'sport', 50: 'sport', 51: 'sport', 52: 'sport', 55: 'sport',
  64: 'sport', 65: 'sport', 66: 'sport', 75: 'sport', 76: 'sport', 78: 'sport', 80: 'sport',
};

export function appleWorkoutKind(activityType: number): WorkoutKind {
  return APPLE_WORKOUTS[activityType] ?? 'other';
}

export function androidWorkoutKind(exerciseType: number): WorkoutKind {
  return ANDROID_WORKOUTS[exerciseType] ?? 'other';
}

/** Apple HealthKit HKCategoryValueSleepAnalysis: 0 in bed, 2 awake, 1/3/4/5 asleep. */
export function appleSleepKind(value: number): RawSleepSegment['kind'] {
  if (value === 0) return 'inBed';
  if (value === 2) return 'awake';
  return 'asleep';
}

/** Health Connect SleepStageType: 1 awake, 3 out of bed, 0 unknown, 2/4/5/6 asleep. */
export function androidSleepKind(stage: number): RawSleepSegment['kind'] | null {
  if (stage === 1 || stage === 3) return 'awake';
  if (stage === 2 || stage === 4 || stage === 5 || stage === 6) return 'asleep';
  return null;
}

/** Energy in kilocalories, whatever unit the phone used. */
export function toKcal(quantity: number, unit: string): number | null {
  if (!Number.isFinite(quantity) || quantity <= 0) return null;
  const u = unit.toLowerCase();
  if (u === 'kcal' || u === 'cal' || u === 'kilocalories') return Math.round(quantity);
  if (u === 'kj' || u === 'kilojoules') return Math.round(quantity / 4.184);
  if (u === 'j' || u === 'joules') return Math.round(quantity / 4184);
  if (u === 'calories') return Math.round(quantity / 1000);
  return null;
}

// ---------- Sleep ----------

type Interval = [number, number];

function minutesOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

/** The morning a sleep belongs to: anything ending before 6 pm counts for that day. */
function nightKey(endMs: number): DateKey {
  return toDateKey(new Date(endMs + 6 * 60 * MIN));
}

function intervals(segments: RawSleepSegment[], kind: RawSleepSegment['kind']): Interval[] {
  return segments
    .filter((s) => s.kind === kind)
    .map((s): Interval => [Date.parse(s.start), Date.parse(s.end)])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a && b - a <= MAX_SEGMENT_MIN * MIN)
    .sort((x, y) => x[0] - y[0]);
}

/** Joins overlapping intervals (several apps often record the same night). */
function union(list: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [a, b] of list) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function nightsFrom(list: Interval[]): Map<DateKey, HealthNight> {
  const merged = union(list);
  const blocks: { start: number; end: number; asleep: number }[] = [];
  for (const [a, b] of merged) {
    const last = blocks[blocks.length - 1];
    if (last && a - last.end <= SAME_NIGHT_GAP_MIN * MIN) {
      last.end = b;
      last.asleep += b - a;
    } else {
      blocks.push({ start: a, end: b, asleep: b - a });
    }
  }
  const byNight = new Map<DateKey, HealthNight>();
  for (const block of blocks) {
    const asleepMin = Math.round(block.asleep / MIN);
    if (asleepMin < MIN_NIGHT_MIN) continue;
    const date = nightKey(block.end);
    const existing = byNight.get(date);
    if (existing && existing.asleepMin >= asleepMin) continue;
    byNight.set(date, { date, bedMin: minutesOfDay(block.start), wakeMin: minutesOfDay(block.end), asleepMin });
  }
  return byNight;
}

/**
 * One night per morning from raw sleep samples. Asleep samples from every
 * source are combined; nights with only "in bed" samples (some apps record
 * nothing else) fall back to those.
 */
export function nightsFromSegments(segments: RawSleepSegment[]): HealthNight[] {
  const asleep = nightsFrom(intervals(segments, 'asleep'));
  const inBed = nightsFrom(intervals(segments, 'inBed'));
  for (const [date, night] of inBed) if (!asleep.has(date)) asleep.set(date, night);
  return [...asleep.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

// ---------- Days ----------

function dailyAverage(points: RawPoint[]): Map<DateKey, number> {
  const groups = new Map<DateKey, number[]>();
  for (const p of points) {
    const t = Date.parse(p.at);
    if (!Number.isFinite(t) || !Number.isFinite(p.value) || p.value <= 0) continue;
    const key = toDateKey(new Date(t));
    groups.set(key, [...(groups.get(key) ?? []), p.value]);
  }
  return new Map([...groups].map(([k, xs]) => [k, Math.round(average(xs) as number)]));
}

export function daysFromRaw(raw: Pick<RawHealthData, 'steps' | 'restingHr' | 'hrv'>): HealthDay[] {
  const steps = new Map(raw.steps.filter((s) => Number.isFinite(s.value) && s.value > 0).map((s) => [s.date, Math.round(s.value)]));
  const rhr = dailyAverage(raw.restingHr);
  const hrv = dailyAverage(raw.hrv);
  const keys = [...new Set([...steps.keys(), ...rhr.keys(), ...hrv.keys()])].sort();
  return keys.map((date) => ({ date, steps: steps.get(date) ?? null, restingHr: rhr.get(date) ?? null, hrv: hrv.get(date) ?? null }));
}

// ---------- Workouts ----------

export function workoutsFromRaw(raw: RawHealthData['workouts']): HealthWorkout[] {
  const seen = new Set<string>();
  const out: HealthWorkout[] = [];
  for (const w of raw) {
    const a = Date.parse(w.start);
    const b = Date.parse(w.end);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a || seen.has(w.id)) continue;
    const durationMin = Math.round((b - a) / MIN);
    if (durationMin < 1 || durationMin > 24 * 60) continue;
    seen.add(w.id);
    out.push({ id: w.id, kind: w.kind, date: toDateKey(new Date(a)), startMin: minutesOfDay(a), durationMin, energyKcal: w.energyKcal });
  }
  return out.sort((x, y) => (x.date === y.date ? x.startMin - y.startMin : x.date < y.date ? -1 : 1));
}

/** Everything one sync produced. */
export function snapshotFromRaw(raw: RawHealthData): HealthSnapshot {
  return { nights: nightsFromSegments(raw.sleep), days: daysFromRaw(raw), workouts: workoutsFromRaw(raw.workouts) };
}

/**
 * Combines a new sync with what is stored: the synced window is replaced (so
 * anything deleted in the health app disappears here too) and anything older
 * than KEEP_DAYS is dropped.
 */
export function mergeSnapshot(stored: HealthSnapshot, fresh: HealthSnapshot, windowStart: DateKey, today: DateKey): HealthSnapshot {
  const oldest = addDays(today, -(KEEP_DAYS - 1));
  const keep = <T extends { date: DateKey }>(old: T[], next: T[]) =>
    [...old.filter((x) => x.date < windowStart && x.date >= oldest), ...next.filter((x) => x.date >= oldest && x.date <= today)]
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { nights: keep(stored.nights, fresh.nights), days: keep(stored.days, fresh.days), workouts: keep(stored.workouts, fresh.workouts) };
}

export function isEmptySnapshot(s: HealthSnapshot): boolean {
  return !s.nights.length && !s.days.length && !s.workouts.length;
}

// ---------- Using the data ----------

/**
 * Sleep logs with health nights filled in: the user's own entry always wins,
 * and a health night appears only for mornings with no manual log.
 */
export function sleepLogsWithHealth(manual: SleepLog[], nights: HealthNight[], platform: HealthPlatform | null): SleepLog[] {
  if (!platform || !nights.length) return manual;
  const have = new Set(manual.map((l) => l.date));
  const imported: SleepLog[] = nights
    .filter((n) => !have.has(n.date))
    .map((n) => ({ id: `health-${n.date}`, createdAt: '', date: n.date, bedMin: n.bedMin, wakeMin: n.wakeMin, quality: null, asleepMin: n.asleepMin, source: platform }));
  return [...manual, ...imported];
}

export function isImportedSleep(log: SleepLog): boolean {
  return !!log.source;
}

export interface BaselineCompare {
  value: number;
  baseline: number;
  /** value − baseline */
  diff: number;
}

/**
 * The latest value in the last 3 days compared with the average of the 28
 * days before it. Needs 7+ earlier readings, otherwise null — a trend from
 * fewer readings would mislead.
 */
export function compareToBaseline(days: HealthDay[], field: 'restingHr' | 'hrv', today: DateKey): (BaselineCompare & { date: DateKey }) | null {
  const recent = days
    .filter((d) => d[field] !== null && d.date <= today && d.date >= addDays(today, -2))
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!recent) return null;
  const before = days.filter((d) => d[field] !== null && d.date < recent.date && d.date >= addDays(recent.date, -28)).map((d) => d[field] as number);
  if (before.length < 7) return null;
  const baseline = Math.round(average(before) as number);
  const value = recent[field] as number;
  return { date: recent.date, value, baseline, diff: value - baseline };
}

export function stepsAverage(days: HealthDay[], from: DateKey, to: DateKey): number | null {
  const xs = days.filter((d) => d.steps !== null && d.date >= from && d.date <= to).map((d) => d.steps as number);
  const a = average(xs);
  return a === null ? null : Math.round(a);
}

export function dayFor(days: HealthDay[], date: DateKey): HealthDay | undefined {
  return days.find((d) => d.date === date);
}

/** Plain-language note about resting HR / HRV against the user's own normal. Never a diagnosis. */
export function trendNote(field: 'restingHr' | 'hrv', c: BaselineCompare | null): string | null {
  if (!c) return null;
  const pct = c.baseline ? Math.abs(c.diff) / c.baseline : 0;
  if (field === 'restingHr') {
    if (c.diff >= 5) return 'Resting heart rate is above your normal. Poor sleep, stress, alcohol or getting sick can all do this — consider an easier day.';
    if (c.diff <= -3) return 'Resting heart rate is a little below your normal.';
    return 'Resting heart rate is around your normal.';
  }
  if (pct >= 0.15 && c.diff < 0) return 'HRV is lower than your normal, which often follows hard training, poor sleep or stress.';
  if (pct >= 0.15 && c.diff > 0) return 'HRV is higher than your normal.';
  return 'HRV is around your normal.';
}

/** Whether an automatic sync is due. */
export function autoSyncDue(lastSyncAt: string | null, now: Date): boolean {
  if (!lastSyncAt) return true;
  const t = Date.parse(lastSyncAt);
  return !Number.isFinite(t) || now.getTime() - t >= AUTO_SYNC_EVERY_MS;
}

/** "Synced 5 min ago" style label. */
export function syncedLabel(lastSyncAt: string | null, now: Date): string {
  if (!lastSyncAt) return 'Not synced yet';
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(lastSyncAt)) / MIN));
  if (!Number.isFinite(mins)) return 'Not synced yet';
  if (mins < 1) return 'Synced just now';
  if (mins < 60) return `Synced ${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Synced ${hours} h ago`;
  const days = Math.round(hours / 24);
  return `Synced ${days} day${days === 1 ? '' : 's'} ago`;
}
