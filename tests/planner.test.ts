import { computeAvailability, findConflicts, mergeIntervals, occurrencesOn, subtractIntervals, validateEventInput } from '@/features/planner/logic';
import type { CalendarEvent, SchedulePrefs } from '@/features/planner/types';

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: Math.random().toString(), title: 'E', date: '2026-12-14', start: 0, end: 60, category: 'other', kind: 'fixed',
  recurrence: { type: 'none' }, until: null, travelBeforeMin: 0, travelAfterMin: 0, createdAt: '', ...over,
});
const prefs: SchedulePrefs = { sleepStart: 22 * 60 + 30, wake: 7 * 60, minSlotMin: 30, protectedFreeMin: 60, meals: [] };
const h = (x: number) => x * 60;

describe('recurrence', () => {
  it('expands weekly school timetable only on weekdays and respects until', () => {
    const school = ev({ title: 'School', recurrence: { type: 'weekly', days: [1, 2, 3, 4, 5] }, until: '2026-12-18' });
    expect(occurrencesOn([school], '2026-12-15')).toHaveLength(1); // Tue
    expect(occurrencesOn([school], '2026-12-19')).toHaveLength(0); // Sat
    expect(occurrencesOn([school], '2026-12-21')).toHaveLength(0); // after until
    expect(occurrencesOn([school], '2026-12-13')).toHaveLength(0); // before start
  });
});

describe('interval maths', () => {
  it('merges overlapping intervals', () => {
    expect(mergeIntervals([{ start: 10, end: 20 }, { start: 15, end: 30 }, { start: 40, end: 50 }])).toEqual([{ start: 10, end: 30 }, { start: 40, end: 50 }]);
  });
  it('subtracts busy time from a window', () => {
    expect(subtractIntervals({ start: 0, end: 100 }, [{ start: 20, end: 30 }, { start: 90, end: 120 }])).toEqual([{ start: 0, end: 20 }, { start: 30, end: 90 }]);
  });
});

describe('student-athlete availability (acceptance scenario)', () => {
  // School 8:30–15:30, training 16:00–17:30 with 20 min travel each way, wake 7:00, bed 22:30, dinner 18:30–19:00.
  const events = [
    ev({ title: 'School', start: h(8.5), end: h(15.5), category: 'school', recurrence: { type: 'weekly', days: [1, 2, 3, 4, 5] } }),
    ev({ title: 'Training', start: h(16), end: h(17.5), category: 'training', travelBeforeMin: 20, travelAfterMin: 20 }),
  ];
  const withDinner = { ...prefs, meals: [{ label: 'Dinner', start: h(18.5), end: h(19) }] };
  const a = computeAvailability(events, '2026-12-14', withDinner);

  it('finds only real gaps that do not overlap commitments, buffers, meals or sleep', () => {
    // 7:00–8:30 (90m), 15:30–15:40 too short (10m, dropped), 17:50–18:30 (40m), 19:00–22:30 (210m)
    expect(a.free).toEqual([
      { start: h(7), end: h(8.5) },
      { start: h(17) + 50, end: h(18.5) },
      { start: h(19), end: h(22.5) },
    ]);
    expect(a.totalFreeMin).toBe(90 + 40 + 210);
  });
  it('no free slot overlaps any busy interval', () => {
    for (const f of a.free) for (const b of a.busy) expect(f.end <= b.start || f.start >= b.end).toBe(true);
  });
  it('excludes time already passed today', () => {
    const later = computeAvailability(events, '2026-12-14', withDinner, h(20));
    expect(later.free).toEqual([{ start: h(20), end: h(22.5) }]);
  });
  it('handles bedtime after midnight', () => {
    const late = computeAvailability([], '2026-12-14', { ...prefs, sleepStart: 30 });
    expect(late.free).toEqual([{ start: h(7), end: 1440 }]);
  });
  it('a day with no events is fully free within waking hours', () => {
    expect(computeAvailability([], '2026-12-19', prefs).totalFreeMin).toBe(h(15.5));
  });
});

describe('conflicts', () => {
  it('detects overlapping commitments (e.g. match moved into school hours)', () => {
    const occ = occurrencesOn([ev({ title: 'School', start: h(8.5), end: h(15.5) }), ev({ title: 'Match', start: h(15), end: h(17) })], '2026-12-14');
    expect(findConflicts(occ)).toHaveLength(1);
  });
  it('back-to-back events are not conflicts', () => {
    const occ = occurrencesOn([ev({ start: h(9), end: h(10) }), ev({ start: h(10), end: h(11) })], '2026-12-14');
    expect(findConflicts(occ)).toHaveLength(0);
  });
});

describe('event validation', () => {
  const ok = { title: 'x', start: 60, end: 120, recurrence: { type: 'none' } as const, date: '2026-12-14', until: null, travelBeforeMin: 0, travelAfterMin: 0 };
  it('rejects end before start and bad recurrence', () => {
    expect(validateEventInput({ ...ok, end: 30 })).toMatch(/end time/);
    expect(validateEventInput({ ...ok, recurrence: { type: 'weekly', days: [] } })).toMatch(/day/);
    expect(validateEventInput({ ...ok, start: null })).toMatch(/HH:MM/);
    expect(validateEventInput(ok)).toBeNull();
  });
});
