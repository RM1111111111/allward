import { addDays, rangeKeys, startOfWeek, type DateKey } from '@/utilities/dates';
import { average, sum } from '@/utilities/format';
import type { Tracker, TrackerEntry } from './types';

export function entriesOn(entries: TrackerEntry[], trackerId: string, date: DateKey): TrackerEntry[] {
  return entries.filter((e) => e.trackerId === trackerId && e.date === date);
}

/** The day's value for a tracker, combining multiple entries. null = nothing logged. */
export function dayValue(t: Tracker, entries: TrackerEntry[], date: DateKey): number | null {
  const xs = entriesOn(entries, t.id, date);
  if (!xs.length) return null;
  if (t.type === 'checkbox') return 1;
  if (t.type === 'text') return xs.length;
  const vals = xs.map((e) => e.value).filter((v): v is number => v !== null);
  if (!vals.length) return null;
  if (t.type === 'rating') return average(vals);
  if (t.aggregate === 'last') return [...xs].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)).filter((e) => e.value !== null).pop()!.value;
  if (t.aggregate === 'average') return average(vals);
  return sum(vals);
}

/** Value over a range: sum of daily values for additive trackers; average of daily values otherwise. */
export function rangeValue(t: Tracker, entries: TrackerEntry[], from: DateKey, to: DateKey): number | null {
  const days = rangeKeys(from, to).map((d) => dayValue(t, entries, d)).filter((v): v is number => v !== null);
  if (!days.length) return null;
  const additive = t.type === 'checkbox' || t.type === 'text' || ((t.type === 'number' || t.type === 'duration' || t.type === 'money') && t.aggregate === 'sum');
  return additive ? sum(days) : average(days);
}

export function goalMet(t: Tracker, value: number | null): boolean | null {
  if (!t.goal) return null;
  if (value === null) return t.goal.direction === 'atMost' ? null : false;
  return t.goal.direction === 'atLeast' ? value >= t.goal.target : value <= t.goal.target;
}

export function periodValue(t: Tracker, entries: TrackerEntry[], date: DateKey): number | null {
  if (t.goal?.period === 'week') { const s = startOfWeek(date); return rangeValue(t, entries, s, addDays(s, 6)); }
  return dayValue(t, entries, date);
}

/** Consecutive days (ending today, or yesterday if today isn't logged yet) logged — or meeting a daily goal when one is set. */
export function trackerStreak(t: Tracker, entries: TrackerEntry[], today: DateKey): number {
  const ok = (d: DateKey) => {
    const v = dayValue(t, entries, d);
    if (t.goal && t.goal.period === 'day') return goalMet(t, v) === true;
    return v !== null;
  };
  let d = ok(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok(d) && n < 3650) { n++; d = addDays(d, -1); }
  return n;
}

export function series(t: Tracker, entries: TrackerEntry[], today: DateKey, days = 14) {
  return rangeKeys(addDays(today, -(days - 1)), today).map((d) => ({ date: d, value: dayValue(t, entries, d) }));
}

export function trackerStats(t: Tracker, entries: TrackerEntry[]) {
  const dates = [...new Set(entries.filter((e) => e.trackerId === t.id).map((e) => e.date))].sort();
  const vals = dates.map((d) => dayValue(t, entries, d)).filter((v): v is number => v !== null);
  return { daysLogged: dates.length, total: sum(vals), average: average(vals), best: vals.length ? Math.max(...vals) : null, first: dates[0] ?? null };
}

export function validateEntry(t: Tracker, value: number | null, text: string): string | null {
  if (t.type === 'text') return text.trim() ? null : 'Write a note.';
  if (t.type === 'checkbox') return null;
  if (value === null) return 'Enter a value.';
  if (t.type === 'rating' && (value < 1 || value > 5)) return 'Choose 1 to 5.';
  if (value < 0) return 'Values can’t be negative.';
  return null;
}
