import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { CheckIn, Injury, InjuryNote } from '@/features/recovery/types';
import { uuid } from '@/utilities/id';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface RecoveryState {
  checkIns: CheckIn[];
  injuries: Injury[];
  /** One check-in per day: saving a date that already has one replaces it. */
  saveCheckIn: (c: New<CheckIn>, id?: string) => void;
  deleteCheckIn: (id: string) => void;
  addInjury: (i: New<Injury>) => Injury;
  updateInjury: (id: string, patch: Partial<New<Injury>>) => void;
  deleteInjury: (id: string) => void;
  addInjuryNote: (injuryId: string, n: Omit<InjuryNote, 'id'>) => void;
  deleteInjuryNote: (injuryId: string, noteId: string) => void;
  resetAll: () => void;
}

export const useRecovery = create<RecoveryState>()(
  persist(
    (set) => ({
      checkIns: [],
      injuries: [],
      saveCheckIn: (c, id) => set((s) => {
        if (id) return { checkIns: patchById(s.checkIns.filter((x) => x.id === id || x.date !== c.date), id, c) };
        return { checkIns: [...s.checkIns.filter((x) => x.date !== c.date), entity(c)] };
      }),
      deleteCheckIn: (id) => set((s) => ({ checkIns: removeById(s.checkIns, id) })),
      addInjury: (i) => { const x = entity(i); set((s) => ({ injuries: [...s.injuries, x] })); return x; },
      updateInjury: (id, patch) => set((s) => ({ injuries: patchById(s.injuries, id, patch) })),
      deleteInjury: (id) => set((s) => ({ injuries: removeById(s.injuries, id) })),
      addInjuryNote: (injuryId, n) => set((s) => ({ injuries: s.injuries.map((i) => (i.id === injuryId ? { ...i, notes: [...i.notes, { ...n, id: uuid() }] } : i)) })),
      deleteInjuryNote: (injuryId, noteId) => set((s) => ({ injuries: s.injuries.map((i) => (i.id === injuryId ? { ...i, notes: i.notes.filter((n) => n.id !== noteId) } : i)) })),
      resetAll: () => set({ checkIns: [], injuries: [] }),
    }),
    { name: 'allward.recovery', storage, version: 1 },
  ),
);
