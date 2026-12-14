import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { ActiveWork, BizEntry, Milestone, Project, WorkSession } from '@/features/business/types';
import { elapsedMs, pauseTimer, resumeTimer, startTimer } from '@/utilities/timer';
import { todayKey } from '@/utilities/dates';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface BusinessState {
  projects: Project[];
  entries: BizEntry[];
  milestones: Milestone[];
  sessions: WorkSession[];
  active: ActiveWork | null;

  addProject: (p: New<Project>) => Project;
  updateProject: (id: string, patch: Partial<New<Project>>) => void;
  /** Deletes the project with its entries, milestones and work sessions. */
  deleteProject: (id: string) => void;
  addEntry: (e: New<BizEntry>) => void;
  updateEntry: (id: string, patch: Partial<New<BizEntry>>) => void;
  deleteEntry: (id: string) => void;
  addMilestone: (m: Omit<New<Milestone>, 'doneAt'>) => void;
  toggleMilestone: (id: string) => void;
  updateMilestone: (id: string, patch: Partial<Omit<New<Milestone>, 'projectId'>>) => void;
  deleteMilestone: (id: string) => void;
  addSession: (s: New<WorkSession>) => void;
  updateSession: (id: string, patch: Partial<New<WorkSession>>) => void;
  deleteSession: (id: string) => void;
  startWork: (projectId: string) => void;
  pauseWork: () => void;
  resumeWork: () => void;
  /** Saves the session if at least a minute was tracked. Returns minutes saved. */
  stopWork: (note?: string) => number;
  discardWork: () => void;
  resetAll: () => void;
}

const initial = { projects: [] as Project[], entries: [] as BizEntry[], milestones: [] as Milestone[], sessions: [] as WorkSession[], active: null as ActiveWork | null };

export const useBusiness = create<BusinessState>()(
  persist(
    (set, get) => ({
      ...initial,
      addProject: (p) => { const x = entity({ ...p, name: p.name.trim() }); set((s) => ({ projects: [...s.projects, x] })); return x; },
      updateProject: (id, patch) => set((s) => ({ projects: patchById(s.projects, id, patch) })),
      deleteProject: (id) => set((s) => ({
        projects: removeById(s.projects, id),
        entries: s.entries.filter((e) => e.projectId !== id),
        milestones: s.milestones.filter((m) => m.projectId !== id),
        sessions: s.sessions.filter((x) => x.projectId !== id),
        active: s.active?.projectId === id ? null : s.active,
      })),
      addEntry: (e) => set((s) => ({ entries: [...s.entries, entity(e)] })),
      updateEntry: (id, patch) => set((s) => ({ entries: patchById(s.entries, id, patch) })),
      deleteEntry: (id) => set((s) => ({ entries: removeById(s.entries, id) })),
      addMilestone: (m) => set((s) => ({ milestones: [...s.milestones, entity({ ...m, title: m.title.trim(), doneAt: null })] })),
      toggleMilestone: (id) => set((s) => ({ milestones: s.milestones.map((m) => (m.id === id ? { ...m, doneAt: m.doneAt ? null : new Date().toISOString() } : m)) })),
      updateMilestone: (id, patch) => set((s) => ({ milestones: patchById(s.milestones, id, patch) })),
      deleteMilestone: (id) => set((s) => ({ milestones: removeById(s.milestones, id) })),
      addSession: (x) => set((s) => ({ sessions: [...s.sessions, entity(x)] })),
      updateSession: (id, patch) => set((s) => ({ sessions: patchById(s.sessions, id, patch) })),
      deleteSession: (id) => set((s) => ({ sessions: removeById(s.sessions, id) })),
      startWork: (projectId) => set({ active: { projectId, timer: startTimer(Date.now()) } }),
      pauseWork: () => set((s) => (s.active ? { active: { ...s.active, timer: pauseTimer(s.active.timer, Date.now()) } } : {})),
      resumeWork: () => set((s) => (s.active ? { active: { ...s.active, timer: resumeTimer(s.active.timer, Date.now()) } } : {})),
      stopWork: (note) => {
        const a = get().active;
        if (!a) return 0;
        const minutes = Math.floor(elapsedMs(a.timer, Date.now()) / 60_000);
        const date = todayKey(new Date(a.timer.sessionStart));
        set((s) => ({ active: null, sessions: minutes >= 1 ? [...s.sessions, entity({ projectId: a.projectId, date, minutes, note: note?.trim() || undefined })] : s.sessions }));
        return minutes >= 1 ? minutes : 0;
      },
      discardWork: () => set({ active: null }),
      resetAll: () => set(initial),
    }),
    { name: 'allward.business', storage, version: 1 },
  ),
);
