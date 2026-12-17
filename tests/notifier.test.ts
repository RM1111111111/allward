jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const mockState = { status: 'granted' as 'granted' | 'denied' | 'undetermined', scheduled: [] as { identifier?: string; content: { title: string; data: { url: string } }; trigger: { type: string; date: number; channelId: string } }[] };

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({
    granted: mockState.status === 'granted', canAskAgain: mockState.status !== 'denied',
    ios: { status: mockState.status === 'granted' ? 2 : mockState.status === 'denied' ? 1 : 0 },
  })),
  requestPermissionsAsync: jest.fn(async () => { mockState.status = 'granted'; return { granted: true, canAskAgain: true, ios: { status: 2 } }; }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => { mockState.scheduled = []; }),
  scheduleNotificationAsync: jest.fn(async (req) => { mockState.scheduled.push(req); return req.identifier ?? 'x'; }),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  setNotificationHandler: jest.fn(),
}));

import * as Notifications from 'expo-notifications';
import { NOTIFICATIONS_SUPPORTED, replaceScheduled, requestPermission } from '@/services/notifier';
import { ensureNotificationPermission, syncReminders } from '@/services/reminders';
import { useHabits, usePreferences } from '@/state';

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(() => {
  mockState.status = 'granted';
  mockState.scheduled = [];
  schedule.mockClear();
  usePreferences.getState().resetAll();
  useHabits.getState().resetAll();
  usePreferences.setState({ onboardingComplete: true });
  // Quiet hours off so the test doesn't depend on the clock.
  usePreferences.getState().setNotifications({ quietStart: 0, quietEnd: 0 });
});

it('uses the native implementation in the phone app', () => {
  expect(NOTIFICATIONS_SUPPORTED).toBe(true);
});

it('replaces everything scheduled with the new plan, as one-off date notifications', async () => {
  const at = Date.now() + 3_600_000;
  const n = await replaceScheduled([
    { id: 'habit:h1:2026-12-14', at, title: 'Read', body: 'b', category: 'habits', url: '/habits/h1' },
    { id: 'timer:rest', at: at + 1, title: 'Rest over', body: 'b', category: 'timers', url: '/gym' },
  ]);
  expect(n).toBe(2);
  expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  expect(mockState.scheduled[0]).toMatchObject({ identifier: 'habit:h1:2026-12-14', content: { title: 'Read', data: { url: '/habits/h1' } }, trigger: { type: 'date', date: at } });
});

it('schedules nothing (and clears old reminders) when the phone blocks notifications', async () => {
  mockState.scheduled = [{} as never];
  mockState.status = 'denied';
  expect(await replaceScheduled([{ id: 'x', at: Date.now() + 60_000, title: 't', body: 'b', category: 'habits', url: '/' }])).toBe(0);
  expect(mockState.scheduled).toHaveLength(0);
});

it('asks for permission only when needed', async () => {
  mockState.status = 'undetermined';
  expect(await requestPermission()).toBe('granted');
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(await requestPermission()).toBe('granted');
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

it('syncs reminders from app data, and only re-schedules when something changed', async () => {
  const h = useHabits.getState().addHabit({ name: 'Stretch', color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime', reminderMin: 12 * 60, startDate: '2026-01-01' });
  const first = await syncReminders(true);
  expect(first).toBeGreaterThanOrEqual(13);
  expect(mockState.scheduled.every((r) => r.content.title === 'Stretch')).toBe(true);
  schedule.mockClear();
  await syncReminders();
  expect(schedule).not.toHaveBeenCalled();
  useHabits.getState().updateHabit(h.id, { name: 'Stretch 10 min' });
  await syncReminders();
  expect(schedule).toHaveBeenCalled();
  expect(mockState.scheduled.every((r) => r.content.title === 'Stretch 10 min')).toBe(true);
});

it('clears all reminders when notifications are switched off in ALLWARD', async () => {
  useHabits.getState().addHabit({ name: 'Stretch', color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime', reminderMin: 12 * 60, startDate: '2026-01-01' });
  await syncReminders(true);
  expect(mockState.scheduled.length).toBeGreaterThan(0);
  usePreferences.getState().setNotifications({ enabled: false });
  await syncReminders();
  expect(mockState.scheduled).toHaveLength(0);
});

it('asks for permission the first time a reminder is set up, then schedules it', async () => {
  mockState.status = 'undetermined';
  (Notifications.requestPermissionsAsync as jest.Mock).mockClear();
  useHabits.getState().addHabit({ name: 'Meds', color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime', reminderMin: 12 * 60, startDate: '2026-01-01' });
  await ensureNotificationPermission();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(mockState.scheduled.some((r) => r.content.title === 'Meds')).toBe(true);
  await ensureNotificationPermission();
  expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
});

it('never asks again once the person has said no', async () => {
  mockState.status = 'denied';
  (Notifications.requestPermissionsAsync as jest.Mock).mockClear();
  await ensureNotificationPermission();
  expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
});
