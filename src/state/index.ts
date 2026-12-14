import { useEffect, useState } from 'react';
import { usePreferences } from './preferences';
import { useHabits } from './habits';
import { useGoals } from './goals';
import { usePlanner } from './planner';

const STORES = [usePreferences, useHabits, useGoals, usePlanner] as const;

/** True once every persisted store has loaded from device storage. */
export function useHydrated(): boolean {
  const [ready, setReady] = useState(() => STORES.every((s) => s.persist.hasHydrated()));
  useEffect(() => {
    if (ready) return;
    const check = () => setReady(STORES.every((s) => s.persist.hasHydrated()));
    const unsubs = STORES.map((s) => s.persist.onFinishHydration(check));
    check();
    return () => unsubs.forEach((u) => u());
  }, [ready]);
  return ready;
}

/** Everything the user has stored, for "Export my data". */
export function exportAllData() {
  const prefs = usePreferences.getState();
  const habits = useHabits.getState();
  const goals = useGoals.getState();
  const planner = usePlanner.getState();
  return {
    app: 'ALLWARD',
    exportedAt: new Date().toISOString(),
    formatVersion: 1,
    profile: prefs.profile,
    preferences: {
      enabledFeatures: prefs.enabledFeatures,
      appearance: prefs.appearance,
      dashboard: prefs.dashboard,
      aiPermissions: prefs.aiPermissions,
      schedule: prefs.schedule,
      notifications: prefs.notifications,
    },
    habits: habits.habits,
    habitCompletions: habits.completions,
    goals: goals.goals,
    calendarEvents: planner.events,
    tasks: planner.tasks,
  };
}

/** Permanently erase all local data on this device. */
export async function eraseAllData() {
  useHabits.getState().resetAll();
  useGoals.getState().resetAll();
  usePlanner.getState().resetAll();
  usePreferences.getState().resetAll();
  await Promise.all(STORES.map((s) => s.persist.clearStorage()));
}

export { usePreferences, useHabits, useGoals, usePlanner };
