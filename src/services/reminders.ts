/**
 * Keeps the phone's scheduled notifications in step with the app's data.
 *
 * Whenever data or settings change (debounced), the app opens, or the day
 * rolls over, the plan is rebuilt with planReminders(). If anything the phone
 * would show has changed, every ALLWARD notification is cancelled and the new
 * plan is scheduled. Nothing here talks to a server.
 */
import { AppState } from 'react-native';
import { planFingerprint, planReminders, type PlannedReminder, type ReminderInputs } from '@/features/reminders/logic';
import {
  subscribeToDataChanges, useFinances, useFocus, useGoals, useGym, useHabits, usePlanner, usePreferences, useSports, useStudy,
} from '@/state';
import { cancelAll, getPermission, NOTIFICATIONS_SUPPORTED, replaceScheduled, requestPermission } from './notifier';

const DEBOUNCE_MS = 1500;
/** Re-plan at least this often while the app is open (day roll-over, timers). */
const REFRESH_MS = 15 * 60_000;

export function currentReminderInputs(now: Date = new Date()): ReminderInputs {
  const prefs = usePreferences.getState();
  const habits = useHabits.getState();
  const planner = usePlanner.getState();
  const study = useStudy.getState();
  const gym = useGym.getState();
  const finances = useFinances.getState();
  return {
    now,
    prefs: prefs.notifications,
    enabledFeatures: prefs.enabledFeatures,
    sleepStart: prefs.schedule.sleepStart,
    habits: habits.habits,
    completions: habits.completions,
    events: planner.events,
    tasks: planner.tasks,
    goals: useGoals.getState().goals,
    assessments: study.assessments,
    subjects: study.subjects,
    fixtures: useSports.getState().fixtures,
    workoutDates: gym.workouts.map((w) => w.date),
    activeWorkoutId: gym.workouts.find((w) => w.endedAt === null)?.id ?? null,
    recurring: finances.recurring,
    focus: useFocus.getState().active,
    restEndsAt: gym.restEndsAt,
  };
}

export function currentPlan(now: Date = new Date()): PlannedReminder[] {
  if (!usePreferences.getState().onboardingComplete) return [];
  return planReminders(currentReminderInputs(now));
}

let lastFingerprint: string | null = null;
let running: Promise<number> | null = null;
let again = false;

/** Rebuilds the plan and updates the phone if it changed. Returns how many are scheduled (0 on web). */
export async function syncReminders(force = false): Promise<number> {
  if (!NOTIFICATIONS_SUPPORTED) return 0;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      const granted = (await getPermission()) === 'granted';
      const plan = granted ? currentPlan() : [];
      const fp = `${granted}\n${planFingerprint(plan)}`;
      if (!force && fp === lastFingerprint) return plan.length;
      const n = granted ? await replaceScheduled(plan) : (await cancelAll(), 0);
      lastFingerprint = fp;
      return n;
    } catch {
      lastFingerprint = null;
      return 0;
    } finally {
      running = null;
      if (again) {
        again = false;
        void syncReminders();
      }
    }
  })();
  return running;
}

/** Starts keeping reminders up to date. Returns a stop function. */
export function startReminders(): () => void {
  if (!NOTIFICATIONS_SUPPORTED) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void syncReminders(); }, DEBOUNCE_MS);
  };
  const unsubData = subscribeToDataChanges(schedule);
  const appState = AppState.addEventListener('change', (s) => { if (s === 'active') void syncReminders(); });
  const interval = setInterval(() => void syncReminders(), REFRESH_MS);
  void syncReminders(true);
  return () => {
    if (timer) clearTimeout(timer);
    unsubData();
    appState.remove();
    clearInterval(interval);
  };
}

/**
 * Called when the person sets up a reminder. Asks the phone for permission the
 * first time (in context, so the prompt makes sense), then re-plans.
 */
export async function ensureNotificationPermission(): Promise<void> {
  if (!NOTIFICATIONS_SUPPORTED) return;
  try {
    if ((await getPermission()) === 'undetermined') await requestPermission();
    await syncReminders(true);
  } catch {
    // The settings screen shows the permission state and how to fix it.
  }
}
