import { addDays, diffDays, rangeKeys, type DateKey } from '@/utilities/dates';
import { average } from '@/utilities/format';
import { dayStreak } from '@/features/study/logic';
import type { JournalEntry } from './types';

export const PROMPTS = [
  'What went well today, and why?',
  'What is one thing you learned today?',
  'What drained your energy today? What gave you energy?',
  'What are you looking forward to tomorrow?',
  'Describe a moment today you want to remember.',
  'What would make tomorrow 1% better?',
  'What is something you’re proud of this week?',
  'What’s been on your mind lately?',
  'Who made a difference to your day?',
  'What did you avoid today, and what’s one small step toward it?',
  'How did you look after yourself today?',
  'What challenged you today and how did you respond?',
  'If today had a title, what would it be?',
  'What are three things you’re grateful for right now?',
  'What’s a goal you’re working toward, and how did today move it forward?',
  'What would you tell yourself from a year ago?',
  'What made you laugh or smile today?',
  'What do you need more of this week? Less of?',
  'Where did you spend most of your time today? Was it worth it?',
  'What is one thing you can let go of?',
];

/** Same prompt all day, different each day. */
export function promptFor(date: DateKey): string {
  const n = Math.abs(diffDays('2024-01-01', date));
  return PROMPTS[n % PROMPTS.length];
}

export function nextPrompt(current: string | undefined): string {
  const i = current ? PROMPTS.indexOf(current) : -1;
  return PROMPTS[(i + 1) % PROMPTS.length];
}

export function wordCount(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export function journalStreak(entries: JournalEntry[], today: DateKey): number {
  return dayStreak(new Set(entries.map((e) => e.date)), today);
}

export function averageMood(entries: JournalEntry[], from: DateKey, to: DateKey): number | null {
  return average(entries.filter((e) => e.date >= from && e.date <= to && e.mood !== null).map((e) => e.mood as number));
}

/** Mood per day for the last `days` days (null when no mood recorded). */
export function moodSeries(entries: JournalEntry[], today: DateKey, days = 7): { date: DateKey; mood: number | null }[] {
  return rangeKeys(addDays(today, -(days - 1)), today).map((d) => ({ date: d, mood: averageMood(entries, d, d) }));
}

export function searchEntries(entries: JournalEntry[], q: string): JournalEntry[] {
  const s = q.trim().toLowerCase();
  if (!s) return entries;
  return entries.filter((e) => [e.title ?? '', e.body, ...e.gratitude].some((t) => t.toLowerCase().includes(s)));
}

export function isEntryEmpty(e: { title?: string; body: string; gratitude: string[]; mood: number | null }): boolean {
  return !e.body.trim() && !(e.title ?? '').trim() && e.gratitude.every((g) => !g.trim()) && e.mood === null;
}
