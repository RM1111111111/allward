import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { DEFAULT_LOCK, recordLeave, recordReturn, type Absence, type LockSettings } from '@/features/focus/lock';

/**
 * Phone-lock settings and the current session's time away.
 *
 * Device-only (never backed up): what a phone can lock differs between phones,
 * and the iPhone's chosen apps are Screen Time tokens that only mean something
 * on the phone that made them.
 */
interface FocusLockState {
  settings: LockSettings;
  /** iPhone: how many apps and categories are chosen to block (the choice itself is kept by Screen Time). */
  blockedApps: number;
  blockedCategories: number;
  /** Times away during the session that's running now. */
  absences: Absence[];
  /** The session the absences belong to (its start time), so a new session starts clean. */
  sessionKey: string | null;
  /** Android: the last time ALLWARD asked to be pinned and the phone didn't pin it. */
  pinRefusedAt: number | null;
  setSettings: (patch: Partial<LockSettings>) => void;
  setBlocked: (apps: number, categories: number) => void;
  beginSession: (key: string) => void;
  endSession: () => void;
  left: (at: number) => void;
  back: (at: number) => void;
  /** "I locked my phone" / "I took a call": the last time away isn't counted. */
  forgiveLast: () => void;
  setPinRefused: (at: number | null) => void;
  resetAll: () => void;
}

const initial = { settings: DEFAULT_LOCK, blockedApps: 0, blockedCategories: 0, absences: [] as Absence[], sessionKey: null, pinRefusedAt: null };

export const useFocusLock = create<FocusLockState>()(
  persist(
    (set) => ({
      ...initial,
      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      setBlocked: (blockedApps, blockedCategories) => set({ blockedApps, blockedCategories }),
      beginSession: (key) => set((s) => (s.sessionKey === key ? {} : { sessionKey: key, absences: [], pinRefusedAt: null })),
      endSession: () => set({ sessionKey: null, absences: [], pinRefusedAt: null }),
      left: (at) => set((s) => ({ absences: recordLeave(s.absences, at) })),
      back: (at) => set((s) => ({ absences: recordReturn(s.absences, at) })),
      forgiveLast: () => set((s) => ({ absences: s.absences.slice(0, -1) })),
      setPinRefused: (pinRefusedAt) => set({ pinRefusedAt }),
      resetAll: () => set(initial),
    }),
    { name: 'allward.focusLock', storage, version: 1 },
  ),
);
