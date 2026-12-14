/**
 * Pure habit calculations. Everything here is derived from the stored
 * completion records (the single source of truth), so editing or deleting a
 * completion automatically corrects streaks, rates and linked goals.
 */
import { addDays, diffDays, rangeKeys, startOfWeek, weekday, type DateKey } from '@/utilities/dates';
import type { CompletionStatus, Habit, HabitFrequency } from './types';

export type HabitDays = Record<DateKey, CompletionStatus> | undefined;

export function describeFrequency(f: HabitFrequency): string {
  switch (f.type) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const sorted = [...f.days].sort();
      if (sorted.join() === '1,2,3,4,5') return 'Weekdays';
      if (sorted.join() === '0,6') return 'Weekends';
      const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return sorted.map((d) => names[d]).join(', ');
    }
    case 'timesPerWeek':
      return `${f.count}× per week`;
  }
}

/** Is the habit scheduled on this specific day? (timesPerWeek habits are "available" every day.) */
export function isScheduledOn(habit: Habit, date: DateKey): boolean {
  if (habit.archived) return false;
  if (diffDays(habit.startDate, date) < 0) return false;
  const f = habit.frequency;
  if (f.type === 'weekdays') return f.days.includes(weekday(date));
  return true;
}

export function countDoneInRange(days: HabitDays, from: DateKey, to: DateKey): number {
  if (!days) return 0;
  return rangeKeys(from, to).filter((k) => days[k] === 'done').length;
}

/** For timesPerWeek habits: has the weekly target already been met this week (before/including date)? */
export function weeklyTargetMet(habit: Habit, days: HabitDays, date: DateKey): boolean {
  if (habit.frequency.type !== 'timesPerWeek') return false;
  const start = startOfWeek(date);
  return countDoneInRange(days, start, addDays(start, 6)) >= habit.frequency.count;
}

/**
 * Is the habit "due" today in the sense of appearing on today's checklist?
 * Weekly-quota habits stop being due once the week's quota is met, unless done today.
 */
export function isDueOn(habit: Habit, days: HabitDays, date: DateKey): boolean {
  if (!isScheduledOn(habit, date)) return false;
  if (habit.frequency.type === 'timesPerWeek') {
    return days?.[date] === 'done' || !weeklyTargetMet(habit, days, date);
  }
  return true;
}

/**
 * Current streak.
 *  - daily / weekdays: consecutive scheduled days completed, counting back from today.
 *    Today not yet done does not break the streak. Rest days are skipped over.
 *  - timesPerWeek: consecutive weeks meeting the quota (current week counts once met).
 */
export function currentStreak(habit: Habit, days: HabitDays, today: DateKey): number {
  if (habit.frequency.type === 'timesPerWeek') return weeklyStreak(habit, days, today);
  let streak = 0;
  let cursor = today;
  // Guard against infinite loops: never look back before the start date.
  while (diffDays(habit.startDate, cursor) >= 0) {
    if (isScheduledOn({ ...habit, archived: false }, cursor)) {
      const s = days?.[cursor];
      if (s === 'done') streak++;
      else if (s === 'rest') {
        /* rest day: neither counts nor breaks */
      } else if (cursor !== today) break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function weeklyStreak(habit: Habit, days: HabitDays, today: DateKey): number {
  if (habit.frequency.type !== 'timesPerWeek') return 0;
  const target = habit.frequency.count;
  let streak = 0;
  let weekStart = startOfWeek(today);
  const first = startOfWeek(habit.startDate);
  let isCurrent = true;
  while (diffDays(first, weekStart) >= 0) {
    const done = countDoneInRange(days, weekStart, addDays(weekStart, 6));
    if (done >= target) streak++;
    else if (!isCurrent) break;
    isCurrent = false;
    weekStart = addDays(weekStart, -7);
  }
  return streak;
}

/** Longest run ever (daily/weekday habits measured in days, weekly habits in weeks). */
export function bestStreak(habit: Habit, days: HabitDays, today: DateKey): number {
  if (habit.frequency.type === 'timesPerWeek') {
    const target = habit.frequency.count;
    let best = 0;
    let run = 0;
    for (let w = startOfWeek(habit.startDate); diffDays(w, today) >= 0; w = addDays(w, 7)) {
      if (countDoneInRange(days, w, addDays(w, 6)) >= target) best = Math.max(best, ++run);
      else run = 0;
    }
    return best;
  }
  let best = 0;
  let run = 0;
  for (const k of rangeKeys(habit.startDate, today)) {
    if (!isScheduledOn({ ...habit, archived: false }, k)) continue;
    const s = days?.[k];
    if (s === 'done') best = Math.max(best, ++run);
    else if (s === 'rest') continue;
    else if (k !== today) run = 0;
  }
  return best;
}

/**
 * Completion rate between from and to (inclusive), 0–1.
 * Denominator = scheduled days minus rest days (or weekly quota × weeks).
 */
export function completionRate(habit: Habit, days: HabitDays, from: DateKey, to: DateKey): number {
  const start = diffDays(habit.startDate, from) < 0 ? habit.startDate : from;
  if (diffDays(start, to) < 0) return 0;
  if (habit.frequency.type === 'timesPerWeek') {
    const weeks = Math.max(1, Math.ceil((diffDays(start, to) + 1) / 7));
    return Math.min(1, countDoneInRange(days, start, to) / (habit.frequency.count * weeks));
  }
  let scheduled = 0;
  let done = 0;
  for (const k of rangeKeys(start, to)) {
    if (!isScheduledOn({ ...habit, archived: false }, k)) continue;
    const s = days?.[k];
    if (s === 'rest') continue;
    scheduled++;
    if (s === 'done') done++;
  }
  return scheduled === 0 ? 0 : done / scheduled;
}

export interface DaySummary {
  due: number;
  done: number;
  ratio: number;
}

export function daySummary(habits: Habit[], completions: Record<string, HabitDays>, date: DateKey): DaySummary {
  let due = 0;
  let done = 0;
  for (const h of habits) {
    const days = completions[h.id];
    if (!isDueOn(h, days, date)) continue;
    if (days?.[date] === 'rest') continue;
    due++;
    if (days?.[date] === 'done') done++;
  }
  return { due, done, ratio: due === 0 ? 0 : done / due };
}

/** Last `weeks` weeks of cells for a heatmap, Monday-first columns. */
export function heatmap(habit: Habit, days: HabitDays, today: DateKey, weeks = 15) {
  const end = addDays(startOfWeek(today), 6);
  const start = addDays(startOfWeek(today), -7 * (weeks - 1));
  return rangeKeys(start, end).map((date) => ({
    date,
    future: diffDays(today, date) > 0,
    scheduled: isScheduledOn({ ...habit, archived: false }, date) && diffDays(habit.startDate, date) >= 0,
    status: days?.[date],
  }));
}

/** Count of 'done' completions on/after `since` — used by habit-linked goals. */
export function doneCountSince(days: HabitDays, since: DateKey): number {
  if (!days) return 0;
  return Object.entries(days).filter(([k, s]) => s === 'done' && diffDays(since, k) >= 0).length;
}

export function validateHabitInput(input: { name: string; frequency: HabitFrequency }): string | null {
  if (!input.name.trim()) return 'Give your habit a name.';
  if (input.name.trim().length > 60) return 'Keep the name under 60 characters.';
  if (input.frequency.type === 'weekdays' && input.frequency.days.length === 0) return 'Choose at least one day.';
  if (input.frequency.type === 'timesPerWeek' && (input.frequency.count < 1 || input.frequency.count > 7))
    return 'Choose between 1 and 7 times per week.';
  return null;
}
