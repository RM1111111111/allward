/**
 * The reminder planner. Pure: give it a snapshot of the app's data and the
 * time now, and it returns every notification that should be scheduled for
 * the next WINDOW_DAYS days, already filtered by the person's settings.
 *
 * The phone only stores a limited number of scheduled notifications (iOS keeps
 * 64), so the app re-plans whenever data changes or the app opens, and only
 * the nearest MAX_SCHEDULED are handed to the system. Reminders are one-off
 * notifications at exact moments, which lets the plan skip a habit that's
 * already done, a task that's finished, or anything inside quiet hours.
 */
import type { FeatureId } from '@/features/registry/features';
import type { CompletionMap, Habit } from '@/features/habits/types';
import { isDueOn } from '@/features/habits/logic';
import type { CalendarEvent, Task } from '@/features/planner/types';
import { occurrencesOn } from '@/features/planner/logic';
import type { Goal } from '@/features/goals/types';
import type { Assessment, Subject } from '@/features/study/types';
import type { Fixture } from '@/features/sports/types';
import type { Recurring } from '@/features/finances/types';
import { nextOccurrence } from '@/features/finances/logic';
import type { ActiveFocus } from '@/features/focus/types';
import { elapsedMs } from '@/utilities/timer';
import { addDays, formatTime, fromDateKey, toDateKey, weekday, type DateKey } from '@/utilities/dates';

export const WINDOW_DAYS = 14;
/** iOS allows 64 pending notifications per app; keep a margin. */
export const MAX_SCHEDULED = 60;

export type ReminderCategory = 'habits' | 'planner' | 'goals' | 'study' | 'training' | 'sleep' | 'money' | 'timers';
/** 'ai' and 'groups' are saved choices for features that don't send anything yet. */
export type NotificationCategory = ReminderCategory | 'ai' | 'groups';

export interface WorkoutReminder {
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  timeMin: number;
}

export interface NotificationPrefs {
  enabled: boolean;
  quietStart: number;
  quietEnd: number;
  categories: Record<NotificationCategory, boolean>;
  /** Time of day for date-only reminders: due tasks, deadlines, payments. */
  dailyMin: number;
  /** Minutes before bedtime for the wind-down reminder; null = off. */
  bedtimeLeadMin: number | null;
  workout: WorkoutReminder | null;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  quietStart: 22 * 60,
  quietEnd: 7 * 60,
  categories: { habits: true, planner: true, goals: true, study: true, training: true, sleep: true, money: false, timers: true, ai: false, groups: true },
  dailyMin: 8 * 60,
  bedtimeLeadMin: 30,
  workout: null,
};

/** Fills gaps from older saved settings, so new categories start switched on. */
export function normaliseNotificationPrefs(p: Partial<NotificationPrefs> | undefined): NotificationPrefs {
  const d = DEFAULT_NOTIFICATION_PREFS;
  const src = p ?? {};
  return {
    ...d,
    ...src,
    categories: { ...d.categories, ...(src.categories ?? {}) },
    workout: src.workout === undefined ? d.workout : src.workout,
    bedtimeLeadMin: src.bedtimeLeadMin === undefined ? d.bedtimeLeadMin : src.bedtimeLeadMin,
  };
}

export const CATEGORY_INFO: Record<NotificationCategory, { title: string; detail: string; feature: FeatureId | FeatureId[] | null; active: boolean }> = {
  habits: { title: 'Habits', detail: 'At each habit’s reminder time, unless it’s already done', feature: 'habits', active: true },
  planner: { title: 'Events & tasks', detail: 'Before events that have a reminder, and tasks due today', feature: 'calendar', active: true },
  goals: { title: 'Goal deadlines', detail: '3 days before and on the day', feature: 'goals', active: true },
  study: { title: 'Assessments & exams', detail: 'The day before and on the day', feature: 'study', active: true },
  training: { title: 'Workouts & matches', detail: 'Planned workout days and 2 hours before a match', feature: ['gym', 'sports'], active: true },
  sleep: { title: 'Bedtime', detail: 'A wind-down reminder before bed', feature: 'sleep', active: true },
  money: { title: 'Bills & payments', detail: 'On the day a recurring payment is due. Off by default; amounts are never shown', feature: 'finances', active: true },
  timers: { title: 'Timers', detail: 'When a focus session, break or gym rest ends', feature: ['focus', 'gym'], active: true },
  ai: { title: 'AI suggestions', detail: 'Coming later: nudges from ALLWARD AI', feature: null, active: false },
  groups: { title: 'Group activity', detail: 'Arrives with Groups', feature: null, active: false },
};

export const EVENT_REMINDER_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'None' },
  { value: 0, label: 'At start' },
  { value: 5, label: '5 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
  { value: 120, label: '2 hours' },
];

export interface PlannedReminder {
  /** Stable id: the same reminder keeps the same id across re-plans. */
  id: string;
  /** ms timestamp. */
  at: number;
  title: string;
  body: string;
  category: ReminderCategory;
  /** Screen to open when tapped. */
  url: string;
}

export interface ReminderInputs {
  now: Date;
  prefs: NotificationPrefs;
  enabledFeatures: FeatureId[];
  /** Bedtime, minutes since midnight (Planner → availability). */
  sleepStart: number;
  habits: Habit[];
  completions: CompletionMap;
  events: CalendarEvent[];
  tasks: Task[];
  goals: Goal[];
  assessments: Assessment[];
  subjects: Subject[];
  fixtures: Fixture[];
  /** Dates that already have a logged workout. */
  workoutDates: DateKey[];
  activeWorkoutId: string | null;
  recurring: Recurring[];
  focus: ActiveFocus | null;
  restEndsAt: string | null;
}

/** Is a time of day inside quiet hours? Handles windows that cross midnight. start === end means no quiet hours. */
export function inQuietHours(min: number, start: number, end: number): boolean {
  const m = ((min % 1440) + 1440) % 1440;
  if (start === end) return false;
  return start < end ? m >= start && m < end : m >= start || m < end;
}

/** Local time on a calendar day, as a timestamp. Minutes may be negative or ≥ 1440. */
export function atLocal(date: DateKey, minutes: number): number {
  const d = fromDateKey(date);
  d.setHours(0, minutes, 0, 0);
  return d.getTime();
}

function minuteOfDay(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}

function featureOn(enabled: FeatureId[], f: FeatureId | FeatureId[] | null): boolean {
  if (f === null) return false;
  return (Array.isArray(f) ? f : [f]).some((id) => enabled.includes(id));
}

function describeLead(min: number): string {
  if (min >= 60 && min % 60 === 0) return min === 60 ? '1 hour' : `${min / 60} hours`;
  return `${min} min`;
}

function listNames(names: string[], max = 3): string {
  const shown = names.slice(0, max).join(', ');
  return names.length > max ? `${shown} +${names.length - max} more` : shown;
}

/**
 * Why a reminder time won't be delivered as the person expects, if anything.
 * Shown under time pickers so nothing is silently dropped.
 */
export function reminderTimeWarning(min: number, prefs: NotificationPrefs, category: ReminderCategory): string | null {
  if (!prefs.enabled) return 'Notifications are off in Settings → Notifications.';
  if (!prefs.categories[category]) return `${CATEGORY_INFO[category].title} notifications are off in Settings → Notifications.`;
  if (category !== 'timers' && category !== 'sleep' && inQuietHours(min, prefs.quietStart, prefs.quietEnd)) {
    return `This is inside your quiet hours (${formatTime(prefs.quietStart)}–${formatTime(prefs.quietEnd)}), so it won’t be sent. Change quiet hours in Settings → Notifications.`;
  }
  return null;
}

export function planReminders(input: ReminderInputs): PlannedReminder[] {
  const { prefs, enabledFeatures: ef } = input;
  if (!prefs.enabled) return [];
  const nowMs = input.now.getTime();
  const today = toDateKey(input.now);
  const days = Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(today, i));
  const lastDay = days[days.length - 1];
  const endMs = atLocal(addDays(lastDay, 1), 0);
  const out: PlannedReminder[] = [];
  const on = (c: ReminderCategory) => prefs.categories[c] && featureOn(ef, CATEGORY_INFO[c].feature);
  const push = (r: PlannedReminder) => {
    if (r.at > nowMs && r.at < endMs) out.push(r);
  };

  // Habits — at the habit's time on days it's due and not yet done or rested.
  if (on('habits')) {
    for (const h of input.habits) {
      if (h.archived || h.reminderMin == null) continue;
      const map = input.completions[h.id] ?? {};
      for (const d of days) {
        if (map[d] || !isDueOn(h, map, d)) continue;
        push({ id: `habit:${h.id}:${d}`, at: atLocal(d, h.reminderMin), title: h.name, body: 'Time for your habit. Tap to check it off.', category: 'habits', url: `/habits/${h.id}` });
      }
    }
  }

  // Planner — events with a reminder, and one summary of tasks due each day.
  if (on('planner')) {
    const withReminder = input.events.filter((e) => e.reminderMin != null);
    for (const d of days) {
      for (const o of occurrencesOn(withReminder, d)) {
        const lead = o.event.reminderMin ?? 0;
        const travel = o.event.travelBeforeMin;
        const at = atLocal(d, o.start - travel - lead);
        const when = lead === 0 ? 'now' : `in ${describeLead(lead)}`;
        const body = travel > 0
          ? `Leave ${when} · starts at ${formatTime(o.start)}`
          : `${lead === 0 ? 'Starting now' : `Starts ${when}`} · ${formatTime(o.start)}–${formatTime(o.end)}`;
        push({ id: `event:${o.event.id}:${d}`, at, title: o.event.title, body, category: 'planner', url: `/planner/event?id=${o.event.id}` });
      }
      const due = input.tasks.filter((t) => !t.done && t.date === d);
      if (due.length) {
        push({
          id: `tasks:${d}`, at: atLocal(d, prefs.dailyMin),
          title: due.length === 1 ? 'Task due today' : `${due.length} tasks due today`,
          body: listNames(due.map((t) => t.title)), category: 'planner', url: '/planner',
        });
      }
    }
  }

  // Goals — 3 days before the deadline and on the day.
  if (on('goals')) {
    for (const g of input.goals) {
      if (!g.deadline || g.completedAt || g.archived) continue;
      for (const [offset, text] of [[3, 'Deadline in 3 days'], [0, 'Deadline is today']] as const) {
        const d = addDays(g.deadline, -offset);
        push({ id: `goal:${g.id}:${offset}`, at: atLocal(d, prefs.dailyMin), title: g.title, body: text, category: 'goals', url: `/goals/${g.id}` });
      }
    }
  }

  // Study — assessments the day before and on the day.
  if (on('study')) {
    const subjectName = new Map(input.subjects.map((s) => [s.id, s.name]));
    for (const a of input.assessments) {
      if (a.done) continue;
      const subject = a.subjectId ? subjectName.get(a.subjectId) : undefined;
      for (const [offset, text] of [[1, 'Due tomorrow'], [0, 'Due today']] as const) {
        push({
          id: `assessment:${a.id}:${offset}`, at: atLocal(addDays(a.due, -offset), prefs.dailyMin),
          title: a.title, body: subject ? `${text} · ${subject}` : text, category: 'study', url: `/study/assessment?id=${a.id}`,
        });
      }
    }
  }

  // Training — planned workout days (gym) and matches (sports).
  if (on('training')) {
    const w = prefs.workout;
    if (w && ef.includes('gym')) {
      const logged = new Set(input.workoutDates);
      for (const d of days) {
        if (!w.days.includes(weekday(d)) || logged.has(d)) continue;
        push({ id: `workout:${d}`, at: atLocal(d, w.timeMin), title: 'Workout time', body: 'It’s one of your training days. Tap to start a workout.', category: 'training', url: '/gym' });
      }
    }
    if (ef.includes('sports')) {
      for (const f of input.fixtures) {
        const vs = f.opponent.trim() ? `Match vs ${f.opponent.trim()}` : 'Match today';
        const where = f.venue?.trim() ? ` · ${f.venue.trim()}` : '';
        const at = f.time != null ? atLocal(f.date, f.time - 120) : atLocal(f.date, prefs.dailyMin);
        const body = f.time != null ? `Starts at ${formatTime(f.time)}${where}` : `Today${where}`;
        push({ id: `fixture:${f.id}`, at, title: vs, body, category: 'training', url: `/sports/fixture?id=${f.id}` });
      }
    }
  }

  // Sleep — wind-down reminder before bedtime (not muted by quiet hours).
  if (on('sleep') && prefs.bedtimeLeadMin != null) {
    for (const d of days) {
      push({
        id: `bedtime:${d}`, at: atLocal(d, input.sleepStart - prefs.bedtimeLeadMin),
        title: 'Time to wind down', body: `Bedtime is ${formatTime(input.sleepStart)}. Screens off soon.`, category: 'sleep', url: '/sleep',
      });
    }
  }

  // Money — recurring payments on their due dates.
  if (on('money')) {
    for (const r of input.recurring) {
      if (!r.active) continue;
      let d = r.nextDate;
      for (let i = 0; i < 8 && d <= lastDay; i++, d = nextOccurrence(d, r.frequency)) {
        if (d < today) continue;
        // Notifications can show on a locked screen, so amounts stay inside the app.
        push({
          id: `payment:${r.id}:${d}`, at: atLocal(d, prefs.dailyMin), title: r.name,
          body: r.kind === 'income' ? 'Payment expected today' : 'Payment due today', category: 'money', url: '/finances/recurring',
        });
      }
    }
  }

  // Timers — focus or break ending, and gym rest ending.
  if (prefs.categories.timers) {
    const f = input.focus;
    if (f && f.timer.pausedAt === null && ef.includes('focus')) {
      const left = f.plannedMin * 60_000 - elapsedMs(f.timer, nowMs);
      if (left > 0) {
        push(f.phase === 'focus'
          ? { id: 'timer:focus', at: nowMs + left, title: 'Focus session complete', body: f.breakMin > 0 ? `Nice work. Take a ${f.breakMin}-minute break.` : 'Nice work.', category: 'timers', url: '/focus' }
          : { id: 'timer:focus', at: nowMs + left, title: 'Break over', body: 'Ready for the next focus session?', category: 'timers', url: '/focus' });
      }
    }
    if (input.restEndsAt && ef.includes('gym')) {
      const at = new Date(input.restEndsAt).getTime();
      push({ id: 'timer:rest', at, title: 'Rest over', body: 'Time for your next set.', category: 'timers', url: input.activeWorkoutId ? `/gym/workout?id=${input.activeWorkoutId}` : '/gym' });
    }
  }

  const allowed = out.filter((r) => r.category === 'timers' || r.category === 'sleep' || !inQuietHours(minuteOfDay(r.at), prefs.quietStart, prefs.quietEnd));
  allowed.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  return allowed.slice(0, MAX_SCHEDULED);
}

/** Changes whenever anything the phone would show changes. */
export function planFingerprint(list: PlannedReminder[]): string {
  return list.map((r) => `${r.id}|${r.at}|${r.title}|${r.body}|${r.url}`).join('\n');
}
