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
  /**
   * Only on nights read from Apple Health / Health Connect. These are never
   * saved in the Sleep store: they are shown alongside the user's own logs.
   */
  source?: 'apple_health' | 'health_connect';
  /** Time actually asleep, when the phone recorded it. */
  asleepMin?: number;
}
