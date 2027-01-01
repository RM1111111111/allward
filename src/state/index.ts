import { useEffect, useState } from 'react';
import { usePreferences } from './preferences';
import { useHabits } from './habits';
import { useGoals } from './goals';
import { usePlanner } from './planner';
import { useStudy } from './study';
import { useFocus } from './focus';
import { useJournal } from './journal';
import { useGym } from './gym';
import { useSleep } from './sleep';
import { useRecovery } from './recovery';
import { useSports } from './sports';
import { useNutrition } from './nutrition';
import { useFinances } from './finances';
import { useBusiness } from './business';
import { useTrackers } from './trackers';
import { useChallenges } from './challenges';
import { useTemplates } from './templates';
import { usePhotos } from './photos';
import { useCloud } from './cloud';
import { useSession } from './session';
import { useAi } from './ai';
import { useHealth } from './health';
import { useFocusLock } from './focusLock';
import { useEducation } from './education';
import { useAppLock } from './appLock';

/**
 * Feature stores added after Phase 1. Each persists under its own key and has
 * resetAll(); export and erase cover them automatically.
 */
const FEATURE_STORES = {
  study: useStudy,
  focus: useFocus,
  journal: useJournal,
  gym: useGym,
  sleep: useSleep,
  recovery: useRecovery,
  sports: useSports,
  nutrition: useNutrition,
  finances: useFinances,
  business: useBusiness,
  trackers: useTrackers,
  challenges: useChallenges,
  templates: useTemplates,
  photos: usePhotos,
};

type AnyStore = {
  persist: {
    hasHydrated: () => boolean;
    onFinishHydration: (fn: () => void) => () => void;
    clearStorage: () => void | Promise<void>;
    rehydrate: () => Promise<void> | void;
    getOptions: () => { name?: string };
  };
  getState: () => object;
  subscribe: (listener: () => void) => () => void;
};

/** Every store whose data the user created (each persists under its own key). */
const DATA_STORES: AnyStore[] = [usePreferences, useHabits, useGoals, usePlanner, ...Object.values(FEATURE_STORES)];
/** Device-only stores: loaded and erased with the rest, but never backed up. */
const STORES: AnyStore[] = [...DATA_STORES, useCloud, useAi, useHealth, useFocusLock, useEducation, useAppLock];

/** The data store saved under a storage key (e.g. 'allward.gym'), for backup and restore. */
export function storeForKey(key: string): AnyStore | undefined {
  return DATA_STORES.find((s) => s.persist.getOptions().name === key);
}

/** Calls `listener` whenever any of the user's data changes. Returns an unsubscribe function. */
export function subscribeToDataChanges(listener: () => void): () => void {
  const unsubs = DATA_STORES.map((s) => s.subscribe(listener));
  return () => unsubs.forEach((u) => u());
}

/** A store's data without its action functions. */
function dataOf(state: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(state).filter(([, v]) => typeof v !== 'function'));
}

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
    features: Object.fromEntries(Object.entries(FEATURE_STORES).filter(([k]) => k !== 'photos').map(([k, store]) => [k, dataOf(store.getState())])),
    // Images themselves are not put in the export file (size and privacy); only their details are.
    progressPhotos: usePhotos.getState().photos.map(({ file: _file, ...meta }) => meta),
    // ALLWARD AI chat (kept on this phone only).
    aiChat: useAi.getState().messages.map(({ role, text, at, proposals }) => ({ role, text, at, ...(proposals ? { suggestions: proposals } : {}) })),
    aiWeeklyReviews: useAi.getState().reviews,
    // Read from Apple Health / Health Connect (kept on this phone only).
    phoneHealth: (() => {
      const h = useHealth.getState();
      return { source: h.platform, lastSyncAt: h.lastSyncAt, nights: h.nights, days: h.days, workouts: h.workouts, nutrition: h.nutrition };
    })(),
    // Phone-lock settings for focus and study (kept on this phone only).
    phoneLock: useFocusLock.getState().settings,
    journalLock: useAppLock.getState().journalLocked,
    // AI Study Tools (kept on this phone only). Document files themselves aren't in the export; their details are.
    studyTools: (() => {
      const e = useEducation.getState();
      return { materials: e.materials.map(({ file: _file, ...m }) => m), generated: e.generated, quizAttempts: e.attempts, examAnswers: e.examAnswers };
    })(),
  };
}

/** Permanently erase all local data on this device. */
export async function eraseAllData() {
  useHabits.getState().resetAll();
  useGoals.getState().resetAll();
  usePlanner.getState().resetAll();
  usePreferences.getState().resetAll();
  Object.values(FEATURE_STORES).forEach((store) => store.getState().resetAll());
  useCloud.getState().resetAll();
  useAi.getState().resetAll();
  useHealth.getState().resetAll();
  useFocusLock.getState().resetAll();
  useEducation.getState().resetAll();
  useAppLock.getState().resetAll();
  await Promise.all(STORES.map((s) => s.persist.clearStorage()));
}

export { useAi, useHealth, useFocusLock, useEducation, useAppLock, useCloud, useSession, usePreferences, useHabits, useGoals, usePlanner, useStudy, useFocus, useJournal, useGym, useSleep, useRecovery, useSports, useNutrition, useFinances, useBusiness, useTrackers, useChallenges, useTemplates, usePhotos };
