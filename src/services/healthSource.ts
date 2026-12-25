/**
 * Phone health data — web version.
 *
 * Browsers (and the web preview) have no Apple Health or Health Connect, so
 * everything here reports "unsupported". The phone app uses
 * healthSource.ios.ts (Apple Health) and healthSource.android.ts (Health Connect).
 */
import type { HealthAvailability, HealthPlatform, HrvMetric, RawHealthData } from '@/features/health/types';

export const HEALTH_PLATFORM: HealthPlatform | null = null;
export const HRV_METRIC: HrvMetric = 'sdnn';
/** True when the app can open the platform's own health permission screen. */
export const CAN_OPEN_HEALTH_SETTINGS = false;

export async function availability(): Promise<HealthAvailability> {
  return 'unsupported';
}

/** Shows the phone's permission screen. True if the user can now be read from. */
export async function requestAccess(): Promise<boolean> {
  return false;
}

export async function readHealth(_start: Date, _end: Date): Promise<RawHealthData> {
  return { sleep: [], steps: [], restingHr: [], hrv: [], workouts: [], nutrition: [] };
}

export function openHealthSettings(): void {}

/** Removes ALLWARD's access where the platform allows it (Health Connect does; Apple Health doesn't). */
export async function revokeAccess(): Promise<boolean> {
  return false;
}
