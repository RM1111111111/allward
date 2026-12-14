import { weekDays, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import { dayStreak } from '@/features/study/logic';
import type { FocusSession } from './types';

export function focusMinutesOn(sessions: FocusSession[], date: DateKey): number {
  return sum(sessions.filter((s) => s.date === date).map((s) => s.actualMin));
}

export function focusMinutesBetween(sessions: FocusSession[], from: DateKey, to: DateKey): number {
  return sum(sessions.filter((s) => s.date >= from && s.date <= to).map((s) => s.actualMin));
}

export function focusWeek(sessions: FocusSession[], date: DateKey) {
  return weekDays(date).map((d) => ({ date: d, minutes: focusMinutesOn(sessions, d) }));
}

export function focusStreak(sessions: FocusSession[], today: DateKey): number {
  return dayStreak(new Set(sessions.filter((s) => s.actualMin > 0).map((s) => s.date)), today);
}

export function completionRate(sessions: FocusSession[]): number | null {
  if (!sessions.length) return null;
  return sessions.filter((s) => s.completed).length / sessions.length;
}

/** Hour of day (0–23) with the most focused minutes, or null with too little data. */
export function bestHour(sessions: FocusSession[]): number | null {
  if (sessions.length < 3) return null;
  const byHour = new Array(24).fill(0) as number[];
  for (const s of sessions) byHour[new Date(s.startedAt).getHours()] += s.actualMin;
  const max = Math.max(...byHour);
  return max > 0 ? byHour.indexOf(max) : null;
}

/** Remaining ms of a countdown phase. */
export function remainingMs(plannedMin: number, elapsed: number): number {
  return Math.max(0, plannedMin * 60_000 - elapsed);
}
