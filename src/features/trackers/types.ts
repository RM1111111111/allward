import type { DateKey } from '@/utilities/dates';

export type TrackerType = 'number' | 'duration' | 'money' | 'checkbox' | 'rating' | 'text';

export const TRACKER_TYPES: { value: TrackerType; label: string; hint: string }[] = [
  { value: 'number', label: 'Number', hint: 'Pages, glasses, steps, kilometres…' },
  { value: 'duration', label: 'Time', hint: 'Minutes spent on something' },
  { value: 'money', label: 'Money', hint: 'Amounts like tips or savings' },
  { value: 'checkbox', label: 'Yes / no', hint: 'Did it or didn’t' },
  { value: 'rating', label: 'Rating', hint: '1–5 scale, e.g. mood or energy' },
  { value: 'text', label: 'Note', hint: 'A short note each day' },
];

/** How several entries on one day combine. */
export type Aggregate = 'sum' | 'average' | 'last';

export interface TrackerGoal {
  target: number;
  period: 'day' | 'week';
  /** atLeast: reach the target; atMost: stay under it (e.g. screen time). */
  direction: 'atLeast' | 'atMost';
}

export interface Tracker {
  id: string;
  createdAt: string;
  name: string;
  color: string;
  type: TrackerType;
  unit?: string;
  aggregate: Aggregate;
  goal: TrackerGoal | null;
  archived: boolean;
}

export interface TrackerEntry {
  id: string;
  createdAt: string;
  trackerId: string;
  date: DateKey;
  /** Numbers in the tracker's unit; money in cents; duration in minutes; checkbox 1; rating 1–5; text null. */
  value: number | null;
  text?: string;
}
