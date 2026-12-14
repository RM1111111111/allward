import { useFocus, useGoals, useHabits, useJournal, usePlanner, useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { daySummary } from '@/features/habits/logic';
import { occurrencesOn } from '@/features/planner/logic';
import { minutesOn, upcomingAssessments } from '@/features/study/logic';
import { focusMinutesOn } from '@/features/focus/logic';
import { journalStreak } from '@/features/journal/logic';
import type { FeatureId } from '@/features/registry/features';
import { formatDuration } from '@/utilities/dates';

/** One-line live summary for a feature tile in the Track library (real data only). */
export function useFeatureSummaries(): Partial<Record<FeatureId, string>> {
  const { today } = useNow();
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const goals = useGoals((s) => s.goals);
  const events = usePlanner((s) => s.events);
  const study = useStudy((s) => s.sessions);
  const assessments = useStudy((s) => s.assessments);
  const studyActive = useStudy((s) => s.active);
  const focus = useFocus((s) => s.sessions);
  const focusActive = useFocus((s) => s.active);
  const journal = useJournal((s) => s.entries);

  const h = daySummary(habits, completions, today);
  const activeGoals = goals.filter((g) => !g.archived && !g.completedAt).length;
  const todayEvents = occurrencesOn(events, today).length;
  const studyToday = minutesOn(study, today);
  const due = upcomingAssessments(assessments, today).length;
  const focusToday = focusMinutesOn(focus, today);
  const jStreak = journalStreak(journal, today);

  return {
    habits: habits.length ? `${h.done}/${h.due} today` : 'No habits yet',
    goals: activeGoals ? `${activeGoals} active` : 'No goals yet',
    calendar: todayEvents ? `${todayEvents} today` : 'Nothing today',
    study: studyActive ? 'Timer running' : studyToday ? `${formatDuration(studyToday)} today` : due ? `${due} upcoming` : 'Nothing logged today',
    focus: focusActive ? (focusActive.phase === 'break' ? 'On a break' : 'Session running') : focusToday ? `${formatDuration(focusToday)} today` : 'Ready to focus',
    journal: journal.some((e) => e.date === today) ? `Written today${jStreak > 1 ? ` · ${jStreak}-day streak` : ''}` : journal.length ? 'Not written today' : 'No entries yet',
  };
}
