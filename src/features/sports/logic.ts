import { addDays, rangeKeys, weekDays, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import type { Fixture, MatchResult, SportSession } from './types';

/** Session-RPE training load (Foster): minutes × RPE, in arbitrary units (AU). */
export function sessionLoad(s: Pick<SportSession, 'minutes' | 'rpe'>): number {
  return Math.max(0, Math.round(s.minutes * s.rpe));
}

export function loadBetween(list: SportSession[], from: DateKey, to: DateKey, sportId?: string): number {
  return sum(list.filter((s) => s.date >= from && s.date <= to && (sportId === undefined || s.sportId === sportId)).map(sessionLoad));
}

export function weekLoadSeries(list: SportSession[], date: DateKey) {
  return weekDays(date).map((d) => ({ date: d, load: loadBetween(list, d, d) }));
}

/**
 * Acute:chronic workload ratio — last 7 days vs the weekly average of the last 28.
 * Only meaningful with ~3+ weeks of history, so it returns null before that.
 */
export function acwr(list: SportSession[], today: DateKey): number | null {
  const first = list.map((s) => s.date).sort()[0];
  if (!first || rangeKeys(first, today).length < 21) return null;
  const acute = loadBetween(list, addDays(today, -6), today);
  const chronic = loadBetween(list, addDays(today, -27), today) / 4;
  if (chronic <= 0) return null;
  return Math.round((acute / chronic) * 100) / 100;
}

export function acwrLabel(r: number): string {
  if (r < 0.8) return 'Lower than usual';
  if (r <= 1.3) return 'Steady';
  if (r <= 1.5) return 'Higher than usual';
  return 'Big spike';
}

export function inferResult(f: number | null | undefined, a: number | null | undefined): MatchResult | null {
  if (f === null || f === undefined || a === null || a === undefined) return null;
  return f > a ? 'win' : f < a ? 'loss' : 'draw';
}

export function record(list: SportSession[], sportId?: string) {
  const matches = list.filter((s) => s.kind === 'match' && s.result && (sportId === undefined || s.sportId === sportId));
  return {
    played: matches.length,
    win: matches.filter((m) => m.result === 'win').length,
    loss: matches.filter((m) => m.result === 'loss').length,
    draw: matches.filter((m) => m.result === 'draw').length,
  };
}

export function upcomingFixtures(list: Fixture[], today: DateKey): Fixture[] {
  return list.filter((f) => f.date >= today).sort((a, b) => (a.date + String(a.time ?? 0).padStart(4, '0') < b.date + String(b.time ?? 0).padStart(4, '0') ? -1 : 1));
}

export function validateSession(s: { minutes: number | null; rpe: number | null }): string | null {
  if (!s.minutes || s.minutes <= 0) return 'Enter how long the session was, in minutes.';
  if (s.minutes > 600) return 'That’s over 10 hours — check the minutes.';
  if (!s.rpe) return 'Rate how hard it felt (1–10).';
  return null;
}
