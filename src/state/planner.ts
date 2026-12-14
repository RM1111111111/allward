import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage, STORE_KEYS } from './storage';
import type { CalendarEvent, Task } from '@/features/planner/types';
import { uuid } from '@/utilities/id';
import { bus } from '@/services/events';

export type EventInput = Omit<CalendarEvent, 'id' | 'createdAt'>;
export type TaskInput = Pick<Task, 'title' | 'date' | 'priority' | 'goalId' | 'estimateMin'>;

interface PlannerState {
  events: CalendarEvent[];
  tasks: Task[];
  addEvent: (input: EventInput) => CalendarEvent;
  updateEvent: (id: string, input: EventInput) => void;
  deleteEvent: (id: string) => void;
  addTask: (input: TaskInput) => Task;
  updateTask: (id: string, patch: Partial<TaskInput>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  resetAll: () => void;
}

export const usePlanner = create<PlannerState>()(
  persist(
    (set, get) => ({
      events: [],
      tasks: [],
      addEvent: (input) => {
        const ev: CalendarEvent = { ...input, title: input.title.trim(), id: uuid(), createdAt: new Date().toISOString() };
        set((s) => ({ events: [...s.events, ev] }));
        bus.emit({ type: 'calendar.event.saved', eventId: ev.id, category: ev.category });
        return ev;
      },
      updateEvent: (id, input) => {
        set((s) => ({ events: s.events.map((e) => (e.id === id ? { ...e, ...input, title: input.title.trim() } : e)) }));
        bus.emit({ type: 'calendar.event.saved', eventId: id, category: input.category });
      },
      deleteEvent: (id) => {
        set((s) => ({ events: s.events.filter((e) => e.id !== id) }));
        bus.emit({ type: 'calendar.event.deleted', eventId: id });
      },
      addTask: (input) => {
        const t: Task = { ...input, title: input.title.trim(), id: uuid(), done: false, createdAt: new Date().toISOString(), completedAt: null };
        set((s) => ({ tasks: [...s.tasks, t] }));
        return t;
      },
      updateTask: (id, patch) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
      toggleTask: (id) => {
        const t = get().tasks.find((x) => x.id === id);
        if (!t) return;
        const done = !t.done;
        set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, done, completedAt: done ? new Date().toISOString() : null } : x)) }));
        if (done) bus.emit({ type: 'task.completed', taskId: id, goalId: t.goalId });
      },
      deleteTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) })),
      resetAll: () => set({ events: [], tasks: [] }),
    }),
    { name: STORE_KEYS.planner, storage, version: 1 },
  ),
);

// Cross-feature rule: deleting a goal unlinks (but keeps) its tasks.
bus.on('goal.deleted', (e) => {
  if (e.type !== 'goal.deleted') return;
  const { tasks } = usePlanner.getState();
  if (tasks.some((t) => t.goalId === e.goalId))
    usePlanner.setState({ tasks: tasks.map((t) => (t.goalId === e.goalId ? { ...t, goalId: null } : t)) });
});
