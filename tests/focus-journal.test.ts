import { bestHour, completionRate, focusMinutesBetween, remainingMs } from '@/features/focus/logic';
import { averageMood, isEntryEmpty, journalStreak, PROMPTS, promptFor, searchEntries, wordCount } from '@/features/journal/logic';
import { elapsedMs, formatClock, pauseTimer, resumeTimer, startTimer } from '@/utilities/timer';
import { formatMoney, formatNumber, parseNumber } from '@/utilities/format';
import type { FocusSession } from '@/features/focus/types';
import type { JournalEntry } from '@/features/journal/types';

describe('timer', () => {
  it('pauses and resumes without counting paused time', () => {
    let t = startTimer(0);
    t = pauseTimer(t, 60_000);
    expect(elapsedMs(t, 10 * 60_000)).toBe(60_000);
    t = resumeTimer(t, 10 * 60_000);
    expect(elapsedMs(t, 11 * 60_000)).toBe(120_000);
    expect(pauseTimer(pauseTimer(t, 11 * 60_000), 12 * 60_000).accumulatedMs).toBe(120_000);
  });
  it('formats clocks', () => {
    expect(formatClock(65_000)).toBe('01:05');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });
});

describe('focus', () => {
  const s = (date: string, h: number, actualMin: number, completed = true): FocusSession => ({ id: date + h, createdAt: '', date, startedAt: new Date(2026, 11, Number(date.slice(8)), h).toISOString(), plannedMin: 25, actualMin, completed });
  it('sums minutes and completion rate', () => {
    const list = [s('2026-12-14', 9, 25), s('2026-12-15', 9, 10, false)];
    expect(focusMinutesBetween(list, '2026-12-14', '2026-12-20')).toBe(35);
    expect(completionRate(list)).toBe(0.5);
    expect(completionRate([])).toBeNull();
  });
  it('finds the best hour only with enough data', () => {
    expect(bestHour([s('2026-12-14', 9, 25)])).toBeNull();
    expect(bestHour([s('2026-12-14', 9, 25), s('2026-12-15', 14, 50), s('2026-12-16', 9, 10)])).toBe(14);
  });
  it('never returns negative remaining time', () => {
    expect(remainingMs(25, 30 * 60_000)).toBe(0);
    expect(remainingMs(25, 60_000)).toBe(24 * 60_000);
  });
});

describe('journal', () => {
  const e = (date: string, mood: number | null, body = 'hello world'): JournalEntry => ({ id: date, createdAt: '', updatedAt: '', date, body, mood, gratitude: ['family'] });
  it('rotates prompts by day', () => {
    expect(PROMPTS).toContain(promptFor('2026-12-14'));
    expect(promptFor('2026-12-14')).not.toBe(promptFor('2026-12-15'));
  });
  it('computes streak, mood and search', () => {
    const list = [e('2026-12-13', 4), e('2026-12-14', 2, 'Tough exam today')];
    expect(journalStreak(list, '2026-12-14')).toBe(2);
    expect(averageMood(list, '2026-12-13', '2026-12-14')).toBe(3);
    expect(searchEntries(list, 'exam')).toHaveLength(1);
    expect(searchEntries(list, 'FAMILY')).toHaveLength(2);
  });
  it('counts words and detects empty entries', () => {
    expect(wordCount('  one two  three ')).toBe(3);
    expect(isEntryEmpty({ body: ' ', gratitude: ['', ''], mood: null })).toBe(true);
    expect(isEntryEmpty({ body: '', gratitude: [''], mood: 3 })).toBe(false);
  });
});

describe('formatting', () => {
  it('formats and parses numbers and money', () => {
    expect(formatNumber(1234.56, 1)).toBe('1,234.6');
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney(-12, 'GBP')).toBe('-£12.00');
    expect(formatMoney(1200, 'AUD', true)).toBe('$1,200');
    expect(parseNumber('1,234.50')).toBe(1234.5);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });
});
