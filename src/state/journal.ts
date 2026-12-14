import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, removeById } from './helpers';
import type { JournalEntry } from '@/features/journal/types';

type Draft = Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>;

interface JournalState {
  entries: JournalEntry[];
  addEntry: (e: Draft) => JournalEntry;
  updateEntry: (id: string, e: Partial<Draft>) => void;
  deleteEntry: (id: string) => void;
  resetAll: () => void;
}

const clean = (e: Partial<Draft>): Partial<Draft> => ({
  ...e,
  ...(e.title !== undefined ? { title: e.title.trim() || undefined } : {}),
  ...(e.gratitude ? { gratitude: e.gratitude.map((g) => g.trim()).filter(Boolean) } : {}),
});

export const useJournal = create<JournalState>()(
  persist(
    (set) => ({
      entries: [],
      addEntry: (e) => {
        const now = new Date().toISOString();
        const entry = { ...entity(clean(e) as Draft), updatedAt: now };
        set((s) => ({ entries: [...s.entries, entry] }));
        return entry;
      },
      updateEntry: (id, e) =>
        set((s) => ({ entries: s.entries.map((x) => (x.id === id ? { ...x, ...clean(e), updatedAt: new Date().toISOString() } : x)) })),
      deleteEntry: (id) => set((s) => ({ entries: removeById(s.entries, id) })),
      resetAll: () => set({ entries: [] }),
    }),
    { name: 'allward.journal', storage, version: 1 },
  ),
);
