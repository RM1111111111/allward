import type { DateKey } from '@/utilities/dates';

export type EventCategory = 'school' | 'study' | 'training' | 'match' | 'gym' | 'work' | 'meal' | 'social' | 'personal' | 'other';

export type Recurrence =
  | { type: 'none' }
  | { type: 'daily' }
  | { type: 'weekly'; days: number[] }; // 0=Sun … 6=Sat

export interface CalendarEvent {
  id: string;
  title: string;
  /** First (or only) occurrence. */
  date: DateKey;
  /** Minutes since midnight. end > start (same-day events). */
  start: number;
  end: number;
  category: EventCategory;
  /** Fixed commitments can't move; flexible ones may be rescheduled by the planner. */
  kind: 'fixed' | 'flexible';
  recurrence: Recurrence;
  /** Last date of a recurring series (inclusive). */
  until: DateKey | null;
  travelBeforeMin: number;
  travelAfterMin: number;
  /** Notify this many minutes before the start (before leaving, if travel time is set). null/absent = no reminder. */
  reminderMin?: number | null;
  notes?: string;
  createdAt: string;
}

export interface Occurrence {
  event: CalendarEvent;
  date: DateKey;
  start: number;
  end: number;
}

export interface Task {
  id: string;
  title: string;
  date: DateKey | null;
  done: boolean;
  priority: 'low' | 'normal' | 'high';
  goalId: string | null;
  estimateMin: number | null;
  createdAt: string;
  completedAt: string | null;
}

export interface SchedulePrefs {
  /** Bedtime and wake-up, minutes since midnight. */
  sleepStart: number;
  wake: number;
  /** Smallest gap worth calling "free time". */
  minSlotMin: number;
  /** Protected daily personal time the scheduler must leave free (used from Phase 5). */
  protectedFreeMin: number;
  /** Optional fixed meal windows treated as busy. */
  meals: { label: string; start: number; end: number }[];
}

export const CATEGORY_META: Record<EventCategory, { label: string; color: string }> = {
  school: { label: 'School / Uni', color: '#4DA3FF' },
  study: { label: 'Study', color: '#A78BFA' },
  training: { label: 'Training', color: '#39F58B' },
  match: { label: 'Match / Game', color: '#34D399' },
  gym: { label: 'Gym', color: '#2DD4BF' },
  work: { label: 'Work', color: '#FFB547' },
  meal: { label: 'Meal', color: '#FB923C' },
  social: { label: 'Social', color: '#F472B6' },
  personal: { label: 'Personal', color: '#94A3B8' },
  other: { label: 'Other', color: '#8E9591' },
};
