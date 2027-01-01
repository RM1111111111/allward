/**
 * ALLWARD AI suggestions on the phone: checked again, described, compared with
 * the calendar, and turned into the same inputs the person's own edits use.
 * Nothing here writes; see services/aiProposals.ts for the one place that adds.
 */
import { cleanProposals, type Proposal } from '../../../supabase/functions/_shared/ai-proposals.ts';
import { occurrencesOn } from '@/features/planner/logic';
import type { CalendarEvent, EventCategory } from '@/features/planner/types';
import type { FeatureId } from '@/features/registry/features';
import type { EventInput, TaskInput } from '@/state/planner';
import type { HabitInput } from '@/state/habits';
import type { GoalInput } from '@/state/goals';
import { formatDayShort, formatDuration, formatTime, type DateKey } from '@/utilities/dates';

export type { Proposal };
export { cleanProposals };

export type ProposalStatus = 'new' | 'added' | 'dismissed';
export type StoredProposal = Proposal & { id: string; status: ProposalStatus };

/** Which feature each kind belongs to. It must be turned on to add the suggestion. */
export const PROPOSAL_FEATURE: Record<Proposal['kind'], FeatureId> = { task: 'calendar', event: 'calendar', habit: 'habits', goal: 'goals' };
export const PROPOSAL_LABEL: Record<Proposal['kind'], string> = { task: 'Task', event: 'Calendar', habit: 'Habit', goal: 'Goal' };

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function proposalTitle(p: Proposal): string {
  return p.kind === 'habit' ? p.name : p.title;
}

/** One line under the title: when, how long, how often. */
export function proposalDetail(p: Proposal): string {
  switch (p.kind) {
    case 'event':
      return `${formatDayShort(p.date)} · ${formatTime(p.start)}–${formatTime(p.end)}`;
    case 'task':
      return [p.date ? formatDayShort(p.date) : 'No date', p.estimateMin ? formatDuration(p.estimateMin) : null, p.priority === 'high' ? 'High priority' : null]
        .filter(Boolean).join(' · ');
    case 'habit': {
      const days = p.days.length === 0 ? 'Every day' : p.days.length === 5 && p.days.every((d) => d >= 1 && d <= 5) ? 'Weekdays' : p.days.map((d) => DAY_NAMES[d]).join(', ');
      return [days, p.reminder !== null ? `reminder ${formatTime(p.reminder)}` : null].filter(Boolean).join(' · ');
    }
    case 'goal':
      return [p.deadline ? `By ${formatDayShort(p.deadline)}` : 'No deadline', p.milestones.length ? `${p.milestones.length} steps` : null].filter(Boolean).join(' · ');
  }
}

/** For an event suggestion: the first existing event it overlaps (travel time included), if any. */
export function proposalClash(p: Proposal, events: CalendarEvent[]): string | null {
  if (p.kind !== 'event') return null;
  for (const o of occurrencesOn(events, p.date)) {
    const start = o.start - o.event.travelBeforeMin;
    const end = o.end + o.event.travelAfterMin;
    if (p.start < end && start < p.end) return o.event.title;
  }
  return null;
}

/** An event suggestion in the past can't be added. */
export function proposalInPast(p: Proposal, today: DateKey, nowMin: number): boolean {
  if (p.kind === 'event') return p.date < today || (p.date === today && p.end <= nowMin);
  if (p.kind === 'task' && p.date) return p.date < today;
  return false;
}

const CATEGORY: Record<string, EventCategory> = {
  school: 'school', study: 'study', training: 'training', match: 'match', gym: 'gym', work: 'work', meal: 'meal', social: 'social', personal: 'personal', other: 'other',
};

export function toEventInput(p: Extract<Proposal, { kind: 'event' }>): EventInput {
  return {
    title: p.title, date: p.date, start: p.start, end: p.end, category: CATEGORY[p.category] ?? 'other', kind: 'flexible',
    recurrence: { type: 'none' }, until: null, travelBeforeMin: 0, travelAfterMin: 0, reminderMin: null, notes: 'Suggested by ALLWARD AI',
  };
}

export function toTaskInput(p: Extract<Proposal, { kind: 'task' }>): TaskInput {
  return { title: p.title, date: p.date, priority: p.priority, goalId: null, estimateMin: p.estimateMin };
}

export function toHabitInput(p: Extract<Proposal, { kind: 'habit' }>, today: DateKey, color: string): HabitInput {
  return {
    name: p.name, color, frequency: p.days.length ? { type: 'weekdays', days: p.days } : { type: 'daily' }, routine: p.routine,
    reminderMin: p.reminder, startDate: today, notes: 'Suggested by ALLWARD AI',
  };
}

export function toGoalInput(p: Extract<Proposal, { kind: 'goal' }>, today: DateKey, color: string): GoalInput {
  return {
    title: p.title, why: p.why ?? undefined, color, horizon: 'short', measure: { type: 'milestones' }, startDate: today, deadline: p.deadline,
    milestones: p.milestones,
  };
}

/** Keeps suggestions the phone accepts, each with an id and "new" status. */
export function storeProposals(raw: unknown, makeId: () => string): StoredProposal[] {
  return cleanProposals(raw).map((p) => ({ ...p, id: makeId(), status: 'new' as const }));
}
