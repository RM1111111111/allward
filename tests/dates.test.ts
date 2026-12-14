import { addDays, diffDays, formatDuration, isValidDateKey, parseTime, startOfWeek, weekDays, formatTime } from '@/utilities/dates';

describe('dates', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
  it('diffs calendar days independent of DST', () => {
    expect(diffDays('2026-04-04', '2026-04-06')).toBe(2); // AU DST ends early April
    expect(diffDays('2026-10-03', '2026-10-05')).toBe(2); // AU DST starts early October
    expect(diffDays('2026-01-10', '2026-01-01')).toBe(-9);
  });
  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(startOfWeek('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekDays('2026-12-17')).toHaveLength(7);
  });
  it('parses and formats times', () => {
    expect(parseTime('16:30')).toBe(990);
    expect(parseTime('7:05')).toBe(425);
    expect(parseTime('24:00')).toBe(1440);
    expect(parseTime('25:00')).toBeNull();
    expect(parseTime('12:60')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(formatTime(990)).toBe('16:30');
    expect(formatDuration(200)).toBe('3h 20m');
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(120)).toBe('2h');
  });
  it('validates date keys', () => {
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2028-02-29')).toBe(true);
    expect(isValidDateKey('2026-1-1')).toBe(false);
  });
});
