import { useBusiness, useFinances, useFocus, useGoals, useGym, useHabits, useJournal, useNutrition, usePlanner, useRecovery, useSleep, useSports, useStudy, useTrackers, useChallenges, useTemplates } from '@/state';
import { workoutsBetween } from '@/features/gym/logic';
import { logFor, sleepDuration } from '@/features/sleep/logic';
import { checkInFor, readinessFor } from '@/features/recovery/logic';
import { loadBetween, upcomingFixtures } from '@/features/sports/logic';
import { totals } from '@/features/finances/logic';
import { projectTotals } from '@/features/business/logic';
import { useNow } from '@/hooks/useToday';
import { daySummary } from '@/features/habits/logic';
import { occurrencesOn } from '@/features/planner/logic';
import { minutesOn, upcomingAssessments } from '@/features/study/logic';
import { focusMinutesOn } from '@/features/focus/logic';
import { journalStreak } from '@/features/journal/logic';
import { dayValue } from '@/features/trackers/logic';
import { challengeStatus, dayNumber } from '@/features/challenges/logic';
import type { FeatureId } from '@/features/registry/features';
import { addDays, endOfMonth, formatDuration, startOfMonth, startOfWeek } from '@/utilities/dates';
import { formatMoney, formatNumber } from '@/utilities/format';
import { useSleepLogs } from '@/hooks/useSleepLogs';
import { useNutritionDays } from '@/hooks/useNutritionDays';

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
  const workouts = useGym((s) => s.workouts);
  const sleepLogs = useSleepLogs();
  const sleepTarget = useSleep((s) => s.targetMin);
  const checkIns = useRecovery((s) => s.checkIns);
  const activeInjuries = useRecovery((s) => s.injuries.filter((i) => i.status !== 'resolved').length);
  const sportSessions = useSports((s) => s.sessions);
  const fixtures = useSports((s) => s.fixtures);
  const foodLogs = useNutrition((s) => s.logs);
  const nutritionDays = useNutritionDays();
  const txs = useFinances((s) => s.transactions);
  const currency = useFinances((s) => s.currency);
  const bizEntries = useBusiness((s) => s.entries);
  const projectCount = useBusiness((s) => s.projects.length);
  const bizActive = useBusiness((s) => s.active);
  const trackers = useTrackers((s) => s.trackers);
  const trackerEntries = useTrackers((s) => s.entries);
  const challenges = useChallenges((s) => s.challenges);
  const savedTemplates = useTemplates((s) => s.saved.length);

  const h = daySummary(habits, completions, today);
  const activeGoals = goals.filter((g) => !g.archived && !g.completedAt).length;
  const todayEvents = occurrencesOn(events, today).length;
  const studyToday = minutesOn(study, today);
  const due = upcomingAssessments(assessments, today).length;
  const focusToday = focusMinutesOn(focus, today);
  const jStreak = journalStreak(journal, today);
  const ws = startOfWeek(today);
  const gymWeek = workoutsBetween(workouts, ws, addDays(ws, 6)).length;
  const gymActive = workouts.some((w) => w.endedAt === null);
  const lastNight = logFor(sleepLogs, today);
  const check = checkInFor(checkIns, today);
  const sportLoad = loadBetween(sportSessions, ws, addDays(ws, 6));
  const nextFixture = upcomingFixtures(fixtures, today)[0];
  const food = nutritionDays.day(today);
  const money = totals(txs, startOfMonth(today), endOfMonth(today));
  const biz = projectTotals(bizEntries, undefined, startOfMonth(today), endOfMonth(today));

  const liveTrackers = trackers.filter((t) => !t.archived);
  const trackersToday = liveTrackers.filter((t) => dayValue(t, trackerEntries, today) !== null).length;
  const runningChallenges = challenges.filter((c) => challengeStatus(c, today) === 'active');
  const firstChallenge = runningChallenges[0];

  return {
    customTrackers: liveTrackers.length ? `${trackersToday}/${liveTrackers.length} logged today` : 'No trackers yet',
    challenges: firstChallenge ? `Day ${dayNumber(firstChallenge, today)} of ${firstChallenge.durationDays}${runningChallenges.length > 1 ? ` · +${runningChallenges.length - 1}` : ''}` : challenges.length ? 'None running' : 'No challenges yet',
    templates: savedTemplates ? `${savedTemplates} saved · ready-made too` : 'Ready-made routines and plans',
    analytics: 'Weekly and monthly report',
    habits: habits.length ? `${h.done}/${h.due} today` : 'No habits yet',
    goals: activeGoals ? `${activeGoals} active` : 'No goals yet',
    calendar: todayEvents ? `${todayEvents} today` : 'Nothing today',
    study: studyActive ? 'Timer running' : studyToday ? `${formatDuration(studyToday)} today` : due ? `${due} upcoming` : 'Nothing logged today',
    focus: focusActive ? (focusActive.phase === 'break' ? 'On a break' : 'Session running') : focusToday ? `${formatDuration(focusToday)} today` : 'Ready to focus',
    gym: gymActive ? 'Workout in progress' : gymWeek ? `${gymWeek} this week` : workouts.length ? 'None this week' : 'No workouts yet',
    sleep: lastNight ? `${formatDuration(sleepDuration(lastNight.bedMin, lastNight.wakeMin))} last night` : sleepLogs.length ? 'Last night not logged' : 'No sleep logged',
    recovery: check ? `Readiness ${readinessFor(check, sleepLogs, sleepTarget)}${activeInjuries ? ` · ${activeInjuries} injur${activeInjuries === 1 ? 'y' : 'ies'}` : ''}` : activeInjuries ? `${activeInjuries} active injur${activeInjuries === 1 ? 'y' : 'ies'}` : 'Not checked in today',
    sports: nextFixture && nextFixture.date === today ? `Game today vs ${nextFixture.opponent}` : sportLoad ? `${sportLoad} AU this week` : sportSessions.length ? 'No sessions this week' : 'No sessions yet',
    nutrition: food.foodFrom ? `${formatNumber(food.calories, 0)} kcal today` : foodLogs.length ? 'Nothing logged today' : 'No meals logged',
    finances: money.count ? `${formatMoney(money.expense / 100, currency, true)} spent this month` : txs.length ? 'Nothing this month' : 'No transactions yet',
    business: bizActive ? 'Timer running' : projectCount ? `${formatMoney(biz.profit / 100, currency, true)} profit this month` : 'No projects yet',
    journal: journal.some((e) => e.date === today) ? `Written today${jStreak > 1 ? ` · ${jStreak}-day streak` : ''}` : journal.length ? 'Not written today' : 'No entries yet',
  };
}
