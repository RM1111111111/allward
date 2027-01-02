/**
 * Keeps the phone lock in step with focus and study sessions.
 *
 * Runs for the whole time the app is open (started from the root layout), because a session's
 * timer keeps going when its screen is closed. It:
 * - blocks the chosen apps (Android: ALLWARD's own blocker; iPhone: Screen Time) when a session starts,
 *   and unlocks it when the session ends, pauses for a break, or is discarded;
 * - notices leaving ALLWARD during a session ("Stay in ALLWARD"), records it, and schedules a
 *   nudge to come back, cancelled as soon as the person returns.
 */
import { AppState, type AppStateStatus } from 'react-native';
import { useFocus, useFocusLock, useStudy } from '@/state';
import { effectiveLock, lockSupport, minutesAway, nudgeText, shouldLock, timesLeft, type LockSettings, type LockSupport, type SessionKind } from '@/features/focus/lock';
import { remainingMs } from '@/features/focus/logic';
import { elapsedMs } from '@/utilities/timer';
import { hasBlockModule, hasScreenTimeModule, isScreenOn, lockPhone, LOCK_PLATFORM, screenTimeBuild, unlockPhone } from './phoneLock';
import { cancelNudge, scheduleNudge } from './notifier';

/** Seconds after leaving before the "come back" nudge appears. */
export const NUDGE_DELAY_S = 20;

export interface CurrentSession {
  kind: SessionKind;
  phase: 'focus' | 'break' | 'study';
  /** Changes when a new session (or a new phase) starts. */
  key: string;
  paused: boolean;
  /** When the current phase ends, if it has an end. */
  endsAt: number | null;
  label: string | null;
  url: string;
}

export function phoneLockSupport(): LockSupport {
  return lockSupport(LOCK_PLATFORM, hasBlockModule(), screenTimeBuild(), hasScreenTimeModule());
}

export function activeLock(): LockSettings {
  return effectiveLock(useFocusLock.getState().settings, phoneLockSupport());
}

/** The focus or study session running now, if any (a focus session wins if both are running). */
export function currentSession(now: number): CurrentSession | null {
  const f = useFocus.getState().active;
  if (f) {
    const paused = f.timer.pausedAt !== null;
    return {
      kind: 'focus', phase: f.phase, key: `${f.phase}:${f.timer.sessionStart}`, paused,
      endsAt: paused ? null : now + remainingMs(f.plannedMin, elapsedMs(f.timer, now)),
      label: f.label ?? null, url: '/focus',
    };
  }
  const st = useStudy.getState();
  const s = st.active;
  if (s) {
    const subject = st.subjects.find((x) => x.id === s.subjectId);
    return { kind: 'study', phase: 'study', key: `study:${s.timer.sessionStart}`, paused: s.timer.pausedAt !== null, endsAt: null, label: subject?.name ?? null, url: '/study/timer' };
  }
  return null;
}

/** Time away in the session running now, for saving with it. Undefined if leaving isn't tracked. */
export function awayForSession(now: number): { leftCount: number; awayMin: number } | undefined {
  if (!activeLock().stayInApp) return undefined;
  const { absences } = useFocusLock.getState();
  return { leftCount: timesLeft(absences, now), awayMin: minutesAway(absences, now) };
}

let locked = false;
let lockedKey: string | null = null;

/** The apps to block on Android (iPhone keeps its own choice in Screen Time). */
function chosenApps(): string[] {
  return useFocusLock.getState().blockedPackages;
}

async function syncLock(now: number) {
  const s = currentSession(now);
  const settings = activeLock();
  const want = !!s && shouldLock(settings, s.phase);
  const store = useFocusLock.getState();

  // Time away is tracked per focus round or study session, never during a break.
  if (s && s.phase !== 'break') store.beginSession(s.key);
  else if (store.sessionKey) store.endSession();

  if (want && s && (!locked || lockedKey !== s.key)) {
    locked = true;
    lockedKey = s.key;
    const ok = await lockPhone(s.kind, s.endsAt, chosenApps());
    if (!ok) {
      // A permission is off or nothing is chosen: say so on the session screen, and try again
      // when the person comes back to ALLWARD (they may have just fixed it in Settings).
      locked = false;
      lockedKey = null;
      await unlockPhone(); // nothing left half-blocked from before (e.g. every app was unchosen)
      useFocusLock.getState().setBlockFailed(Date.now());
    } else if (useFocusLock.getState().blockFailedAt) {
      useFocusLock.getState().setBlockFailed(null);
    }
  } else if (!want && locked) {
    locked = false;
    lockedKey = null;
    await unlockPhone();
  }
}

/** Try blocking again now (after fixing a permission or choosing apps). */
export async function blockAgain(): Promise<void> {
  locked = false;
  lockedKey = null;
  await syncLock(Date.now());
}

function onAppState(next: AppStateStatus) {
  const now = Date.now();
  const s = currentSession(now);
  const tracking = !!s && s.phase !== 'break' && !s.paused && activeLock().stayInApp;
  if (next === 'background') {
    if (!tracking || !s) return;
    // Turning the screen off isn't leaving (Android can tell; iPhones can't, see "Don't count it").
    if (isScreenOn() === false) return;
    useFocusLock.getState().left(now);
    const { title, body } = nudgeText(s.kind, s.label);
    void scheduleNudge(title, body, s.url, NUDGE_DELAY_S);
  } else if (next === 'active') {
    void cancelNudge();
    useFocusLock.getState().back(now);
    // Back from Settings with a permission now on, or the block couldn't start before: try again.
    if (s && shouldLock(activeLock(), s.phase) && !locked) void syncLock(now);
  }
}

/** Starts the guard. Returns a function that stops it. */
export function startFocusGuard(): () => void {
  // A block left over from a session that ended while the app was closed is lifted now.
  if (!currentSession(Date.now())) void unlockPhone();
  void syncLock(Date.now());
  const unsubs = [
    useFocus.subscribe(() => void syncLock(Date.now())),
    useStudy.subscribe((st, prev) => { if (st.active !== prev.active) void syncLock(Date.now()); }),
    useFocusLock.subscribe((st, prev) => {
      if (st.settings !== prev.settings) void syncLock(Date.now());
      else if (st.blockedPackages !== prev.blockedPackages && currentSession(Date.now())) void blockAgain();
    }),
  ];
  const sub = AppState.addEventListener('change', onAppState);
  return () => {
    unsubs.forEach((u) => u());
    sub.remove();
  };
}

/** For tests: forget what the guard locked. */
export function resetGuardForTests() {
  locked = false;
  lockedKey = null;
}
