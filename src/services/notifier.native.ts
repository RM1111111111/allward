/**
 * Phone notifications (iOS and Android) using expo-notifications.
 *
 * ALLWARD only schedules *local* notifications: they are created on the phone
 * and never pass through a server, so no reminder content leaves the device.
 */
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { PlannedReminder } from '@/features/reminders/logic';

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export const NOTIFICATIONS_SUPPORTED = true;

const CHANNELS = {
  reminders: { id: 'reminders', name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT },
  timers: { id: 'timers', name: 'Timers', importance: Notifications.AndroidImportance.HIGH },
} as const;

let channelsReady: Promise<void> | null = null;

/** Android needs channels before it will show the permission prompt or deliver anything. */
function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelsReady) {
    channelsReady = Promise.all(
      Object.values(CHANNELS).map((c) => Notifications.setNotificationChannelAsync(c.id, { name: c.name, importance: c.importance })),
    ).then(() => undefined);
  }
  return channelsReady;
}

function toState(p: Notifications.NotificationPermissionsStatus): PermissionState {
  if (Platform.OS === 'ios' && p.ios) {
    const s = p.ios.status;
    const ok = s === Notifications.IosAuthorizationStatus.AUTHORIZED || s === Notifications.IosAuthorizationStatus.PROVISIONAL || s === Notifications.IosAuthorizationStatus.EPHEMERAL;
    if (ok) return 'granted';
    return s === Notifications.IosAuthorizationStatus.NOT_DETERMINED ? 'undetermined' : 'denied';
  }
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

export async function getPermission(): Promise<PermissionState> {
  try {
    return toState(await Notifications.getPermissionsAsync());
  } catch {
    return 'unsupported';
  }
}

export async function requestPermission(): Promise<PermissionState> {
  try {
    await ensureChannels();
    const current = await Notifications.getPermissionsAsync();
    if (toState(current) === 'granted') return 'granted';
    return toState(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
  } catch {
    return 'unsupported';
  }
}

/** Cancels everything ALLWARD scheduled and schedules `list` instead. Returns how many were scheduled. */
export async function replaceScheduled(list: PlannedReminder[]): Promise<number> {
  await ensureChannels();
  await cancelReminders();
  if (!list.length || (await getPermission()) !== 'granted') return 0;
  let n = 0;
  for (const r of list) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { url: r.url, category: r.category }, sound: 'default' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: r.category === 'timers' ? CHANNELS.timers.id : CHANNELS.reminders.id },
      });
      n++;
    } catch {
      // One bad reminder (e.g. a time that just passed) must not stop the rest.
    }
  }
  return n;
}

/** The "come back to your session" nudge has its own id, so refreshing reminders never cancels it. */
const NUDGE_ID = 'allward-focus-nudge';

/** Cancels scheduled reminders, leaving a pending focus nudge alone. */
async function cancelReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((n) => n.identifier !== NUDGE_ID).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Schedules the focus nudge `seconds` from now (replacing any earlier one). */
export async function scheduleNudge(title: string, body: string, url: string, seconds: number): Promise<boolean> {
  try {
    if ((await getPermission()) !== 'granted') return false;
    await ensureChannels();
    await Notifications.scheduleNotificationAsync({
      identifier: NUDGE_ID,
      content: { title, body, data: { url, category: 'timers' }, sound: 'default' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(seconds)), channelId: CHANNELS.timers.id },
    });
    return true;
  } catch {
    return false;
  }
}

export async function cancelNudge(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(NUDGE_ID);
    await Notifications.dismissNotificationAsync(NUDGE_ID);
  } catch {
    // Not scheduled or already gone.
  }
}

export async function cancelAll(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing scheduled, or notifications unavailable.
  }
}

export async function sendTestNotification(): Promise<boolean> {
  if ((await getPermission()) !== 'granted') return false;
  await ensureChannels();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'ALLWARD reminders are working', body: 'This is how your reminders will look.', data: { url: '/settings/notifications' }, sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNELS.reminders.id },
  });
  return true;
}

export function onNotificationTap(open: (url: string) => void): () => void {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      open(url);
      Notifications.clearLastNotificationResponse();
    }
  };
  handle(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

/**
 * How notifications look while the app is open: shown as a banner, except a
 * timer ending while its own screen is on show (the screen already says so).
 */
export function setupNotificationDisplay(isTimerVisible: () => boolean): void {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const hide = n.request.content.data?.category === 'timers' && isTimerVisible();
      return { shouldShowBanner: !hide, shouldShowList: !hide, shouldPlaySound: !hide, shouldSetBadge: false };
    },
  });
}
