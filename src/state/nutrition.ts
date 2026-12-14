import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { FoodLog, NutritionTargets, SavedFood, WaterLog } from '@/features/nutrition/types';
import { scaleMacros } from '@/features/nutrition/logic';
import type { DateKey } from '@/utilities/dates';

type New<T> = Omit<T, 'id' | 'createdAt'>;
type FoodDraft = Omit<New<FoodLog>, 'calories' | 'protein' | 'carbs' | 'fat'>;

interface NutritionState {
  logs: FoodLog[];
  foods: SavedFood[];
  water: WaterLog[];
  targets: NutritionTargets;
  /** Totals are computed from perServing × servings. */
  addLog: (l: FoodDraft) => void;
  updateLog: (id: string, l: Partial<FoodDraft>) => void;
  deleteLog: (id: string) => void;
  copyDay: (from: DateKey, to: DateKey) => number;
  addFood: (f: New<SavedFood>) => SavedFood;
  updateFood: (id: string, patch: Partial<New<SavedFood>>) => void;
  /** Logged entries keep their values. */
  deleteFood: (id: string) => void;
  addWater: (date: DateKey, ml: number) => void;
  setWater: (date: DateKey, ml: number) => void;
  setTargets: (t: Partial<NutritionTargets>) => void;
  resetAll: () => void;
}

const withTotals = <T extends { perServing: FoodLog['perServing']; servings: number }>(l: T) => ({ ...l, ...scaleMacros(l.perServing, l.servings) });
const initialTargets: NutritionTargets = { calories: null, protein: null, carbs: null, fat: null, waterMl: 2000 };

export const useNutrition = create<NutritionState>()(
  persist(
    (set, get) => ({
      logs: [],
      foods: [],
      water: [],
      targets: initialTargets,
      addLog: (l) => set((s) => ({ logs: [...s.logs, entity(withTotals({ ...l, name: l.name.trim() }))] })),
      updateLog: (id, l) => set((s) => ({ logs: s.logs.map((x) => (x.id === id ? withTotals({ ...x, ...l }) : x)) })),
      deleteLog: (id) => set((s) => ({ logs: removeById(s.logs, id) })),
      copyDay: (from, to) => {
        const src = get().logs.filter((l) => l.date === from);
        set((s) => ({ logs: [...s.logs, ...src.map(({ id: _i, createdAt: _c, ...rest }) => entity({ ...rest, date: to }))] }));
        return src.length;
      },
      addFood: (f) => { const x = entity({ ...f, name: f.name.trim() }); set((s) => ({ foods: [...s.foods, x] })); return x; },
      updateFood: (id, patch) => set((s) => ({ foods: patchById(s.foods, id, patch) })),
      deleteFood: (id) => set((s) => ({ foods: removeById(s.foods, id), logs: s.logs.map((l) => (l.savedFoodId === id ? { ...l, savedFoodId: null } : l)) })),
      addWater: (date, ml) => set((s) => {
        const cur = s.water.find((w) => w.date === date)?.ml ?? 0;
        return { water: [...s.water.filter((w) => w.date !== date), { date, ml: Math.max(0, cur + ml) }] };
      }),
      setWater: (date, ml) => set((s) => ({ water: [...s.water.filter((w) => w.date !== date), { date, ml: Math.max(0, ml) }] })),
      setTargets: (t) => set((s) => ({ targets: { ...s.targets, ...t } })),
      resetAll: () => set({ logs: [], foods: [], water: [], targets: initialTargets }),
    }),
    { name: 'allward.nutrition', storage, version: 1 },
  ),
);
