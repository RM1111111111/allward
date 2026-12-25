/**
 * Apple Health / Health Connect sync.
 *
 * Reads the last SYNC_DAYS days from the phone's health store and keeps the
 * results in the device-only health store. Read-only, never backed up, never
 * sent to ALLWARD AI.
 */
import { AppState } from 'react-native';
import * as source from './healthSource';
import { useHealth } from '@/state/health';
import { autoSyncDue, isEmptySnapshot, mergeSnapshot, snapshotFromRaw, SYNC_DAYS } from '@/features/health/logic';
import type { HealthAvailability, HealthPlatform } from '@/features/health/types';
import { addDays, toDateKey } from '@/utilities/dates';

export const HEALTH_PLATFORM: HealthPlatform | null = source.HEALTH_PLATFORM;
export const CAN_OPEN_HEALTH_SETTINGS = source.CAN_OPEN_HEALTH_SETTINGS;

export function healthAvailability(): Promise<HealthAvailability> {
  return source.availability();
}

export type SyncResult =
  | { ok: true; nights: number; days: number; workouts: number; nutritionDays: number; empty: boolean }
  | { ok: false; reason: 'not_connected' | 'unavailable' | 'failed' };

let running: Promise<SyncResult> | null = null;

/** Reads the last SYNC_DAYS days and replaces that window in the store. */
export function syncHealth(now: Date = new Date()): Promise<SyncResult> {
  if (running) return running;
  running = (async (): Promise<SyncResult> => {
    if (!useHealth.getState().platform) return { ok: false, reason: 'not_connected' };
    if ((await source.availability()) !== 'available') return { ok: false, reason: 'unavailable' };
    const today = toDateKey(now);
    const windowStart = addDays(today, -(SYNC_DAYS - 1));
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - SYNC_DAYS);
    try {
      const fresh = snapshotFromRaw(await source.readHealth(start, now));
      // The user may have disconnected while the phone was reading.
      if (!useHealth.getState().platform) return { ok: false, reason: 'not_connected' };
      const s = useHealth.getState();
      const merged = mergeSnapshot({ nights: s.nights, days: s.days, workouts: s.workouts, nutrition: s.nutrition }, fresh, windowStart, today);
      s.applySync(merged, now.toISOString());
      return { ok: true, nights: fresh.nights.length, days: fresh.days.length, workouts: fresh.workouts.length, nutritionDays: fresh.nutrition.length, empty: isEmptySnapshot(fresh) };
    } catch {
      return { ok: false, reason: 'failed' };
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

export type ConnectResult =
  | { ok: true; sync: SyncResult }
  | { ok: false; reason: 'unsupported' | 'not_installed' | 'update_required' | 'denied' | 'failed' };

/** Asks the phone for permission, then runs the first sync. */
export async function connectHealth(now: Date = new Date()): Promise<ConnectResult> {
  const platform = source.HEALTH_PLATFORM;
  if (!platform) return { ok: false, reason: 'unsupported' };
  const available = await source.availability();
  if (available !== 'available') return { ok: false, reason: available };
  try {
    if (!(await source.requestAccess())) return { ok: false, reason: 'denied' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
  useHealth.getState().connect(platform, now.toISOString(), source.HRV_METRIC);
  return { ok: true, sync: await syncHealth(now) };
}

/** Stops syncing. On Android, also removes ALLWARD's Health Connect access. */
export async function disconnectHealth(keepData: boolean): Promise<{ revoked: boolean }> {
  useHealth.getState().disconnect(keepData);
  return { revoked: await source.revokeAccess() };
}

export function openHealthSettings(): void {
  source.openHealthSettings();
}

/** Syncs when the app opens, at most once an hour, if connected. */
export function syncIfDue(now: Date = new Date()): Promise<SyncResult> | null {
  const { platform, lastSyncAt } = useHealth.getState();
  if (!platform || !autoSyncDue(lastSyncAt, now)) return null;
  return syncHealth(now);
}

/** Syncs now (if due) and each time the app comes back to the front. Returns a stop function. */
export function startHealthAutoSync(): () => void {
  if (!source.HEALTH_PLATFORM) return () => {};
  void syncIfDue();
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncIfDue();
  });
  return () => sub.remove();
}
