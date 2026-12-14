import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage, STORE_KEYS } from './storage';
import type { Goal, Milestone, ProgressEntry } from '@/features/goals/types';
import { uuid } from '@/utilities/id';
import { bus } from '@/services/events';

export type GoalInput = Omit<Goal, 'id' | 'createdAt' | 'completedAt' | 'archived' | 'entries' | 'milestones'> & {
  milestones?: string[];
};

interface GoalsState {
  goals: Goal[];
  addGoal: (input: GoalInput) => Goal;
  updateGoal: (id: string, patch: Partial<Omit<Goal, 'id' | 'createdAt'>>) => void;
  deleteGoal: (id: string) => void;
  setCompleted: (id: string, completed: boolean) => void;
  addMilestone: (goalId: string, title: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  renameMilestone: (goalId: string, milestoneId: string, title: string) => void;
  deleteMilestone: (goalId: string, milestoneId: string) => void;
  addEntry: (goalId: string, entry: Omit<ProgressEntry, 'id'>) => void;
  deleteEntry: (goalId: string, entryId: string) => void;
  resetAll: () => void;
}

export const useGoals = create<GoalsState>()(
  persist(
    (set, get) => {
      const patchGoal = (id: string, fn: (g: Goal) => Goal) => set((s) => ({ goals: s.goals.map((g) => (g.id === id ? fn(g) : g)) }));
      return {
        goals: [],
        addGoal: ({ milestones = [], ...input }) => {
          const goal: Goal = {
            ...input,
            title: input.title.trim(),
            id: uuid(),
            createdAt: new Date().toISOString(),
            completedAt: null,
            archived: false,
            entries: [],
            milestones: milestones.filter((m) => m.trim()).map((t): Milestone => ({ id: uuid(), title: t.trim(), done: false })),
          };
          set((s) => ({ goals: [...s.goals, goal] }));
          return goal;
        },
        updateGoal: (id, patch) => patchGoal(id, (g) => ({ ...g, ...patch })),
        deleteGoal: (id) => {
          set((s) => ({ goals: s.goals.filter((g) => g.id !== id) }));
          bus.emit({ type: 'goal.deleted', goalId: id });
        },
        setCompleted: (id, completed) => {
          const was = get().goals.find((g) => g.id === id)?.completedAt;
          patchGoal(id, (g) => ({ ...g, completedAt: completed ? g.completedAt ?? new Date().toISOString() : null }));
          if (completed && !was) bus.emit({ type: 'goal.completed', goalId: id }, `goal.completed:${id}`);
        },
        addMilestone: (goalId, title) => {
          if (!title.trim()) return;
          patchGoal(goalId, (g) => ({ ...g, milestones: [...g.milestones, { id: uuid(), title: title.trim(), done: false }] }));
        },
        toggleMilestone: (goalId, mid) =>
          patchGoal(goalId, (g) => ({
            ...g,
            milestones: g.milestones.map((m) =>
              m.id === mid ? { ...m, done: !m.done, completedAt: !m.done ? new Date().toISOString() : undefined } : m,
            ),
          })),
        renameMilestone: (goalId, mid, title) =>
          patchGoal(goalId, (g) => ({ ...g, milestones: g.milestones.map((m) => (m.id === mid ? { ...m, title: title.trim() || m.title } : m)) })),
        deleteMilestone: (goalId, mid) => patchGoal(goalId, (g) => ({ ...g, milestones: g.milestones.filter((m) => m.id !== mid) })),
        addEntry: (goalId, entry) => patchGoal(goalId, (g) => ({ ...g, entries: [...g.entries, { ...entry, id: uuid() }] })),
        deleteEntry: (goalId, entryId) => patchGoal(goalId, (g) => ({ ...g, entries: g.entries.filter((e) => e.id !== entryId) })),
        resetAll: () => set({ goals: [] }),
      };
    },
    { name: STORE_KEYS.goals, storage, version: 1 },
  ),
);

// Cross-feature rule: if a linked habit is deleted, its goals can no longer
// measure progress. Archive them (data kept) rather than silently deleting.
bus.on('habit.deleted', (e) => {
  if (e.type !== 'habit.deleted') return;
  const { goals, updateGoal } = useGoals.getState();
  for (const g of goals) {
    if (g.measure.type === 'habit' && g.measure.habitId === e.habitId) updateGoal(g.id, { archived: true });
  }
});
