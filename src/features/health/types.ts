import type { DateKey } from '@/utilities/dates';

/** Where phone health data comes from. */
export type HealthPlatform = 'apple_health' | 'health_connect';

/**
 * Whether this phone can share health data with ALLWARD.
 * - available: ready to ask for permission
 * - not_installed: Android phone without the Health Connect app
 * - update_required: Health Connect needs updating from the Play Store
 * - unsupported: web, iPad without Health, or an old phone
 */
export type HealthAvailability = 'available' | 'not_installed' | 'update_required' | 'unsupported';

/** Apple Health measures HRV as SDNN; Health Connect as RMSSD. They aren't comparable. */
export type HrvMetric = 'sdnn' | 'rmssd';

export type WorkoutKind =
  | 'running' | 'walking' | 'cycling' | 'swimming' | 'strength' | 'hiit' | 'cardio'
  | 'yoga' | 'hiking' | 'rowing' | 'sport' | 'other';

// ---- Raw data, as an adapter reads it from the phone (times are ISO strings) ----

export interface RawSleepSegment {
  start: string;
  end: string;
  kind: 'asleep' | 'inBed' | 'awake';
}

export interface RawPoint {
  at: string;
  value: number;
}

export interface RawDailyTotal {
  date: DateKey;
  value: number;
}

export interface RawWorkout {
  id: string;
  kind: WorkoutKind;
  start: string;
  end: string;
  energyKcal: number | null;
}

/** Daily food and drink totals, as the phone's health store adds them up (any part may be missing). */
export interface RawNutritionDay {
  date: DateKey;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  waterMl: number | null;
}

export interface RawHealthData {
  sleep: RawSleepSegment[];
  steps: RawDailyTotal[];
  restingHr: RawPoint[];
  hrv: RawPoint[];
  workouts: RawWorkout[];
  nutrition: RawNutritionDay[];
}

// ---- What ALLWARD keeps on the phone after a sync ----

export interface HealthNight {
  /** The morning you woke up. */
  date: DateKey;
  /** Minutes since midnight. */
  bedMin: number;
  wakeMin: number;
  /** Time actually asleep (awake gaps removed). */
  asleepMin: number;
}

export interface HealthDay {
  date: DateKey;
  steps: number | null;
  restingHr: number | null;
  hrv: number | null;
}

export interface HealthWorkout {
  id: string;
  kind: WorkoutKind;
  date: DateKey;
  /** Minutes since midnight. */
  startMin: number;
  durationMin: number;
  energyKcal: number | null;
}

/**
 * One day's food and drink from the phone's health store, written there by
 * other apps (MyFitnessPal, Cronometer and the like). Null: nothing recorded.
 */
export interface HealthNutritionDay {
  date: DateKey;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  waterMl: number | null;
}

export interface HealthSnapshot {
  nights: HealthNight[];
  days: HealthDay[];
  workouts: HealthWorkout[];
  nutrition: HealthNutritionDay[];
}
