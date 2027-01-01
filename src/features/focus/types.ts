import type { DateKey } from '@/utilities/dates';
import type { TimerState } from '@/utilities/timer';

export interface FocusSession {
  id: string;
  createdAt: string;
  date: DateKey;
  /** ISO start time. */
  startedAt: string;
  plannedMin: number;
  actualMin: number;
  /** True when the full planned time was completed. */
  completed: boolean;
  label?: string;
  /** Times the person left ALLWARD during the session (only when "Stay in ALLWARD" was on). */
  leftCount?: number;
  /** Whole minutes away from ALLWARD during the session. */
  awayMin?: number;
}

export interface ActiveFocus {
  phase: 'focus' | 'break';
  timer: TimerState;
  plannedMin: number;
  breakMin: number;
  label?: string;
}

export interface FocusPreset {
  focusMin: number;
  breakMin: number;
}

export const FOCUS_PRESETS: FocusPreset[] = [
  { focusMin: 25, breakMin: 5 },
  { focusMin: 50, breakMin: 10 },
  { focusMin: 90, breakMin: 15 },
];
