import type { DateKey } from '@/utilities/dates';

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
  completedAt?: string;
}

export interface ProgressEntry {
  id: string;
  date: DateKey;
  /** Amount added (can be negative to correct a mistake). */
  amount: number;
  note?: string;
}

export type GoalMeasure =
  | { type: 'milestones' }
  | { type: 'numeric'; unit: string; start: number; target: number }
  | { type: 'habit'; habitId: string; targetCount: number };

export interface Goal {
  id: string;
  title: string;
  why?: string;
  color: string;
  horizon: 'short' | 'long';
  measure: GoalMeasure;
  milestones: Milestone[];
  entries: ProgressEntry[];
  startDate: DateKey;
  deadline: DateKey | null;
  completedAt: string | null;
  archived: boolean;
  createdAt: string;
}
