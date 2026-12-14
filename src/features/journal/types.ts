import type { DateKey } from '@/utilities/dates';

export interface JournalEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  date: DateKey;
  title?: string;
  body: string;
  /** 1 (awful) … 5 (great), optional. */
  mood: number | null;
  gratitude: string[];
  prompt?: string;
}

export const MOOD_LABELS = ['Awful', 'Low', 'Okay', 'Good', 'Great'];
