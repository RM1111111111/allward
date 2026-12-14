import { addDays, rangeKeys, type DateKey } from '@/utilities/dates';
import { average, clamp } from '@/utilities/format';
import type { CheckIn, Injury } from './types';

export function checkInFor(list: CheckIn[], date: DateKey): CheckIn | undefined {
  return list.find((c) => c.date === date);
}

/**
 * A simple, transparent 0–100 "how ready do I feel" score from the user's own
 * ratings (plus last night's sleep if logged). It is self-reported, not a
 * medical measure. Each rating is mapped to 0–1 where 1 is best.
 */
export function readinessScore(c: Pick<CheckIn, 'soreness' | 'fatigue' | 'energy' | 'mood'>, sleepMin?: number | null, sleepTargetMin = 480): number {
  const parts: { v: number; w: number }[] = [
    { v: (5 - c.soreness) / 4, w: 1 },
    { v: (5 - c.fatigue) / 4, w: 1.2 },
    { v: (c.energy - 1) / 4, w: 1.2 },
  ];
  if (c.mood) parts.push({ v: (c.mood - 1) / 4, w: 0.6 });
  if (sleepMin !== null && sleepMin !== undefined && sleepMin > 0) parts.push({ v: clamp(sleepMin / sleepTargetMin, 0, 1), w: 1 });
  const totalW = parts.reduce((n, p) => n + p.w, 0);
  return Math.round((parts.reduce((n, p) => n + p.v * p.w, 0) / totalW) * 100);
}

export function readinessLabel(score: number): string {
  if (score >= 75) return 'Feeling ready';
  if (score >= 55) return 'Moderate';
  if (score >= 35) return 'Take it easier';
  return 'Prioritise rest';
}

export function readinessSeries(list: CheckIn[], today: DateKey, days = 7, sleepFor?: (d: DateKey) => number | null) {
  return rangeKeys(addDays(today, -(days - 1)), today).map((d) => {
    const c = checkInFor(list, d);
    return { date: d, score: c ? readinessScore(c, sleepFor?.(d)) : null };
  });
}

export function restDaysBetween(list: CheckIn[], from: DateKey, to: DateKey): number {
  return list.filter((c) => c.restDay && c.date >= from && c.date <= to).length;
}

/** Days since the last logged rest day (null if none logged). */
export function daysSinceRest(list: CheckIn[], today: DateKey): number | null {
  const last = list.filter((c) => c.restDay && c.date <= today).map((c) => c.date).sort().pop();
  if (!last) return null;
  return rangeKeys(last, today).length - 1;
}

export function averageRatings(list: CheckIn[], from: DateKey, to: DateKey) {
  const xs = list.filter((c) => c.date >= from && c.date <= to);
  return {
    soreness: average(xs.map((c) => c.soreness)),
    fatigue: average(xs.map((c) => c.fatigue)),
    energy: average(xs.map((c) => c.energy)),
    count: xs.length,
  };
}

export function activeInjuries(list: Injury[]): Injury[] {
  return list.filter((i) => i.status !== 'resolved');
}

/** Pain readings oldest first, for a simple trend. */
export function painTrend(i: Injury): { date: DateKey; pain: number }[] {
  return i.notes.filter((n) => n.pain !== null).map((n) => ({ date: n.date, pain: n.pain as number })).sort((a, b) => (a.date < b.date ? -1 : 1));
}
