import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { SleepLog } from '@/features/sleep/types';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface SleepState {
  logs: SleepLog[];
  /** Target sleep per night in minutes. */
  targetMin: number;
  /** One log per morning: saving a date that already has one replaces it. */
  saveLog: (l: New<SleepLog>, id?: string) => void;
  deleteLog: (id: string) => void;
  setTarget: (min: number) => void;
  resetAll: () => void;
}

export const useSleep = create<SleepState>()(
  persist(
    (set) => ({
      logs: [],
      targetMin: 480,
      saveLog: (l, id) => set((s) => {
        if (id) return { logs: patchById(s.logs.filter((x) => x.id === id || x.date !== l.date), id, l) };
        return { logs: [...s.logs.filter((x) => x.date !== l.date), entity(l)] };
      }),
      deleteLog: (id) => set((s) => ({ logs: removeById(s.logs, id) })),
      setTarget: (targetMin) => set({ targetMin }),
      resetAll: () => set({ logs: [], targetMin: 480 }),
    }),
    { name: 'allward.sleep', storage, version: 1 },
  ),
);
