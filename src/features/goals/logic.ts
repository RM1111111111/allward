/**
 * Goal progress is always DERIVED from underlying records — milestones,
 * progress entries, or linked habit completions — never stored as a counter.
 * Repeating, editing or deleting a record therefore can't double-count.
 */
import { diffDays, type DateKey } from '@/utilities/dates';
import { doneCountSince, type HabitDays } from '@/features/habits/logic';
import type { Goal, GoalMeasure } from './types';

export interface GoalProgress {
  current: number;
  target: number;
  ratio: number; // 0–1
  label: string; // e.g. "3 / 5 milestones"
}

export function goalProgress(goal: Goal, habitDays?: HabitDays): GoalProgress {
  const m = goal.measure;
  switch (m.type) {
    case 'milestones': {
      const target = goal.milestones.length;
      const current = goal.milestones.filter((x) => x.done).length;
      return { current, target, ratio: target ? current / target : 0, label: target ? `${current} / ${target} milestones` : 'No milestones yet' };
    }
    case 'numeric': {
      const current = m.start + goal.entries.reduce((s, e) => s + e.amount, 0);
      const span = m.target - m.start;
      const ratio = span === 0 ? (current >= m.target ? 1 : 0) : (current - m.start) / span;
      return { current, target: m.target, ratio: clamp01(ratio), label: `${fmt(current)} / ${fmt(m.target)} ${m.unit}`.trim() };
    }
    case 'habit': {
      const current = doneCountSince(habitDays, goal.startDate);
      return { current, target: m.targetCount, ratio: clamp01(current / Math.max(1, m.targetCount)), label: `${current} / ${m.targetCount} completions` };
    }
  }
}

export function daysLeft(goal: Goal, today: DateKey): number | null {
  return goal.deadline ? diffDays(today, goal.deadline) : null;
}

export function deadlineLabel(goal: Goal, today: DateKey): string | null {
  const d = daysLeft(goal, today);
  if (d === null) return null;
  if (d < 0) return `${-d} day${d === -1 ? '' : 's'} overdue`;
  if (d === 0) return 'Due today';
  return `${d} day${d === 1 ? '' : 's'} left`;
}

export function validateGoalInput(input: { title: string; measure: GoalMeasure; deadline: DateKey | null; startDate: DateKey }): string | null {
  if (!input.title.trim()) return 'Give your goal a title.';
  if (input.title.trim().length > 80) return 'Keep the title under 80 characters.';
  const m = input.measure;
  if (m.type === 'numeric') {
    if (!Number.isFinite(m.start) || !Number.isFinite(m.target)) return 'Enter valid numbers for start and target.';
    if (m.start === m.target) return 'Target must be different from the starting value.';
  }
  if (m.type === 'habit') {
    if (!m.habitId) return 'Choose a habit to link.';
    if (!Number.isInteger(m.targetCount) || m.targetCount < 1) return 'Target completions must be a whole number above 0.';
  }
  if (input.deadline && diffDays(input.startDate, input.deadline) < 0) return 'The deadline must be after the start date.';
  return null;
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
}
function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
