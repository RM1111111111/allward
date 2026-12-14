/**
 * Pausable stopwatch state stored as timestamps (not ticking counters), so a
 * timer keeps correct time when the app is closed, backgrounded or reloaded.
 */
export interface TimerState {
  /** ms timestamp when the current running stretch began. */
  startedAt: number;
  /** ms already accumulated before the current stretch. */
  accumulatedMs: number;
  /** ms timestamp when paused, or null while running. */
  pausedAt: number | null;
  /** Wall-clock start of the whole session (ISO), for history. */
  sessionStart: string;
}

export function startTimer(now: number): TimerState {
  return { startedAt: now, accumulatedMs: 0, pausedAt: null, sessionStart: new Date(now).toISOString() };
}

export function pauseTimer(t: TimerState, now: number): TimerState {
  if (t.pausedAt !== null) return t;
  return { ...t, accumulatedMs: t.accumulatedMs + Math.max(0, now - t.startedAt), pausedAt: now };
}

export function resumeTimer(t: TimerState, now: number): TimerState {
  if (t.pausedAt === null) return t;
  return { ...t, startedAt: now, pausedAt: null };
}

export function elapsedMs(t: TimerState, now: number): number {
  return t.pausedAt !== null ? t.accumulatedMs : t.accumulatedMs + Math.max(0, now - t.startedAt);
}

/** 3725000 → "1:02:05"; 65000 → "01:05" */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
