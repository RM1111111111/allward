import type { DateKey } from '@/utilities/dates';
import type { TimerState } from '@/utilities/timer';

export type ProjectStatus = 'active' | 'paused' | 'closed';

export interface Project {
  id: string;
  createdAt: string;
  name: string;
  color: string;
  description?: string;
  status: ProjectStatus;
  /** Optional monthly revenue goal, in cents. */
  monthlyRevenueGoalCents: number | null;
}

export type BizKind = 'revenue' | 'expense';

export interface BizEntry {
  id: string;
  createdAt: string;
  projectId: string;
  date: DateKey;
  kind: BizKind;
  amountCents: number;
  note?: string;
}

export interface Milestone {
  id: string;
  createdAt: string;
  projectId: string;
  title: string;
  due: DateKey | null;
  doneAt: string | null;
}

export interface WorkSession {
  id: string;
  createdAt: string;
  projectId: string;
  date: DateKey;
  minutes: number;
  note?: string;
}

export interface ActiveWork {
  projectId: string;
  timer: TimerState;
}
