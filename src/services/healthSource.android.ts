/**
 * Phone health data — Android (Health Connect).
 *
 * Read-only: ALLWARD never writes to Health Connect.
 */
import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  revokeAllPermissions,
  SdkAvailabilityStatus,
  type Permission,
  type RecordResult,
  type RecordType,
} from 'react-native-health-connect';
import type { HealthAvailability, HealthPlatform, HrvMetric, RawHealthData, RawNutritionDay, RawSleepSegment } from '@/features/health/types';
import { androidSleepKind, androidWorkoutKind } from '@/features/health/logic';
import { toDateKey } from '@/utilities/dates';

export const HEALTH_PLATFORM: HealthPlatform | null = 'health_connect';
export const HRV_METRIC: HrvMetric = 'rmssd';
export const CAN_OPEN_HEALTH_SETTINGS = true;

const READ_TYPES = ['SleepSession', 'Steps', 'RestingHeartRate', 'HeartRateVariabilityRmssd', 'ExerciseSession', 'Nutrition', 'Hydration'] as const;
const PERMISSIONS: Permission[] = READ_TYPES.map((recordType) => ({ accessType: 'read', recordType }));
/** Safety cap on paging through one record type. */
const MAX_PAGES = 20;

let ready: Promise<boolean> | null = null;
function ensureInitialised(): Promise<boolean> {
  ready ??= initialize().catch(() => {
    ready = null;
    return false;
  });
  return ready;
}

export async function availability(): Promise<HealthAvailability> {
  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update_required';
    return 'not_installed';
  } catch {
    return 'unsupported';
  }
}

export async function requestAccess(): Promise<boolean> {
  if (!(await ensureInitialised())) return false;
  const granted = await requestPermission(PERMISSIONS);
  return granted.some((p) => p.accessType === 'read');
}

async function grantedTypes(): Promise<Set<string>> {
  const granted = await getGrantedPermissions();
  return new Set(granted.filter((p) => p.accessType === 'read').map((p) => p.recordType as string));
}

async function readAll<T extends RecordType>(type: T, startTime: string, endTime: string): Promise<RecordResult<T>[]> {
  const out: RecordResult<T>[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await readRecords(type, { timeRangeFilter: { operator: 'between', startTime, endTime }, pageToken });
    out.push(...res.records);
    if (!res.pageToken) break;
    pageToken = res.pageToken;
  }
  return out;
}

async function safely<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await read();
  } catch {
    return empty;
  }
}

export async function readHealth(start: Date, end: Date): Promise<RawHealthData> {
  const empty: RawHealthData = { sleep: [], steps: [], restingHr: [], hrv: [], workouts: [], nutrition: [] };
  if (!(await ensureInitialised())) return empty;
  const allowed = await safely(grantedTypes, new Set<string>());
  const from = start.toISOString();
  const to = end.toISOString();

  const sleep = !allowed.has('SleepSession') ? [] : await safely(async () => {
    const sessions = await readAll('SleepSession', from, to);
    const segments: RawSleepSegment[] = [];
    for (const s of sessions) {
      const staged = (s.stages ?? [])
        .map((st) => ({ start: st.startTime, end: st.endTime, kind: androidSleepKind(st.stage) }))
        .filter((st): st is RawSleepSegment => st.kind !== null);
      // Without stages, the whole session counts as asleep.
      if (staged.length) segments.push(...staged);
      else segments.push({ start: s.startTime, end: s.endTime, kind: 'asleep' });
    }
    return segments;
  }, []);

  // Each local day from the start of the window to now.
  const dayRanges: { date: string; startTime: string; endTime: string }[] = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    dayRanges.push({ date: toDateKey(d), startTime: d.toISOString(), endTime: (next < end ? next : end).toISOString() });
  }

  // One aggregate per day: Health Connect removes duplicates across apps.
  const steps = !allowed.has('Steps') ? [] : await safely(async () => {
    const days: RawHealthData['steps'] = [];
    for (const r of dayRanges) {
      const res = await aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: r.startTime, endTime: r.endTime } });
      if (res.COUNT_TOTAL > 0) days.push({ date: r.date, value: res.COUNT_TOTAL });
    }
    return days;
  }, []);

  // Food and drink: daily totals of what other apps logged.
  const food = new Map<string, RawNutritionDay>();
  const dayOf = (date: string) => food.get(date) ?? { date, calories: null, protein: null, carbs: null, fat: null, waterMl: null };
  if (allowed.has('Nutrition')) {
    await safely(async () => {
      for (const r of dayRanges) {
        const res = await aggregateRecord({ recordType: 'Nutrition', timeRangeFilter: { operator: 'between', startTime: r.startTime, endTime: r.endTime } });
        const day = dayOf(r.date);
        day.calories = res.ENERGY_TOTAL?.inKilocalories ?? null;
        day.protein = res.PROTEIN_TOTAL?.inGrams ?? null;
        day.carbs = res.TOTAL_CARBOHYDRATE_TOTAL?.inGrams ?? null;
        day.fat = res.TOTAL_FAT_TOTAL?.inGrams ?? null;
        food.set(r.date, day);
      }
    }, undefined);
  }
  if (allowed.has('Hydration')) {
    await safely(async () => {
      for (const r of dayRanges) {
        const res = await aggregateRecord({ recordType: 'Hydration', timeRangeFilter: { operator: 'between', startTime: r.startTime, endTime: r.endTime } });
        const day = dayOf(r.date);
        day.waterMl = res.VOLUME_TOTAL?.inMilliliters ?? null;
        food.set(r.date, day);
      }
    }, undefined);
  }
  const nutrition = [...food.values()];

  const restingHr = !allowed.has('RestingHeartRate') ? [] : await safely(async () =>
    (await readAll('RestingHeartRate', from, to)).map((r) => ({ at: r.time, value: r.beatsPerMinute })), []);

  const hrv = !allowed.has('HeartRateVariabilityRmssd') ? [] : await safely(async () =>
    (await readAll('HeartRateVariabilityRmssd', from, to)).map((r) => ({ at: r.time, value: r.heartRateVariabilityMillis })), []);

  const workouts = !allowed.has('ExerciseSession') ? [] : await safely(async () =>
    (await readAll('ExerciseSession', from, to)).map((w) => ({
      id: w.metadata?.id ?? `${w.startTime}-${w.exerciseType}`,
      kind: androidWorkoutKind(w.exerciseType),
      start: w.startTime,
      end: w.endTime,
      energyKcal: null as number | null,
    })), []);

  return { sleep, steps, restingHr, hrv, workouts, nutrition };
}

export function openHealthSettings(): void {
  try {
    openHealthConnectSettings();
  } catch {
    // Nothing to open on this phone.
  }
}

export async function revokeAccess(): Promise<boolean> {
  try {
    if (!(await ensureInitialised())) return false;
    await revokeAllPermissions();
    return true;
  } catch {
    return false;
  }
}

