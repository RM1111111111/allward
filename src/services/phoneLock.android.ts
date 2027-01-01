/**
 * Phone lock on Android: screen pinning, through ALLWARD's own module
 * (modules/focus-lock). Android shows its own "pin this app?" prompt, and the
 * person can always unpin. Expo Go doesn't include the module, so there the
 * option is shown as unavailable.
 */
import { FocusLock } from '../../modules/focus-lock';
import type { LockPlatform, SessionKind } from '@/features/focus/lock';

export const LOCK_PLATFORM: LockPlatform = 'android';
export const BLOCK_SELECTION_ID = 'allward-focus';

export function hasPinModule(): boolean {
  return !!FocusLock;
}
export function screenTimeBuild(): boolean {
  return false;
}
export function hasScreenTimeModule(): boolean {
  return false;
}
export function isScreenOn(): boolean | null {
  try {
    return FocusLock ? FocusLock.isScreenOn() : null;
  } catch {
    return null;
  }
}
export function isPinned(): boolean {
  try {
    return !!FocusLock && FocusLock.state() !== 0;
  } catch {
    return false;
  }
}
export async function lockPhone(_kind: SessionKind, _endsAt: number | null, mode: { pin: boolean; block: boolean }): Promise<boolean> {
  if (!mode.pin || !FocusLock) return false;
  try {
    return await FocusLock.start();
  } catch {
    return false;
  }
}
export async function unlockPhone(): Promise<void> {
  if (!FocusLock) return;
  try {
    await FocusLock.stop();
  } catch {
    // Already unpinned.
  }
}
export async function requestBlockPermission(): Promise<'approved' | 'denied' | 'unavailable'> {
  return 'unavailable';
}
export function blockPermission(): 'approved' | 'denied' | 'notDetermined' | 'unavailable' {
  return 'unavailable';
}
