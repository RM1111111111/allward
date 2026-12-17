import type { DateKey } from '@/utilities/dates';

export type HabitFrequency =
  | { type: 'daily' }
  | { type: 'weekdays'; days: number[] } // 0=Sun … 6=Sat
  | { type: 'timesPerWeek'; count: number };

export type Routine = 'morning' | 'afternoon' | 'evening' | 'anytime';

export interface Habit {
  id: string;
  name: string;
  color: string;
  frequency: HabitFrequency;
  routine: Routine;
  /** Reminder time in minutes since midnight, delivered as a phone notification on days the habit is due. */
  reminderMin: number | null;
  startDate: DateKey;
  archived: boolean;
  createdAt: string;
  notes?: string;
}

/** 'done' counts toward progress. 'rest' is a planned rest day: it does not count, but never breaks a streak. */
export type CompletionStatus = 'done' | 'rest';

/** habitId → dateKey → status. A missing key means "not done". */
export type CompletionMap = Record<string, Record<DateKey, CompletionStatus>>;
