/**
 * Phone lock for focus and study sessions — the rules, with no phone APIs in them.
 *
 * Two choices, each made by the person:
 * - **Block distracting apps** (iPhone and Android): the apps they pick stay closed until the
 *   session ends; every other app keeps working. iPhone uses Screen Time (needs Apple's Family
 *   Controls approval, so it is switched on per build). Android uses ALLWARD's own module
 *   (modules/focus-lock), which covers a blocked app with an ALLWARD screen.
 * - **Stay in ALLWARD** (every phone): leaving the app during a session is noticed. A nudge asks
 *   them to come back, and the session records how often they left and for how long.
 *
 * (Android screen pinning, "Lock phone to ALLWARD", was replaced by app blocking in Jan 2027 at
 * the founder's request: people choose what to block rather than losing the whole phone.)
 */

export type LockPlatform = 'ios' | 'android' | 'web';
export type SessionKind = 'focus' | 'study';

export interface LockSettings {
  /** Notice leaving the app and nudge the person back. */
  stayInApp: boolean;
  /** Block the chosen apps during sessions. */
  blockApps: boolean;
  /** Lock during breaks between focus rounds too. Off by default: a break is a break. */
  lockBreaks: boolean;
}

export const DEFAULT_LOCK: LockSettings = { stayInApp: true, blockApps: false, lockBreaks: false };

/** Leaving for less than this (a glance at a notification, the app switcher) isn't counted. */
export const GRACE_MS = 10_000;

/** One time the person left ALLWARD during a session. `backAt` is null while they're still away. */
export interface Absence {
  leftAt: number;
  backAt: number | null;
}

export interface LockSupport {
  stayInApp: boolean;
  blockApps: boolean;
  /** Why "block apps" isn't offered on this phone, if it isn't. */
  blockAppsNote: string | null;
}

/**
 * What this phone can do. `blockModule`: ALLWARD's own Android blocking code is in this build
 * (not in Expo Go). `screenTimeBuild`: this iPhone build was made with Screen Time switched on.
 */
export function lockSupport(platform: LockPlatform, blockModule: boolean, screenTimeBuild: boolean, screenTimeModule: boolean): LockSupport {
  const ios = platform === 'ios' && screenTimeBuild && screenTimeModule;
  const android = platform === 'android' && blockModule;
  return {
    stayInApp: platform !== 'web',
    blockApps: ios || android,
    blockAppsNote: platform === 'ios' && !ios ? 'Blocking apps uses Apple’s Screen Time, which Apple must approve for ALLWARD first. It arrives in an update after that.'
      : platform === 'android' && !android ? 'Blocking apps needs the ALLWARD app from the Play Store (or a test build), not Expo Go.'
      : null,
  };
}

/** The settings that actually apply on this phone (an unsupported choice is ignored, not lost). */
export function effectiveLock(settings: LockSettings, support: LockSupport): LockSettings {
  return {
    stayInApp: settings.stayInApp && support.stayInApp,
    blockApps: settings.blockApps && support.blockApps,
    lockBreaks: settings.lockBreaks,
  };
}

/** Should the phone be locked right now, for this phase of the session? */
export function shouldLock(settings: LockSettings, phase: 'focus' | 'break' | 'study' | null): boolean {
  if (!phase) return false;
  if (phase === 'break' && !settings.lockBreaks) return false;
  return settings.blockApps;
}

export function recordLeave(absences: Absence[], now: number): Absence[] {
  const last = absences[absences.length - 1];
  if (last && last.backAt === null) return absences; // already away
  return [...absences, { leftAt: now, backAt: null }];
}

export function recordReturn(absences: Absence[], now: number): Absence[] {
  const last = absences[absences.length - 1];
  if (!last || last.backAt !== null) return absences;
  const back = Math.max(last.leftAt, now);
  // A glance shorter than the grace period is forgotten.
  if (back - last.leftAt < GRACE_MS) return absences.slice(0, -1);
  return [...absences.slice(0, -1), { leftAt: last.leftAt, backAt: back }];
}

/** Times the person left (each away at least the grace period), counting one still going. */
export function timesLeft(absences: Absence[], now: number): number {
  return absences.filter((a) => (a.backAt ?? now) - a.leftAt >= GRACE_MS).length;
}

/** Total time away, in whole minutes, rounding down. */
export function minutesAway(absences: Absence[], now: number): number {
  const ms = absences.reduce((t, a) => {
    const d = (a.backAt ?? now) - a.leftAt;
    return d >= GRACE_MS ? t + d : t;
  }, 0);
  return Math.floor(ms / 60_000);
}

/** Short summary for a finished session, e.g. "Stayed in ALLWARD" or "Left 2× · 3 min away". */
export function absenceSummary(left: number | undefined, awayMin: number | undefined): string | null {
  if (left === undefined) return null;
  if (left === 0) return 'Stayed in ALLWARD';
  return `Left ${left}×${awayMin ? ` · ${awayMin} min away` : ''}`;
}

/** Share of sessions (that tracked leaving) with no time away. Null without any. */
export function stayedRate(sessions: { leftCount?: number }[]): number | null {
  const tracked = sessions.filter((s) => s.leftCount !== undefined);
  if (!tracked.length) return null;
  return tracked.filter((s) => s.leftCount === 0).length / tracked.length;
}

/** Apple's Screen Time schedules must be at least 15 minutes long. */
export const MIN_SCREEN_TIME_MS = 15 * 60_000;
/** A study timer has no end time, so the safety unblock is set this far ahead and renewed while studying. */
export const STUDY_SAFETY_MS = 3 * 60 * 60_000;

/**
 * When the iPhone's own safety net should lift the block, if ALLWARD is closed before the session
 * ends. ALLWARD lifts it itself at the end; this only matters if the app was killed.
 */
export function safetyUnblockAt(now: number, endsAt: number | null): number {
  const end = endsAt ?? now + STUDY_SAFETY_MS;
  return Math.max(end + 60_000, now + MIN_SCREEN_TIME_MS);
}

export interface ClockParts {
  hour: number;
  minute: number;
  second: number;
}

export function clockParts(ms: number): ClockParts {
  const d = new Date(ms);
  return { hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() };
}

/** Wording of the "come back" nudge. */
export function nudgeText(kind: SessionKind, label?: string | null): { title: string; body: string } {
  const what = kind === 'study' ? 'Your study session' : 'Your focus session';
  return {
    title: `${what} is still running`,
    body: label ? `Come back to ALLWARD to keep going on ${label}.` : 'Come back to ALLWARD to keep going.',
  };
}
