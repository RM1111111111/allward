/**
 * Date helpers. ALLWARD stores calendar days as local "date keys" (YYYY-MM-DD)
 * and times of day as minutes since midnight. This avoids time-zone drift for
 * things like "did I complete this habit on Tuesday?".
 */
export type DateKey = string; // 'YYYY-MM-DD'

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = fromDateKey(key);
  return toDateKey(d) === key;
}

export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

function utcMs(key: DateKey): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from a to b (b - a). Uses calendar dates, so DST cannot skew it. */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((utcMs(b) - utcMs(a)) / 86400000);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(key: DateKey): number {
  return fromDateKey(key).getDay();
}

/** Monday-based start of week containing key. */
export function startOfWeek(key: DateKey): DateKey {
  const wd = weekday(key);
  const offset = wd === 0 ? -6 : 1 - wd;
  return addDays(key, offset);
}

export function weekDays(key: DateKey): DateKey[] {
  const start = startOfWeek(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function rangeKeys(from: DateKey, to: DateKey): DateKey[] {
  const n = diffDays(from, to);
  if (n < 0) return [];
  return Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatDayLong(key: DateKey): string {
  const d = fromDateKey(key);
  return `${WEEKDAY_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

export function formatDayShort(key: DateKey): string {
  const d = fromDateKey(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function formatMonthYear(key: DateKey): string {
  const d = fromDateKey(key);
  return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function dayOfMonth(key: DateKey): number {
  return fromDateKey(key).getDate();
}

/** Minutes since midnight → "16:30" */
export function formatTime(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** "16:30" → 990; returns null if invalid. Accepts "24:00" as end of day. */
export function parseTime(s: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (mm > 59) return null;
  if (h === 24 && mm === 0) return 1440;
  if (h > 23) return null;
  return h * 60 + mm;
}

/** 200 → "3h 20m" */
export function formatDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  if (r === 0) return `${h}h`;
  return `${h}h ${r}m`;
}

export function nowMinutes(now: Date = new Date()): number {
  return now.getHours() * 60 + now.getMinutes();
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Good evening';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** First day of the month containing key. */
export function startOfMonth(key: DateKey): DateKey {
  return key.slice(0, 8) + '01';
}

/** Last day of the month containing key. */
export function endOfMonth(key: DateKey): DateKey {
  const d = fromDateKey(startOfMonth(key));
  return toDateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Same day n months later, clamped to the month's length (31 Jan + 1 → 28/29 Feb). */
export function addMonths(key: DateKey, n: number): DateKey {
  const d = fromDateKey(key);
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return toDateKey(target);
}

/** "Dec" */
export function formatMonthShort(key: DateKey): string {
  return MONTHS[fromDateKey(key).getMonth()];
}
