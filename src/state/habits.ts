import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage, STORE_KEYS } from './storage';
import type { CompletionMap, CompletionStatus, Habit } from '@/features/habits/types';
import { uuid } from '@/utilities/id';
import type { DateKey } from '@/utilities/dates';
import { bus } from '@/services/events';

export type HabitInput = Omit<Habit, 'id' | 'createdAt' | 'archived'>;

interface HabitsState {
  habits: Habit[];
  completions: CompletionMap;
  addHabit: (input: HabitInput) => Habit;
  updateHabit: (id: string, patch: Partial<HabitInput>) => void;
  setArchived: (id: string, archived: boolean) => void;
  deleteHabit: (id: string) => void;
  /** Set a day's status. null clears it. Idempotent: setting the same status twice changes nothing. */
  setStatus: (habitId: string, date: DateKey, status: CompletionStatus | null) => void;
  toggleDone: (habitId: string, date: DateKey) => void;
  resetAll: () => void;
}

export const useHabits = create<HabitsState>()(
  persist(
    (set, get) => ({
      habits: [],
      completions: {},
      addHabit: (input) => {
        const habit: Habit = { ...input, name: input.name.trim(), id: uuid(), createdAt: new Date().toISOString(), archived: false };
        set((s) => ({ habits: [...s.habits, habit] }));
        return habit;
      },
      updateHabit: (id, patch) =>
        set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch, name: (patch.name ?? h.name).trim() } : h)) })),
      setArchived: (id, archived) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, archived } : h)) })),
      deleteHabit: (id) => {
        set((s) => {
          const { [id]: _removed, ...rest } = s.completions;
          return { habits: s.habits.filter((h) => h.id !== id), completions: rest };
        });
        bus.emit({ type: 'habit.deleted', habitId: id });
      },
      setStatus: (habitId, date, status) => {
        const prev = get().completions[habitId]?.[date] ?? null;
        if (prev === status) return;
        set((s) => {
          const days = { ...(s.completions[habitId] ?? {}) };
          if (status === null) delete days[date];
          else days[date] = status;
          return { completions: { ...s.completions, [habitId]: days } };
        });
        bus.emit({ type: 'habit.completion.changed', habitId, date, status });
      },
      toggleDone: (habitId, date) => {
        const cur = get().completions[habitId]?.[date];
        get().setStatus(habitId, date, cur === 'done' ? null : 'done');
      },
      resetAll: () => set({ habits: [], completions: {} }),
    }),
    { name: STORE_KEYS.habits, storage, version: 1 },
  ),
);
