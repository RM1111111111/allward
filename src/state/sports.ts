import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { Fixture, Sport, SportSession } from '@/features/sports/types';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface SportsState {
  sports: Sport[];
  sessions: SportSession[];
  fixtures: Fixture[];
  addSport: (s: New<Sport>) => Sport;
  updateSport: (id: string, patch: Partial<New<Sport>>) => void;
  /** Sessions and fixtures are kept with no sport. */
  deleteSport: (id: string) => void;
  addSession: (s: New<SportSession>) => void;
  updateSession: (id: string, patch: Partial<New<SportSession>>) => void;
  deleteSession: (id: string) => void;
  addFixture: (f: New<Fixture>) => void;
  updateFixture: (id: string, patch: Partial<New<Fixture>>) => void;
  deleteFixture: (id: string) => void;
  resetAll: () => void;
}

export const useSports = create<SportsState>()(
  persist(
    (set) => ({
      sports: [],
      sessions: [],
      fixtures: [],
      addSport: (s) => { const x = entity({ ...s, name: s.name.trim() }); set((st) => ({ sports: [...st.sports, x] })); return x; },
      updateSport: (id, patch) => set((s) => ({ sports: patchById(s.sports, id, patch) })),
      deleteSport: (id) => set((s) => ({
        sports: removeById(s.sports, id),
        sessions: s.sessions.map((x) => (x.sportId === id ? { ...x, sportId: null } : x)),
        fixtures: s.fixtures.map((x) => (x.sportId === id ? { ...x, sportId: null } : x)),
      })),
      addSession: (x) => set((s) => ({ sessions: [...s.sessions, entity(x)] })),
      updateSession: (id, patch) => set((s) => ({ sessions: patchById(s.sessions, id, patch) })),
      deleteSession: (id) => set((s) => ({ sessions: removeById(s.sessions, id) })),
      addFixture: (f) => set((s) => ({ fixtures: [...s.fixtures, entity(f)] })),
      updateFixture: (id, patch) => set((s) => ({ fixtures: patchById(s.fixtures, id, patch) })),
      deleteFixture: (id) => set((s) => ({ fixtures: removeById(s.fixtures, id) })),
      resetAll: () => set({ sports: [], sessions: [], fixtures: [] }),
    }),
    { name: 'allward.sports', storage, version: 1 },
  ),
);
