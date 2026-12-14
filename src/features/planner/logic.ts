/**
 * Deterministic calendar logic: recurrence expansion, conflict detection and
 * availability. AI scheduling (Phase 5) will be built ON TOP of this — the AI
 * may only place activities inside free intervals computed here, so it can
 * never invent time that clashes with real commitments.
 */
import { diffDays, weekday, type DateKey } from '@/utilities/dates';
import type { CalendarEvent, Occurrence, SchedulePrefs } from './types';

export interface Interval {
  start: number;
  end: number;
}

export function occursOn(event: CalendarEvent, date: DateKey): boolean {
  const offset = diffDays(event.date, date);
  if (offset < 0) return false;
  if (event.until && diffDays(date, event.until) < 0) return false;
  switch (event.recurrence.type) {
    case 'none':
      return offset === 0;
    case 'daily':
      return true;
    case 'weekly':
      return event.recurrence.days.includes(weekday(date));
  }
}

export function occurrencesOn(events: CalendarEvent[], date: DateKey): Occurrence[] {
  return events
    .filter((e) => occursOn(e, date))
    .map((event) => ({ event, date, start: event.start, end: event.end }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

export function describeRecurrence(e: CalendarEvent): string {
  const r = e.recurrence;
  if (r.type === 'none') return 'Does not repeat';
  if (r.type === 'daily') return 'Every day';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const sorted = [...r.days].sort();
  if (sorted.join() === '1,2,3,4,5') return 'Every weekday';
  return `Weekly · ${sorted.map((d) => names[d]).join(', ')}`;
}

/** Merge overlapping/touching intervals. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** window minus busy → free intervals */
export function subtractIntervals(window: Interval, busy: Interval[]): Interval[] {
  const free: Interval[] = [];
  let cursor = window.start;
  for (const b of mergeIntervals(busy)) {
    if (b.end <= cursor) continue;
    if (b.start >= window.end) break;
    if (b.start > cursor) free.push({ start: cursor, end: Math.min(b.start, window.end) });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end });
  return free;
}

export interface Conflict {
  a: Occurrence;
  b: Occurrence;
}

/** Pairs of commitments whose actual times overlap (buffers excluded). */
export function findConflicts(occ: Occurrence[]): Conflict[] {
  const out: Conflict[] = [];
  for (let i = 0; i < occ.length; i++) {
    for (let j = i + 1; j < occ.length; j++) {
      if (occ[j].start >= occ[i].end) continue;
      if (occ[i].start < occ[j].end && occ[j].start < occ[i].end) out.push({ a: occ[i], b: occ[j] });
    }
  }
  return out;
}

/** The waking window for a day. If bedtime is after midnight, the window runs to 24:00. */
export function wakingWindow(prefs: SchedulePrefs): Interval {
  const end = prefs.sleepStart > prefs.wake ? prefs.sleepStart : 1440;
  return { start: prefs.wake, end };
}

export interface Availability {
  window: Interval;
  occurrences: Occurrence[];
  busy: Interval[];
  free: Interval[];
  totalFreeMin: number;
  conflicts: Conflict[];
}

/**
 * Real availability for one day.
 * Busy = every event occurrence padded by its travel buffers + meal windows.
 * Free = waking window − busy, keeping only gaps ≥ minSlotMin.
 * If `nowMin` is given (i.e. the day is today), time already passed is excluded.
 */
export function computeAvailability(events: CalendarEvent[], date: DateKey, prefs: SchedulePrefs, nowMin?: number): Availability {
  const occurrences = occurrencesOn(events, date);
  const window = wakingWindow(prefs);
  const effectiveWindow = nowMin !== undefined ? { start: Math.max(window.start, Math.min(nowMin, window.end)), end: window.end } : window;
  const busy = mergeIntervals([
    ...occurrences.map((o) => ({
      start: Math.max(0, o.start - o.event.travelBeforeMin),
      end: Math.min(1440, o.end + o.event.travelAfterMin),
    })),
    ...prefs.meals.map((m) => ({ start: m.start, end: m.end })),
  ]);
  const free = subtractIntervals(effectiveWindow, busy).filter((f) => f.end - f.start >= prefs.minSlotMin);
  return {
    window,
    occurrences,
    busy,
    free,
    totalFreeMin: free.reduce((s, f) => s + (f.end - f.start), 0),
    conflicts: findConflicts(occurrences),
  };
}

export function validateEventInput(input: {
  title: string;
  start: number | null;
  end: number | null;
  recurrence: CalendarEvent['recurrence'];
  date: DateKey;
  until: DateKey | null;
  travelBeforeMin: number;
  travelAfterMin: number;
}): string | null {
  if (!input.title.trim()) return 'Give the event a title.';
  if (input.start === null || input.end === null) return 'Enter times as HH:MM, e.g. 16:00.';
  if (input.end <= input.start) return 'The end time must be after the start time.';
  if (input.recurrence.type === 'weekly' && input.recurrence.days.length === 0) return 'Choose at least one day to repeat on.';
  if (input.until && diffDays(input.date, input.until) < 0) return 'The repeat end date must be after the first date.';
  if (input.travelBeforeMin < 0 || input.travelAfterMin < 0 || input.travelBeforeMin > 240 || input.travelAfterMin > 240)
    return 'Travel buffers must be between 0 and 240 minutes.';
  return null;
}

export const DEFAULT_SCHEDULE_PREFS: SchedulePrefs = {
  sleepStart: 22 * 60 + 30,
  wake: 7 * 60,
  minSlotMin: 30,
  protectedFreeMin: 60,
  meals: [],
};
