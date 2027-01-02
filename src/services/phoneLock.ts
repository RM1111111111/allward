/**
 * Phone lock — web version. Browsers can't block apps, and can't tell when someone leaves the
 * page for another app, so nothing here does anything. The phone apps use phoneLock.android.ts
 * and phoneLock.ios.ts, which have the same functions.
 */
import type { LockPlatform, SessionKind } from '@/features/focus/lock';
import type { PickableApp } from '@/features/focus/appBlock';

export const LOCK_PLATFORM: LockPlatform = 'web';
export const BLOCK_SELECTION_ID = 'allward-focus';

export function hasBlockModule(): boolean {
  return false;
}
export function screenTimeBuild(): boolean {
  return false;
}
export function hasScreenTimeModule(): boolean {
  return false;
}
/** Null when the phone can't tell. */
export function isScreenOn(): boolean | null {
  return null;
}
export async function lockPhone(_kind: SessionKind, _endsAt: number | null, _apps: string[]): Promise<boolean> {
  return false;
}
export async function unlockPhone(): Promise<void> {}
export async function requestBlockPermission(): Promise<'approved' | 'denied' | 'unavailable'> {
  return 'unavailable';
}
export function blockPermission(): 'approved' | 'denied' | 'notDetermined' | 'unavailable' {
  return 'unavailable';
}
export function blockAccess(): { usage: boolean; overlay: boolean } {
  return { usage: false, overlay: false };
}
export function openUsageAccess(): boolean {
  return false;
}
export function openOverlaySettings(): boolean {
  return false;
}
export async function listBlockableApps(): Promise<PickableApp[]> {
  return [];
}
