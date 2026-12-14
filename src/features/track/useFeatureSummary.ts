import { useGoals, useHabits, usePlanner } from '@/state';
import { useNow } from '@/hooks/useToday';
import { daySummary } from '@/features/habits/logic';
import { occurrencesOn } from '@/features/planner/logic';
import type { FeatureId } from '@/features/registry/features';

/** One-line live summary for a feature tile in the Track library (real data only). */
export function useFeatureSummaries(): Partial<Record<FeatureId, string>> {
  const { today } = useNow();
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const goals = useGoals((s) => s.goals);
  const events = usePlanner((s) => s.events);
  const h = daySummary(habits, completions, today);
  const activeGoals = goals.filter((g) => !g.archived && !g.completedAt).length;
  const todayEvents = occurrencesOn(events, today).length;
  return {
    habits: habits.length ? `${h.done}/${h.due} today` : 'No habits yet',
    goals: activeGoals ? `${activeGoals} active` : 'No goals yet',
    calendar: todayEvents ? `${todayEvents} today` : 'Nothing today',
  };
}
