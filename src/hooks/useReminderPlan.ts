import { useMemo } from 'react';
import { planReminders, type PlannedReminder } from '@/features/reminders/logic';
import { currentReminderInputs } from '@/services/reminders';
import {
  useFinances, useFocus, useGoals, useGym, useHabits, usePlanner, usePreferences, useSports, useStudy,
} from '@/state';
import { useNow } from './useToday';

/** The reminders ALLWARD would schedule right now (recomputed when any input changes). */
export function useReminderPlan(): PlannedReminder[] {
  const { date } = useNow();
  // Subscribe to every store the plan reads, so the list stays live.
  const deps = [
    usePreferences((s) => s.notifications), usePreferences((s) => s.enabledFeatures), usePreferences((s) => s.schedule),
    useHabits((s) => s.habits), useHabits((s) => s.completions), usePlanner((s) => s.events), usePlanner((s) => s.tasks),
    useGoals((s) => s.goals), useStudy((s) => s.assessments), useSports((s) => s.fixtures), useGym((s) => s.workouts),
    useGym((s) => s.restEndsAt), useFinances((s) => s.recurring), useFocus((s) => s.active),
  ];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => planReminders(currentReminderInputs(date)), [date, ...deps]);
}
