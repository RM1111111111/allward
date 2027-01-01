/**
 * The only place an ALLWARD AI suggestion becomes a real record: when the
 * person taps "Add". It goes through the same store actions as their own edits,
 * and only into a feature they have turned on.
 */
import { PROPOSAL_FEATURE, proposalInPast, toEventInput, toGoalInput, toHabitInput, toTaskInput, type StoredProposal } from '@/features/ai/proposals';
import { useAi, useGoals, useHabits, usePlanner, usePreferences } from '@/state';
import { TRACKER_COLORS } from '@/theme/tokens';
import { nowMinutes, todayKey } from '@/utilities/dates';

export type AddResult = { ok: true; route: string } | { ok: false; reason: 'feature_off' | 'in_past' | 'gone' };

export function addProposal(messageId: string, proposalId: string, now: Date = new Date()): AddResult {
  const message = useAi.getState().messages.find((m) => m.id === messageId);
  const p = message?.proposals?.find((x) => x.id === proposalId);
  if (!p || p.status !== 'new') return { ok: false, reason: 'gone' };
  if (!usePreferences.getState().enabledFeatures.includes(PROPOSAL_FEATURE[p.kind])) return { ok: false, reason: 'feature_off' };
  const today = todayKey(now);
  if (proposalInPast(p, today, nowMinutes(now))) return { ok: false, reason: 'in_past' };

  let route: string;
  switch (p.kind) {
    case 'event': {
      const e = usePlanner.getState().addEvent(toEventInput(p));
      route = `/planner/event?id=${e.id}`;
      break;
    }
    case 'task':
    {
      const t = usePlanner.getState().addTask(toTaskInput(p));
      route = `/planner/task?id=${t.id}`;
      break;
    }
    case 'habit': {
      const color = TRACKER_COLORS[useHabits.getState().habits.length % TRACKER_COLORS.length];
      const h = useHabits.getState().addHabit(toHabitInput(p, today, color));
      route = `/habits/${h.id}`;
      break;
    }
    case 'goal': {
      const color = TRACKER_COLORS[(useGoals.getState().goals.length + 3) % TRACKER_COLORS.length];
      const g = useGoals.getState().addGoal(toGoalInput(p, today, color));
      route = `/goals/${g.id}`;
      break;
    }
  }
  setStatus(messageId, proposalId, 'added');
  return { ok: true, route };
}

export function dismissProposal(messageId: string, proposalId: string) {
  setStatus(messageId, proposalId, 'dismissed');
}

function setStatus(messageId: string, proposalId: string, status: StoredProposal['status']) {
  const message = useAi.getState().messages.find((m) => m.id === messageId);
  if (!message?.proposals) return;
  useAi.getState().patch(messageId, { proposals: message.proposals.map((x) => (x.id === proposalId ? { ...x, status } : x)) });
}
