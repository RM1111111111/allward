import { AppState } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { shouldRelock } from '@/features/journal/lock';

/**
 * The journal lock. Device-only (never backed up): whether a phone can use
 * Face ID or a passcode is a property of that phone. `unlocked` is kept in
 * memory only, so every launch starts locked.
 */
interface AppLockState {
  journalLocked: boolean;
  unlocked: boolean;
  setJournalLocked: (on: boolean) => void;
  setUnlocked: (on: boolean) => void;
  resetAll: () => void;
}

export const useAppLock = create<AppLockState>()(
  persist(
    (set) => ({
      journalLocked: false,
      unlocked: false,
      setJournalLocked: (journalLocked) => set({ journalLocked, unlocked: journalLocked ? true : false }),
      setUnlocked: (unlocked) => set({ unlocked }),
      resetAll: () => set({ journalLocked: false, unlocked: false }),
    }),
    { name: 'allward.appLock', storage, version: 1, partialize: (s) => ({ journalLocked: s.journalLocked }) },
  ),
);

// Lock again whenever ALLWARD goes into the background.
AppState.addEventListener?.('change', (next) => {
  if (shouldRelock(next) && useAppLock.getState().unlocked) useAppLock.getState().setUnlocked(false);
});
