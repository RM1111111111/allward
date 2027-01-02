/**
 * Phone lock on Android: blocks the apps the person chose, through ALLWARD's own module
 * (modules/focus-lock). It needs "Usage access" (which app is on screen) and "Display over other
 * apps" (the ALLWARD screen that covers a blocked app), both turned on by the person in Settings.
 * Expo Go doesn't include the module, so there the option is shown as unavailable.
 */
import { FocusLock } from '../../modules/focus-lock';
import { STUDY_SAFETY_MS, type LockPlatform, type SessionKind } from '@/features/focus/lock';
import { blockUntil, type PickableApp } from '@/features/focus/appBlock';

export const LOCK_PLATFORM: LockPlatform = 'android';
export const BLOCK_SELECTION_ID = 'allward-focus';

const safe = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export function hasBlockModule(): boolean {
  return !!FocusLock;
}
export function screenTimeBuild(): boolean {
  return false;
}
export function hasScreenTimeModule(): boolean {
  return false;
}
export function isScreenOn(): boolean | null {
  return FocusLock ? safe(() => FocusLock!.isScreenOn(), null) : null;
}

/** The two Android permissions blocking needs. */
export function blockAccess(): { usage: boolean; overlay: boolean } {
  if (!FocusLock) return { usage: false, overlay: false };
  return { usage: safe(() => FocusLock!.hasUsageAccess(), false), overlay: safe(() => FocusLock!.canDrawOverlays(), false) };
}
export function openUsageAccess(): boolean {
  return FocusLock ? safe(() => FocusLock!.openUsageAccess(), false) : false;
}
export function openOverlaySettings(): boolean {
  return FocusLock ? safe(() => FocusLock!.openOverlaySettings(), false) : false;
}
export async function listBlockableApps(): Promise<PickableApp[]> {
  if (!FocusLock) return [];
  try {
    return await FocusLock.listApps();
  } catch {
    return [];
  }
}

export function blockPermission(): 'approved' | 'denied' | 'notDetermined' | 'unavailable' {
  if (!FocusLock) return 'unavailable';
  const a = blockAccess();
  return a.usage && a.overlay ? 'approved' : 'notDetermined';
}
/** Android's permissions are switched on in Settings, so this only reports where things stand. */
export async function requestBlockPermission(): Promise<'approved' | 'denied' | 'unavailable'> {
  const p = blockPermission();
  return p === 'approved' ? 'approved' : p === 'unavailable' ? 'unavailable' : 'denied';
}

export async function lockPhone(kind: SessionKind, endsAt: number | null, apps: string[]): Promise<boolean> {
  if (!FocusLock || !apps.length || blockPermission() !== 'approved') return false;
  return safe(() => FocusLock!.startBlocking(apps, blockUntil(Date.now(), endsAt, STUDY_SAFETY_MS), kind), false);
}
export async function unlockPhone(): Promise<void> {
  if (FocusLock) safe(() => FocusLock!.stopBlocking(), false);
}
