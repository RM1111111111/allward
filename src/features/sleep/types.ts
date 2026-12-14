import type { DateKey } from '@/utilities/dates';

export interface SleepLog {
  id: string;
  createdAt: string;
  /** The morning you woke up. */
  date: DateKey;
  /** Minutes since midnight. */
  bedMin: number;
  wakeMin: number;
  /** 1 (poor) … 5 (great), optional. */
  quality: number | null;
  awakenings?: number | null;
  notes?: string;
}
