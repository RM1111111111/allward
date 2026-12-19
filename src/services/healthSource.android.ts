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
import type { HealthAvailability, HealthPlatform, HrvMetric, RawHealthData, RawSleepSegment } from '@/features/health/types';
import { androidSleepKind, androidWorkoutKind } from '@/features/health/logic';
import { toDateKey } from '@/utilities/dates';

export const HEALTH_PLATFORM: HealthPlatform | null = 'health_connect';
export const HRV_METRIC: HrvMetric = 'rmssd';
export const CAN_OPEN_HEALTH_SETTINGS = true;

const READ_TYPES = ['SleepSession', 'Steps', 'RestingHeartRate', 'HeartRateVariabilityRmssd', 'ExerciseSession'] as const;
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
  const empty: RawHealthData = { sleep: [], steps: [], restingHr: [], hrv: [], workouts: [] };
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

  // One aggregate per day: Health Connect removes duplicates across apps.
  const steps = !allowed.has('Steps') ? [] : await safely(async () => {
    const days: RawHealthData['steps'] = [];
    for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      const res = await aggregateRecord({ recordType: 'Steps', timeRangeFilter: { operator: 'between', startTime: d.toISOString(), endTime: (next < end ? next : end).toISOString() } });
      if (res.COUNT_TOTAL > 0) days.push({ date: toDateKey(d), value: res.COUNT_TOTAL });
    }
    return days;
  }, []);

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

  return { sleep, steps, restingHr, hrv, workouts };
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

