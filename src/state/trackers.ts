import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { Tracker, TrackerEntry } from '@/features/trackers/types';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface TrackersState {
  trackers: Tracker[];
  entries: TrackerEntry[];
  addTracker: (t: New<Tracker>) => Tracker;
  updateTracker: (id: string, patch: Partial<New<Tracker>>) => void;
  /** Deletes the tracker and all its entries. */
  deleteTracker: (id: string) => void;
  addEntry: (e: New<TrackerEntry>) => void;
  updateEntry: (id: string, patch: Partial<New<TrackerEntry>>) => void;
  deleteEntry: (id: string) => void;
  /** For yes/no trackers: tick or untick a day. */
  toggleDay: (trackerId: string, date: string) => void;
  resetAll: () => void;
}

export const useTrackers = create<TrackersState>()(
  persist(
    (set) => ({
      trackers: [],
      entries: [],
      addTracker: (t) => { const x = entity({ ...t, name: t.name.trim(), unit: t.unit?.trim() || undefined }); set((s) => ({ trackers: [...s.trackers, x] })); return x; },
      updateTracker: (id, patch) => set((s) => ({ trackers: patchById(s.trackers, id, patch) })),
      deleteTracker: (id) => set((s) => ({ trackers: removeById(s.trackers, id), entries: s.entries.filter((e) => e.trackerId !== id) })),
      addEntry: (e) => set((s) => ({ entries: [...s.entries, entity(e)] })),
      updateEntry: (id, patch) => set((s) => ({ entries: patchById(s.entries, id, patch) })),
      deleteEntry: (id) => set((s) => ({ entries: removeById(s.entries, id) })),
      toggleDay: (trackerId, date) => set((s) => {
        const has = s.entries.some((e) => e.trackerId === trackerId && e.date === date);
        return { entries: has ? s.entries.filter((e) => !(e.trackerId === trackerId && e.date === date)) : [...s.entries, entity({ trackerId, date, value: 1 })] };
      }),
      resetAll: () => set({ trackers: [], entries: [] }),
    }),
    { name: 'allward.trackers', storage, version: 1 },
  ),
);
