import { addDays, rangeKeys, type DateKey } from '@/utilities/dates';
import { average, sum } from '@/utilities/format';
import type { SleepLog } from './types';

/** Duration across midnight. Equal times are treated as invalid (0). */
export function sleepDuration(bedMin: number, wakeMin: number): number {
  return (wakeMin - bedMin + 1440) % 1440;
}

export function logFor(logs: SleepLog[], date: DateKey): SleepLog | undefined {
  return logs.find((l) => l.date === date);
}

export function averageDuration(logs: SleepLog[], from: DateKey, to: DateKey): number | null {
  return average(logs.filter((l) => l.date >= from && l.date <= to).map((l) => sleepDuration(l.bedMin, l.wakeMin)));
}

/** Bedtimes in minutes, shifted so 18:00–17:59 sorts naturally (23:30 < 00:30). */
function shifted(min: number): number {
  return min < 18 * 60 ? min + 1440 : min;
}

/** Typical variation in bedtime (standard deviation, minutes). Needs 3+ nights. */
export function bedtimeVariation(logs: SleepLog[], from: DateKey, to: DateKey): number | null {
  const xs = logs.filter((l) => l.date >= from && l.date <= to).map((l) => shifted(l.bedMin));
  if (xs.length < 3) return null;
  const m = sum(xs) / xs.length;
  return Math.round(Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / xs.length));
}

export function averageBedtime(logs: SleepLog[], from: DateKey, to: DateKey): number | null {
  const xs = logs.filter((l) => l.date >= from && l.date <= to).map((l) => shifted(l.bedMin));
  const a = average(xs);
  return a === null ? null : Math.round(a) % 1440;
}

/** Minutes short of the target over the days logged in the range (never negative). */
export function sleepDebt(logs: SleepLog[], from: DateKey, to: DateKey, targetMin: number): number {
  const inRange = logs.filter((l) => l.date >= from && l.date <= to);
  return Math.max(0, sum(inRange.map((l) => targetMin - sleepDuration(l.bedMin, l.wakeMin))));
}

export function nightsSeries(logs: SleepLog[], today: DateKey, days = 7) {
  return rangeKeys(addDays(today, -(days - 1)), today).map((d) => {
    const l = logFor(logs, d);
    return { date: d, minutes: l ? sleepDuration(l.bedMin, l.wakeMin) : null };
  });
}

export function validateSleep(input: { bedMin: number | null; wakeMin: number | null }): string | null {
  if (input.bedMin === null || input.wakeMin === null) return 'Enter both bedtime and wake time (e.g. 22:45 and 07:00).';
  const d = sleepDuration(input.bedMin, input.wakeMin);
  if (d === 0) return 'Bedtime and wake time can’t be the same.';
  if (d > 16 * 60) return 'That’s over 16 hours — check the times (use 24-hour time).';
  return null;
}

export function averageWake(logs: SleepLog[], from: DateKey, to: DateKey): number | null {
  const a = average(logs.filter((l) => l.date >= from && l.date <= to).map((l) => l.wakeMin));
  return a === null ? null : Math.round(a);
}
