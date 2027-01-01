import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, removeById, patchById } from './helpers';
import type { ActiveFocus, FocusSession } from '@/features/focus/types';
import { elapsedMs, pauseTimer, resumeTimer, startTimer } from '@/utilities/timer';
import { todayKey } from '@/utilities/dates';

interface FocusState {
  sessions: FocusSession[];
  active: ActiveFocus | null;
  focusMin: number;
  breakMin: number;
  setDurations: (focusMin: number, breakMin: number) => void;
  start: (label?: string) => void;
  pause: () => void;
  resume: () => void;
  /** Ends the focus phase now. Logs the minutes done (if ≥ 1) and starts the break when the full time was completed. */
  finishFocus: (completed: boolean, startBreak: boolean, away?: { leftCount: number; awayMin: number }) => void;
  endBreak: () => void;
  updateSession: (id: string, patch: Partial<Pick<FocusSession, 'label' | 'actualMin' | 'date'>>) => void;
  deleteSession: (id: string) => void;
  resetAll: () => void;
}

export const useFocus = create<FocusState>()(
  persist(
    (set, get) => ({
      sessions: [],
      active: null,
      focusMin: 25,
      breakMin: 5,
      setDurations: (focusMin, breakMin) => set({ focusMin, breakMin }),
      start: (label) => {
        const { focusMin, breakMin } = get();
        set({ active: { phase: 'focus', timer: startTimer(Date.now()), plannedMin: focusMin, breakMin, label: label?.trim() || undefined } });
      },
      pause: () => set((s) => (s.active ? { active: { ...s.active, timer: pauseTimer(s.active.timer, Date.now()) } } : {})),
      resume: () => set((s) => (s.active ? { active: { ...s.active, timer: resumeTimer(s.active.timer, Date.now()) } } : {})),
      finishFocus: (completed, startBreak, away) => {
        const a = get().active;
        if (!a || a.phase !== 'focus') return;
        const done = completed ? a.plannedMin : Math.min(a.plannedMin, Math.floor(elapsedMs(a.timer, Date.now()) / 60_000));
        const sessions = done >= 1
          ? [...get().sessions, entity({ date: todayKey(new Date(a.timer.sessionStart)), startedAt: a.timer.sessionStart, plannedMin: a.plannedMin, actualMin: done, completed, label: a.label, ...(away ? { leftCount: away.leftCount, awayMin: away.awayMin } : {}) })]
          : get().sessions;
        set({
          sessions,
          active: startBreak && a.breakMin > 0 ? { phase: 'break', timer: startTimer(Date.now()), plannedMin: a.breakMin, breakMin: a.breakMin, label: a.label } : null,
        });
      },
      endBreak: () => set({ active: null }),
      updateSession: (id, patch) => set((s) => ({ sessions: patchById(s.sessions, id, patch) })),
      deleteSession: (id) => set((s) => ({ sessions: removeById(s.sessions, id) })),
      resetAll: () => set({ sessions: [], active: null, focusMin: 25, breakMin: 5 }),
    }),
    { name: 'allward.focus', storage, version: 1 },
  ),
);
