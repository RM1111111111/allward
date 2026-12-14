import { formatDuration } from '@/utilities/dates';
import { formatMoney, formatNumber } from '@/utilities/format';
import type { Tracker } from './types';

/** Human-readable value for a tracker (money in cents, duration in minutes). */
export function formatTrackerValue(t: Pick<Tracker, 'type' | 'unit'>, v: number | null, currency: string): string {
  if (v === null) return '–';
  switch (t.type) {
    case 'money': return formatMoney(v / 100, currency);
    case 'duration': return formatDuration(Math.round(v));
    case 'checkbox': return v >= 1 ? (v === 1 ? 'Done' : `${formatNumber(v, 0)} days`) : '–';
    case 'rating': return `${formatNumber(v, 1)}/5`;
    case 'text': return `${formatNumber(v, 0)} note${v === 1 ? '' : 's'}`;
    case 'number': return `${formatNumber(v, v >= 100 ? 0 : 2)}${t.unit ? ` ${t.unit === 'days' && v === 1 ? 'day' : t.unit}` : ''}`;
  }
}

export function goalText(t: Tracker, currency: string): string | null {
  if (!t.goal) return null;
  const v = formatTrackerValue(t.type === 'checkbox' ? { type: 'number', unit: 'days' } : t, t.goal.target, currency);
  return `${t.goal.direction === 'atLeast' ? 'At least' : 'At most'} ${v} a ${t.goal.period}`;
}
