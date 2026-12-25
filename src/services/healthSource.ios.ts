/**
 * Phone health data — iPhone (Apple Health / HealthKit).
 *
 * Read-only: ALLWARD never writes to Apple Health. Apple doesn't tell apps
 * whether read access was granted, so a user who said no simply gets no data.
 */
import {
  isHealthDataAvailable,
  queryCategorySamples,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
  queryWorkoutSamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';
import type { HealthAvailability, HealthPlatform, HrvMetric, RawHealthData, RawNutritionDay, RawWorkout } from '@/features/health/types';
import { appleSleepKind, appleWorkoutKind, toKcal } from '@/features/health/logic';
import { toDateKey } from '@/utilities/dates';

export const HEALTH_PLATFORM: HealthPlatform | null = 'apple_health';
export const HRV_METRIC: HrvMetric = 'sdnn';
export const CAN_OPEN_HEALTH_SETTINGS = false;

const READ = [
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKWorkoutTypeIdentifier',
  'HKQuantityTypeIdentifierDietaryEnergyConsumed',
  'HKQuantityTypeIdentifierDietaryProtein',
  'HKQuantityTypeIdentifierDietaryCarbohydrates',
  'HKQuantityTypeIdentifierDietaryFatTotal',
  'HKQuantityTypeIdentifierDietaryWater',
] as const;

/** Food and drink, each read as a daily total in the unit ALLWARD shows. */
const NUTRITION = [
  ['calories', 'HKQuantityTypeIdentifierDietaryEnergyConsumed', 'kcal'],
  ['protein', 'HKQuantityTypeIdentifierDietaryProtein', 'g'],
  ['carbs', 'HKQuantityTypeIdentifierDietaryCarbohydrates', 'g'],
  ['fat', 'HKQuantityTypeIdentifierDietaryFatTotal', 'g'],
  ['waterMl', 'HKQuantityTypeIdentifierDietaryWater', 'mL'],
] as const;

export async function availability(): Promise<HealthAvailability> {
  try {
    return isHealthDataAvailable() ? 'available' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function requestAccess(): Promise<boolean> {
  // Resolves once the sheet is closed; it can't reveal which types were allowed.
  await requestAuthorization({ toRead: READ });
  return true;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Each part is read on its own, so one type the user didn't allow doesn't stop the rest. */
async function safely<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await read();
  } catch {
    return empty;
  }
}

export async function readHealth(start: Date, end: Date): Promise<RawHealthData> {
  const date = { startDate: start, endDate: end };

  const sleep = await safely(async () => {
    const samples = await queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', { limit: 0, filter: { date } });
    return samples.map((s) => ({ start: s.startDate.toISOString(), end: s.endDate.toISOString(), kind: appleSleepKind(Number(s.value)) }));
  }, []);

  // Statistics de-duplicate iPhone + Apple Watch steps, unlike adding up samples.
  const steps = await safely(async () => {
    const buckets = await queryStatisticsCollectionForQuantity('HKQuantityTypeIdentifierStepCount', ['cumulativeSum'], startOfDay(start), { day: 1 }, { filter: { date } });
    return buckets
      .filter((b) => b.startDate && b.sumQuantity)
      .map((b) => ({ date: toDateKey(b.startDate as Date), value: b.sumQuantity!.quantity }));
  }, []);

  const restingHr = await safely(async () => {
    const samples = await queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', { limit: 0, filter: { date }, unit: 'count/min' });
    return samples.map((s) => ({ at: s.startDate.toISOString(), value: s.quantity }));
  }, []);

  const hrv = await safely(async () => {
    const samples = await queryQuantitySamples('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', { limit: 0, filter: { date }, unit: 'ms' });
    return samples.map((s) => ({ at: s.startDate.toISOString(), value: s.quantity }));
  }, []);

  const workouts = await safely(async () => {
    const proxies = await queryWorkoutSamples({ limit: 0, filter: { date } });
    const out: RawWorkout[] = [];
    for (const proxy of proxies) {
      // Keep plain data only and free the native object straight away.
      const w = proxy.toJSON();
      proxy.dispose();
      out.push({
        id: w.uuid,
        kind: appleWorkoutKind(Number(w.workoutActivityType)),
        start: w.startDate.toISOString(),
        end: w.endDate.toISOString(),
        energyKcal: w.totalEnergyBurned ? toKcal(w.totalEnergyBurned.quantity, w.totalEnergyBurned.unit) : null,
      });
    }
    return out;
  }, []);

  // Daily sums, like steps: statistics de-duplicate entries made by more than one app.
  const days = new Map<string, RawNutritionDay>();
  for (const [field, identifier, unit] of NUTRITION) {
    const buckets = await safely(() => queryStatisticsCollectionForQuantity(identifier, ['cumulativeSum'], startOfDay(start), { day: 1 }, { filter: { date }, unit }), []);
    for (const b of buckets) {
      if (!b.startDate || !b.sumQuantity) continue;
      const key = toDateKey(b.startDate as Date);
      const day = days.get(key) ?? { date: key, calories: null, protein: null, carbs: null, fat: null, waterMl: null };
      day[field] = b.sumQuantity.quantity;
      days.set(key, day);
    }
  }
  const nutrition = [...days.values()];

  return { sleep, steps, restingHr, hrv, workouts, nutrition };
}

/** Apple Health has no screen an app can open; the user goes to Settings → Health. */
export function openHealthSettings(): void {}

export async function revokeAccess(): Promise<boolean> {
  return false;
}
