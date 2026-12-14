import { addDays, diffDays, type DateKey } from '@/utilities/dates';
import type { Challenge } from './types';

export function endDate(c: Pick<Challenge, 'startDate' | 'durationDays'>): DateKey {
  return addDays(c.startDate, c.durationDays - 1);
}

/** 1-based day number for `date`, clamped to the challenge length (0 before it starts). */
export function dayNumber(c: Challenge, date: DateKey): number {
  const n = diffDays(c.startDate, date) + 1;
  return Math.max(0, Math.min(c.durationDays, n));
}

export function isDayComplete(c: Challenge, date: DateKey): boolean {
  const done = c.checks[date] ?? [];
  return c.rules.length > 0 && c.rules.every((r) => done.includes(r.id));
}

export function completedDays(c: Challenge): number {
  let n = 0;
  for (let i = 0; i < c.durationDays; i++) if (isDayComplete(c, addDays(c.startDate, i))) n++;
  return n;
}

/** First past day (before today, within the challenge) that wasn't fully completed, for strict challenges. */
export function firstMissedDay(c: Challenge, today: DateKey): DateKey | null {
  const last = endDate(c) < today ? endDate(c) : addDays(today, -1);
  for (let d = c.startDate; d <= last; d = addDays(d, 1)) if (!isDayComplete(c, d)) return d;
  return null;
}

export type ChallengeStatus = 'upcoming' | 'active' | 'completed' | 'failed' | 'ended';

export function challengeStatus(c: Challenge, today: DateKey): ChallengeStatus {
  if (c.endedAt) return 'ended';
  if (today < c.startDate) return 'upcoming';
  if (c.strict && firstMissedDay(c, today)) return 'failed';
  if (today > endDate(c)) return 'completed';
  if (today === endDate(c) && isDayComplete(c, today) && (!c.strict || completedDays(c) === c.durationDays)) return 'completed';
  return 'active';
}

/** Consecutive fully-completed days ending today (or yesterday if today isn't done yet). */
export function challengeStreak(c: Challenge, today: DateKey): number {
  let d = isDayComplete(c, today) ? today : addDays(today, -1);
  let n = 0;
  while (d >= c.startDate && isDayComplete(c, d)) { n++; d = addDays(d, -1); }
  return n;
}

export function progress(c: Challenge): number {
  return c.durationDays ? completedDays(c) / c.durationDays : 0;
}

export function validateChallenge(input: { name: string; durationDays: number; rules: string[] }): string | null {
  if (!input.name.trim()) return 'Name your challenge.';
  if (input.durationDays < 1 || input.durationDays > 365) return 'Choose a length from 1 to 365 days.';
  if (!input.rules.some((r) => r.trim())) return 'Add at least one daily rule.';
  return null;
}
