jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// A fake Android phone with ALLWARD's app blocker; nothing real is blocked in tests.
jest.mock('@/services/phoneLock', () => ({
  LOCK_PLATFORM: 'android',
  BLOCK_SELECTION_ID: 'allward-focus',
  hasBlockModule: jest.fn(() => true),
  screenTimeBuild: jest.fn(() => false),
  hasScreenTimeModule: jest.fn(() => false),
  isScreenOn: jest.fn(() => true),
  lockPhone: jest.fn(async () => true),
  unlockPhone: jest.fn(async () => undefined),
  requestBlockPermission: jest.fn(async () => 'unavailable'),
  blockPermission: jest.fn(() => 'unavailable'),
}));
jest.mock('@/services/notifier', () => ({
  scheduleNudge: jest.fn(async () => true),
  cancelNudge: jest.fn(async () => undefined),
}));

import { AppState } from 'react-native';
import {
  absenceSummary, DEFAULT_LOCK, effectiveLock, GRACE_MS, lockSupport, MIN_SCREEN_TIME_MS, minutesAway, nudgeText, recordLeave,
  recordReturn, safetyUnblockAt, shouldLock, STUDY_SAFETY_MS, stayedRate, timesLeft,
} from '@/features/focus/lock';
import { awayForSession, resetGuardForTests, startFocusGuard } from '@/services/focusGuard';
import { eraseAllData, exportAllData, useFocus, useFocusLock, useStudy } from '@/state';
import { BACKUP_STORES } from '@/features/backup/logic';

const lock = jest.requireMock('@/services/phoneLock') as Record<string, jest.Mock>;
const notifier = jest.requireMock('@/services/notifier') as Record<string, jest.Mock>;

describe('phone lock: what each phone can do', () => {
  it('every phone can notice leaving; Android blocks apps with ALLWARD’s module; iPhone only in a Screen Time build', () => {
    expect(lockSupport('android', true, false, false)).toMatchObject({ stayInApp: true, blockApps: true, blockAppsNote: null });
    expect(lockSupport('ios', false, true, true)).toMatchObject({ stayInApp: true, blockApps: true, blockAppsNote: null });
    expect(lockSupport('ios', false, false, true).blockApps).toBe(false);
    expect(lockSupport('ios', false, false, true).blockAppsNote).toMatch(/Apple must approve/);
    expect(lockSupport('web', false, false, false)).toMatchObject({ stayInApp: false, blockApps: false, blockAppsNote: null });
  });

  it('says honestly why blocking is missing in Expo Go on Android', () => {
    expect(lockSupport('android', false, false, false)).toMatchObject({ blockApps: false, blockAppsNote: expect.stringMatching(/Expo Go/) });
  });

  it('ignores a choice the phone can’t do, without forgetting it', () => {
    const settings = { ...DEFAULT_LOCK, blockApps: true };
    expect(effectiveLock(settings, lockSupport('ios', false, false, false))).toEqual({ stayInApp: true, blockApps: false, lockBreaks: false });
    expect(settings.blockApps).toBe(true);
  });

  it('locks during focus and study, and during breaks only if asked', () => {
    const pin = { ...DEFAULT_LOCK, blockApps: true };
    expect(shouldLock(pin, 'focus')).toBe(true);
    expect(shouldLock(pin, 'study')).toBe(true);
    expect(shouldLock(pin, 'break')).toBe(false);
    expect(shouldLock({ ...pin, lockBreaks: true }, 'break')).toBe(true);
    expect(shouldLock(DEFAULT_LOCK, 'focus')).toBe(false); // "Stay in ALLWARD" alone doesn't lock
    expect(shouldLock(pin, null)).toBe(false);
  });
});

describe('phone lock: time away', () => {
  it('a glance shorter than the grace period is forgotten', () => {
    const a = recordReturn(recordLeave([], 1000), 1000 + GRACE_MS - 1);
    expect(a).toEqual([]);
  });

  it('counts each time away and the minutes, including one still going', () => {
    let a = recordReturn(recordLeave([], 0), 90_000);
    a = recordLeave(a, 200_000);
    expect(timesLeft(a, 200_000 + 5_000)).toBe(1); // the second one is still under the grace period
    expect(timesLeft(a, 200_000 + 60_000)).toBe(2);
    expect(minutesAway(a, 200_000 + 60_000)).toBe(2); // 1.5 + 1 min, rounded down
  });

  it('leaving twice without coming back is one time away', () => {
    expect(recordLeave(recordLeave([], 0), 5_000)).toEqual([{ leftAt: 0, backAt: null }]);
  });

  it('summaries and the stayed-in rate', () => {
    expect(absenceSummary(undefined, undefined)).toBeNull();
    expect(absenceSummary(0, 0)).toBe('Stayed in ALLWARD');
    expect(absenceSummary(2, 3)).toBe('Left 2× · 3 min away');
    expect(absenceSummary(1, 0)).toBe('Left 1×');
    expect(stayedRate([{}, { leftCount: 0 }, { leftCount: 2 }])).toBe(0.5);
    expect(stayedRate([{}])).toBeNull();
  });

  it('the nudge names the session', () => {
    expect(nudgeText('study', 'Maths')).toEqual({ title: 'Your study session is still running', body: 'Come back to ALLWARD to keep going on Maths.' });
    expect(nudgeText('focus').title).toBe('Your focus session is still running');
  });
});

describe('phone lock: iPhone safety unblock', () => {
  it('is never sooner than Screen Time allows, and always after the session ends', () => {
    const now = 1_000_000;
    expect(safetyUnblockAt(now, now + 5 * 60_000)).toBe(now + MIN_SCREEN_TIME_MS);
    expect(safetyUnblockAt(now, now + 50 * 60_000)).toBe(now + 51 * 60_000);
    expect(safetyUnblockAt(now, null)).toBe(now + STUDY_SAFETY_MS + 60_000);
  });
});

describe('phone lock: during sessions', () => {
  let appState: (s: string) => void = () => {};
  let stop: () => void = () => {};

  beforeEach(async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 25, 10, 0) });
    await eraseAllData();
    resetGuardForTests();
    Object.values(lock).forEach((f) => typeof f === 'function' && 'mockClear' in f && f.mockClear());
    Object.values(notifier).forEach((f) => f.mockClear());
    lock.isScreenOn.mockReturnValue(true);
    lock.lockPhone.mockResolvedValue(true);
    useFocusLock.getState().setBlockedPackages(['com.instagram.android', 'com.zhiliaoapp.musically']);
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => { appState = h; return { remove: () => {} }; }) as never);
    stop = startFocusGuard();
  });
  afterEach(() => {
    stop();
    jest.useRealTimers();
  });

  const advance = async (ms: number) => {
    jest.advanceTimersByTime(ms);
    await Promise.resolve();
  };

  it('lifts any block left over from before when the app opens with no session', () => {
    expect(lock.unlockPhone).toHaveBeenCalled();
  });

  it('blocks the chosen apps for a focus round, unblocks for the break, and again at the end', async () => {
    useFocusLock.getState().setSettings({ blockApps: true });
    useFocus.getState().setDurations(25, 5);
    useFocus.getState().start('Essay');
    await Promise.resolve();
    expect(lock.lockPhone).toHaveBeenCalledWith('focus', expect.any(Number), ['com.instagram.android', 'com.zhiliaoapp.musically']);
    lock.unlockPhone.mockClear();
    useFocus.getState().finishFocus(true, true);
    await Promise.resolve();
    expect(useFocus.getState().active?.phase).toBe('break');
    expect(lock.unlockPhone).toHaveBeenCalledTimes(1);
    useFocus.getState().endBreak();
    await Promise.resolve();
    expect(lock.lockPhone).toHaveBeenCalledTimes(1);
  });

  it('stays locked through the break when asked', async () => {
    useFocusLock.getState().setSettings({ blockApps: true, lockBreaks: true });
    useFocus.getState().start();
    await Promise.resolve();
    lock.unlockPhone.mockClear();
    useFocus.getState().finishFocus(true, true);
    await Promise.resolve();
    expect(lock.unlockPhone).not.toHaveBeenCalled();
    useFocus.getState().endBreak();
    await Promise.resolve();
    expect(lock.unlockPhone).toHaveBeenCalledTimes(1);
  });

  it('says so when blocking couldn’t start, and tries again on coming back to ALLWARD', async () => {
    lock.lockPhone.mockResolvedValue(false); // e.g. Usage access is off
    useFocusLock.getState().setSettings({ blockApps: true });
    useFocus.getState().start();
    await Promise.resolve();
    await Promise.resolve();
    expect(useFocusLock.getState().blockFailedAt).not.toBeNull();
    expect(lock.unlockPhone).toHaveBeenCalled(); // nothing left half-blocked
    lock.lockPhone.mockResolvedValue(true); // turned on in Settings
    appState('active');
    await Promise.resolve();
    await Promise.resolve();
    expect(lock.lockPhone).toHaveBeenCalledTimes(2);
    expect(useFocusLock.getState().blockFailedAt).toBeNull();
  });

  it('changing the chosen apps during a session updates the block', async () => {
    useFocusLock.getState().setSettings({ blockApps: true });
    useFocus.getState().start();
    await Promise.resolve();
    useFocusLock.getState().setBlockedPackages(['com.snapchat.android']);
    await Promise.resolve();
    expect(lock.lockPhone).toHaveBeenLastCalledWith('focus', expect.any(Number), ['com.snapchat.android']);
  });

  it('notices leaving, nudges, cancels the nudge on return, and saves the time away with the session', async () => {
    useFocus.getState().start('Maths');
    appState('background');
    expect(notifier.scheduleNudge).toHaveBeenCalledWith('Your focus session is still running', 'Come back to ALLWARD to keep going on Maths.', '/focus', 20);
    await advance(3 * 60_000);
    appState('active');
    expect(notifier.cancelNudge).toHaveBeenCalled();
    expect(awayForSession(Date.now())).toEqual({ leftCount: 1, awayMin: 3 });
    useFocus.getState().finishFocus(false, false, awayForSession(Date.now()));
    expect(useFocus.getState().sessions[0]).toMatchObject({ label: 'Maths', leftCount: 1, awayMin: 3 });
    // The next session starts with a clean slate.
    useFocus.getState().start();
    expect(useFocusLock.getState().absences).toEqual([]);
  });

  it('turning the screen off (Android) isn’t leaving', async () => {
    useFocus.getState().start();
    lock.isScreenOn.mockReturnValue(false);
    appState('background');
    await advance(60_000);
    appState('active');
    expect(notifier.scheduleNudge).not.toHaveBeenCalled();
    expect(awayForSession(Date.now())).toEqual({ leftCount: 0, awayMin: 0 });
  });

  it('“don’t count it” removes the last time away', async () => {
    useFocus.getState().start();
    appState('background');
    await advance(120_000);
    appState('active');
    useFocusLock.getState().forgiveLast();
    expect(awayForSession(Date.now())).toEqual({ leftCount: 0, awayMin: 0 });
  });

  it('leaving while paused, during a break, or with “Stay in ALLWARD” off isn’t tracked', async () => {
    useFocus.getState().start();
    useFocus.getState().pause();
    appState('background');
    expect(notifier.scheduleNudge).not.toHaveBeenCalled();
    appState('active');
    useFocus.getState().resume();
    useFocus.getState().finishFocus(true, true);
    appState('background');
    expect(notifier.scheduleNudge).not.toHaveBeenCalled();
    appState('active');
    useFocus.getState().endBreak();
    useFocusLock.getState().setSettings({ stayInApp: false });
    useFocus.getState().start();
    appState('background');
    expect(notifier.scheduleNudge).not.toHaveBeenCalled();
    expect(awayForSession(Date.now())).toBeUndefined();
  });

  it('works for the study timer too', async () => {
    useFocusLock.getState().setSettings({ blockApps: true });
    useStudy.getState().startTimer(null);
    await Promise.resolve();
    expect(lock.lockPhone).toHaveBeenCalledWith('study', null, ['com.instagram.android', 'com.zhiliaoapp.musically']);
    appState('background');
    expect(notifier.scheduleNudge).toHaveBeenCalledWith('Your study session is still running', expect.any(String), '/study/timer', 20);
    await advance(90_000);
    appState('active');
    useStudy.getState().addSession({ subjectId: null, date: '2026-12-25', minutes: 30, source: 'timer', ...awayForSession(Date.now()) });
    expect(useStudy.getState().sessions[0]).toMatchObject({ leftCount: 1, awayMin: 1 });
    useStudy.getState().clearTimer();
    await Promise.resolve();
    expect(lock.unlockPhone).toHaveBeenCalled();
  });
});

describe('phone lock: privacy', () => {
  it('settings stay on this phone: not backed up, in the export, removed by erase', async () => {
    expect(BACKUP_STORES).not.toContain('allward.focusLock');
    useFocusLock.getState().setSettings({ blockApps: true });
    useFocusLock.getState().setBlockedPackages(['com.instagram.android']);
    expect(exportAllData().phoneLock).toMatchObject({ blockApps: true });
    await eraseAllData();
    expect(useFocusLock.getState().settings).toEqual(DEFAULT_LOCK);
    expect(useFocusLock.getState().blockedPackages).toEqual([]);
  });
});
