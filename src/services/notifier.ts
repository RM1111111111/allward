/**
 * Phone notifications — web version.
 *
 * Browsers (and the web preview) can't schedule notifications for later, so
 * every function here is a safe no-op. The phone app uses notifier.native.ts.
 */
import type { PlannedReminder } from '@/features/reminders/logic';

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export const NOTIFICATIONS_SUPPORTED = false;

export async function getPermission(): Promise<PermissionState> {
  return 'unsupported';
}

export async function requestPermission(): Promise<PermissionState> {
  return 'unsupported';
}

export async function replaceScheduled(_list: PlannedReminder[]): Promise<number> {
  return 0;
}

export async function cancelAll(): Promise<void> {}

export async function scheduleNudge(_title: string, _body: string, _url: string, _seconds: number): Promise<boolean> {
  return false;
}

export async function cancelNudge(): Promise<void> {}

export async function sendTestNotification(): Promise<boolean> {
  return false;
}

/** Opens `url` when a notification is tapped. Returns an unsubscribe function. */
export function onNotificationTap(_open: (url: string) => void): () => void {
  return () => {};
}

export function setupNotificationDisplay(_isTimerVisible: () => boolean): void {}
