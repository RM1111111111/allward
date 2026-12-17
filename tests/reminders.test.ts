import {
  DEFAULT_NOTIFICATION_PREFS, MAX_SCHEDULED, atLocal, inQuietHours, normaliseNotificationPrefs, planFingerprint, planReminders,
  reminderTimeWarning, type NotificationPrefs, type ReminderInputs,
} from '@/features/reminders/logic';
import type { Habit } from '@/features/habits/types';
import type { CalendarEvent, Task } from '@/features/planner/types';
import type { Goal } from '@/features/goals/types';
import type { Assessment } from '@/features/study/types';
import type { Fixture } from '@/features/sports/types';
import type { Recurring } from '@/features/finances/types';
import { FEATURES } from '@/features/registry/features';
import { startTimer } from '@/utilities/timer';

// Monday 14 December 2026, 06:00 local time.
const NOW = new Date(2026, 11, 14, 6, 0, 0);
const ALL_FEATURES = FEATURES.map((f) => f.id);

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', color: '#39F58B', frequency: { type: 'daily' }, routine: 'anytime',
  reminderMin: 8 * 60, startDate: '2026-12-01', archived: false, createdAt: '', ...over,
});
const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1', title: 'Football training', date: '2026-12-14', start: 17 * 60, end: 18 * 60 + 30, category: 'training', kind: 'fixed',
  recurrence: { type: 'none' }, until: null, travelBeforeMin: 0, travelAfterMin: 0, reminderMin: 15, createdAt: '', ...over,
});
const task = (over: Partial<Task> = {}): Task => ({
  id: 't1', title: 'Essay draft', date: '2026-12-14', done: false, priority: 'normal', goalId: null, estimateMin: null, createdAt: '', completedAt: null, ...over,
});

/** Only the given categories switched on, so each test sees one kind of reminder. */
function prefs(only: (keyof NotificationPrefs['categories'])[] | 'all', over: Partial<NotificationPrefs> = {}): NotificationPrefs {
  const categories = { ...DEFAULT_NOTIFICATION_PREFS.categories };
  if (only !== 'all') (Object.keys(categories) as (keyof typeof categories)[]).forEach((k) => { categories[k] = only.includes(k); });
  return { ...DEFAULT_NOTIFICATION_PREFS, bedtimeLeadMin: null, categories, ...over };
}

function inputs(over: Partial<ReminderInputs> = {}): ReminderInputs {
  return {
    now: NOW, prefs: prefs('all'), enabledFeatures: ALL_FEATURES, sleepStart: 22 * 60 + 30,
    habits: [], completions: {}, events: [], tasks: [], goals: [], assessments: [], subjects: [], fixtures: [],
    workoutDates: [], activeWorkoutId: null, recurring: [], focus: null, restEndsAt: null, ...over,
  };
}

const local = (s: number) => {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

describe('quiet hours', () => {
  it('handles windows that cross midnight', () => {
    expect(inQuietHours(23 * 60, 22 * 60, 7 * 60)).toBe(true);
    expect(inQuietHours(6 * 60 + 59, 22 * 60, 7 * 60)).toBe(true);
    expect(inQuietHours(7 * 60, 22 * 60, 7 * 60)).toBe(false);
    expect(inQuietHours(12 * 60, 22 * 60, 7 * 60)).toBe(false);
  });
  it('handles same-day windows and "off"', () => {
    expect(inQuietHours(13 * 60, 12 * 60, 14 * 60)).toBe(true);
    expect(inQuietHours(15 * 60, 12 * 60, 14 * 60)).toBe(false);
    expect(inQuietHours(3 * 60, 9 * 60, 9 * 60)).toBe(false);
  });
});

describe('planReminders — general', () => {
  it('returns nothing when notifications are off', () => {
    expect(planReminders(inputs({ prefs: prefs('all', { enabled: false }), habits: [habit()] }))).toEqual([]);
  });
  it('never schedules anything in the past', () => {
    const list = planReminders(inputs({ prefs: prefs('all', { quietStart: 0, quietEnd: 0 }), habits: [habit({ reminderMin: 5 * 60 })] }));
    expect(list.every((r) => r.at > NOW.getTime())).toBe(true);
    expect(local(list[0].at)).toBe('2026-12-15 05:00');
  });
  it('is sorted by time and capped to what the phone can hold', () => {
    const habits = Array.from({ length: 10 }, (_, i) => habit({ id: `h${i}`, name: `H${i}`, reminderMin: 8 * 60 + i }));
    const list = planReminders(inputs({ habits }));
    expect(list).toHaveLength(MAX_SCHEDULED);
    expect(list.map((r) => r.at)).toEqual([...list.map((r) => r.at)].sort((a, b) => a - b));
  });
  it('fingerprint changes when what the phone would show changes', () => {
    const a = planReminders(inputs({ habits: [habit()] }));
    const b = planReminders(inputs({ habits: [habit({ name: 'Read 20 pages' })] }));
    expect(planFingerprint(a)).not.toBe(planFingerprint(b));
    expect(planFingerprint(a)).toBe(planFingerprint(planReminders(inputs({ habits: [habit()] }))));
  });
});

describe('habit reminders', () => {
  const p = prefs(['habits']);
  it('fire at the habit time each day for 14 days', () => {
    const list = planReminders(inputs({ prefs: p, habits: [habit()] }));
    expect(list).toHaveLength(14);
    expect(local(list[0].at)).toBe('2026-12-14 08:00');
    expect(list[0]).toMatchObject({ title: 'Read', category: 'habits', url: '/habits/h1' });
  });
  it('skip days already done or marked as rest', () => {
    const list = planReminders(inputs({ prefs: p, habits: [habit()], completions: { h1: { '2026-12-14': 'done', '2026-12-15': 'rest' } } }));
    expect(list.map((r) => local(r.at).slice(0, 10))).not.toContain('2026-12-14');
    expect(list.map((r) => local(r.at).slice(0, 10))).not.toContain('2026-12-15');
    expect(list).toHaveLength(12);
  });
  it('only fire on scheduled weekdays', () => {
    const list = planReminders(inputs({ prefs: p, habits: [habit({ frequency: { type: 'weekdays', days: [1, 3, 5] } })] }));
    expect(list.map((r) => new Date(r.at).getDay()).every((d) => [1, 3, 5].includes(d))).toBe(true);
    expect(list).toHaveLength(6);
  });
  it('stop for the week once a weekly quota is met', () => {
    const h = habit({ frequency: { type: 'timesPerWeek', count: 2 } });
    const list = planReminders(inputs({ prefs: p, habits: [h], completions: { h1: { '2026-12-14': 'done', '2026-12-15': 'done' } } }));
    // This week (Mon 14 – Sun 20) is complete; reminders resume next Monday.
    expect(local(list[0].at)).toBe('2026-12-21 08:00');
  });
  it('ignore archived habits, habits without a time, and future start dates', () => {
    const list = planReminders(inputs({ prefs: p, habits: [habit({ archived: true }), habit({ id: 'h2', reminderMin: null }), habit({ id: 'h3', startDate: '2026-12-25' })] }));
    expect(list.every((r) => r.id.startsWith('habit:h3:'))).toBe(true);
    expect(local(list[0].at)).toBe('2026-12-25 08:00');
  });
  it('pause when the feature or category is off, without touching data', () => {
    expect(planReminders(inputs({ prefs: p, habits: [habit()], enabledFeatures: ['goals'] }))).toEqual([]);
    expect(planReminders(inputs({ prefs: prefs(['goals']), habits: [habit()] }))).toEqual([]);
  });
  it('are not sent during quiet hours', () => {
    expect(planReminders(inputs({ prefs: p, habits: [habit({ reminderMin: 23 * 60 })] }))).toEqual([]);
    expect(planReminders(inputs({ prefs: { ...p, quietStart: 0, quietEnd: 0 }, habits: [habit({ reminderMin: 23 * 60 })] }))).toHaveLength(14);
  });
});

describe('planner reminders', () => {
  const p = prefs(['planner']);
  it('remind before an event, using the chosen lead time', () => {
    const [r] = planReminders(inputs({ prefs: p, events: [event()] }));
    expect(local(r.at)).toBe('2026-12-14 16:45');
    expect(r.body).toBe('Starts in 15 min · 17:00–18:30');
    expect(r.url).toBe('/planner/event?id=e1');
  });
  it('count travel time, so the reminder is about leaving', () => {
    const [r] = planReminders(inputs({ prefs: p, events: [event({ travelBeforeMin: 30, reminderMin: 0 })] }));
    expect(local(r.at)).toBe('2026-12-14 16:30');
    expect(r.body).toBe('Leave now · starts at 17:00');
  });
  it('cover each occurrence of a repeating event', () => {
    const list = planReminders(inputs({ prefs: p, events: [event({ recurrence: { type: 'weekly', days: [2, 4] }, reminderMin: 60 })] }));
    expect(list.map((r) => local(r.at))).toEqual(['2026-12-15 16:00', '2026-12-17 16:00', '2026-12-22 16:00', '2026-12-24 16:00']);
    expect(new Set(list.map((r) => r.id)).size).toBe(4);
  });
  it('skip events without a reminder', () => {
    expect(planReminders(inputs({ prefs: p, events: [event({ reminderMin: null }), event({ id: 'e2', reminderMin: undefined })] }))).toEqual([]);
  });
  it('group tasks due on a day into one reminder at the daily time', () => {
    const tasks = [task(), task({ id: 't2', title: 'Maths sheet' }), task({ id: 't3', title: 'Email coach' }), task({ id: 't4', title: 'Pack bag' }), task({ id: 't5', done: true })];
    const [r] = planReminders(inputs({ prefs: p, tasks }));
    expect(local(r.at)).toBe('2026-12-14 08:00');
    expect(r.title).toBe('4 tasks due today');
    expect(r.body).toBe('Essay draft, Maths sheet, Email coach +1 more');
  });
});

describe('goals, study, training, sleep and money', () => {
  it('goal deadlines: 3 days before and on the day, unless completed', () => {
    const goal = { id: 'g1', title: 'Run 5k', color: '#fff', horizon: 'short', measure: { type: 'milestones' }, milestones: [], entries: [], startDate: '2026-12-01', deadline: '2026-12-20', completedAt: null, archived: false, createdAt: '' } as unknown as Goal;
    const list = planReminders(inputs({ prefs: prefs(['goals']), goals: [goal, { ...goal, id: 'g2', completedAt: '2026-12-10' }] }));
    expect(list.map((r) => [local(r.at), r.body])).toEqual([['2026-12-17 08:00', 'Deadline in 3 days'], ['2026-12-20 08:00', 'Deadline is today']]);
  });
  it('assessments: the day before and on the day, with the subject name', () => {
    const a = { id: 'a1', createdAt: '', subjectId: 's1', title: 'Biology test', kind: 'test', due: '2026-12-16', done: false, score: null, outOf: null, weight: null } as Assessment;
    const list = planReminders(inputs({ prefs: prefs(['study']), assessments: [a, { ...a, id: 'a2', done: true }], subjects: [{ id: 's1', name: 'Biology' } as never] }));
    expect(list.map((r) => [local(r.at), r.body])).toEqual([['2026-12-15 08:00', 'Due tomorrow · Biology'], ['2026-12-16 08:00', 'Due today · Biology']]);
  });
  it('matches: 2 hours before kick-off, or the morning of when there is no time', () => {
    const f: Fixture = { id: 'f1', createdAt: '', sportId: null, date: '2026-12-19', time: 15 * 60, opponent: 'Eastside', venue: 'Oval 2', home: true };
    const list = planReminders(inputs({ prefs: prefs(['training']), fixtures: [f, { ...f, id: 'f2', date: '2026-12-20', time: null, opponent: '' }] }));
    expect(list.map((r) => [local(r.at), r.title, r.body])).toEqual([
      ['2026-12-19 13:00', 'Match vs Eastside', 'Starts at 15:00 · Oval 2'],
      ['2026-12-20 08:00', 'Match today', 'Today · Oval 2'],
    ]);
  });
  it('workout days, skipped when a workout is already logged', () => {
    const p = prefs(['training'], { workout: { days: [1, 4], timeMin: 17 * 60 } });
    const list = planReminders(inputs({ prefs: p, workoutDates: ['2026-12-17'] }));
    expect(list.map((r) => local(r.at))).toEqual(['2026-12-14 17:00', '2026-12-21 17:00', '2026-12-24 17:00']);
  });
  it('bedtime: before bedtime every night, even inside quiet hours', () => {
    const list = planReminders(inputs({ prefs: prefs(['sleep'], { bedtimeLeadMin: 30 }) }));
    expect(list).toHaveLength(14);
    expect(local(list[0].at)).toBe('2026-12-14 22:00');
    expect(list[0].body).toBe('Bedtime is 22:30. Screens off soon.');
  });
  it('bedtime just after midnight reminds the evening before', () => {
    const list = planReminders(inputs({ prefs: prefs(['sleep'], { bedtimeLeadMin: 30 }), sleepStart: 15 }));
    expect(local(list[0].at)).toBe('2026-12-14 23:45');
  });
  it('payments on each due date in the window, active ones only', () => {
    const r: Recurring = { id: 'r1', createdAt: '', name: 'Gym membership', kind: 'expense', amountCents: 2495, categoryId: null, frequency: 'weekly', nextDate: '2026-12-16', subscription: true, active: true };
    const list = planReminders(inputs({ prefs: prefs(['money']), recurring: [r, { ...r, id: 'r2', active: false }, { ...r, id: 'r3', name: 'Pay', kind: 'income', frequency: 'monthly', nextDate: '2026-12-25', amountCents: 50000 }] }));
    expect(list.map((x) => [local(x.at), x.title, x.body])).toEqual([
      ['2026-12-16 08:00', 'Gym membership', 'Payment due today'],
      ['2026-12-23 08:00', 'Gym membership', 'Payment due today'],
      ['2026-12-25 08:00', 'Pay', 'Payment expected today'],
    ]);
  });
});

describe('timers', () => {
  const p = prefs(['timers']);
  it('focus: when the running session ends', () => {
    const timer = startTimer(NOW.getTime() - 10 * 60_000);
    const [r] = planReminders(inputs({ prefs: p, focus: { phase: 'focus', timer, plannedMin: 25, breakMin: 5 } }));
    expect(r.at - NOW.getTime()).toBe(15 * 60_000);
    expect(r).toMatchObject({ title: 'Focus session complete', body: 'Nice work. Take a 5-minute break.' });
  });
  it('focus: nothing while paused', () => {
    const timer = { ...startTimer(NOW.getTime() - 60_000), pausedAt: NOW.getTime(), accumulatedMs: 60_000 };
    expect(planReminders(inputs({ prefs: p, focus: { phase: 'focus', timer, plannedMin: 25, breakMin: 5 } }))).toEqual([]);
  });
  it('gym rest ends, opening the live workout', () => {
    const [r] = planReminders(inputs({ prefs: p, restEndsAt: new Date(NOW.getTime() + 90_000).toISOString(), activeWorkoutId: 'w1' }));
    expect(r).toMatchObject({ title: 'Rest over', url: '/gym/workout?id=w1' });
  });
  it('timers you start are sent during quiet hours', () => {
    const late = new Date(2026, 11, 14, 23, 0);
    const list = planReminders(inputs({ now: late, prefs: p, restEndsAt: new Date(late.getTime() + 60_000).toISOString() }));
    expect(list).toHaveLength(1);
  });
});

describe('settings helpers', () => {
  it('older saved settings keep their choices and gain the new categories', () => {
    const old = { enabled: true, quietStart: 21 * 60, quietEnd: 6 * 60, categories: { habits: false, planner: true, goals: true, ai: false, groups: true } };
    const n = normaliseNotificationPrefs(old as unknown as Partial<NotificationPrefs>);
    expect(n.quietStart).toBe(21 * 60);
    expect(n.categories.habits).toBe(false);
    expect(n.categories.study).toBe(true);
    expect(n.categories.money).toBe(false); // financial reminders are opt-in
    expect(n.dailyMin).toBe(8 * 60);
    expect(n.bedtimeLeadMin).toBe(30);
    expect(normaliseNotificationPrefs({ ...old, bedtimeLeadMin: null } as unknown as Partial<NotificationPrefs>).bedtimeLeadMin).toBeNull();
  });
  it('explains why a chosen time will not be delivered', () => {
    const p = DEFAULT_NOTIFICATION_PREFS;
    expect(reminderTimeWarning(9 * 60, p, 'habits')).toBeNull();
    expect(reminderTimeWarning(23 * 60, p, 'habits')).toMatch(/quiet hours \(22:00–07:00\)/);
    expect(reminderTimeWarning(23 * 60, p, 'sleep')).toBeNull();
    expect(reminderTimeWarning(9 * 60, { ...p, enabled: false }, 'habits')).toMatch(/Notifications are off/);
    expect(reminderTimeWarning(9 * 60, { ...p, categories: { ...p.categories, planner: false } }, 'planner')).toMatch(/Events & tasks notifications are off/);
  });
  it('atLocal builds local times, including negative minutes', () => {
    expect(local(atLocal('2026-12-14', 8 * 60 + 5))).toBe('2026-12-14 08:05');
    expect(local(atLocal('2026-12-14', -15))).toBe('2026-12-13 23:45');
  });
});
