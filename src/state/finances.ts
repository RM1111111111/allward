import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { Budget, Category, Contribution, Recurring, SavingsGoal, Transaction } from '@/features/finances/types';
import { dueDates, nextOccurrence } from '@/features/finances/logic';
import type { DateKey } from '@/utilities/dates';
import { uuid } from '@/utilities/id';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface FinancesState {
  currency: string;
  customCategories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurring: Recurring[];

  setCurrency: (c: string) => void;
  addCategory: (c: Omit<Category, 'id' | 'builtIn'>) => Category;
  updateCategory: (id: string, patch: Partial<Omit<Category, 'id' | 'builtIn'>>) => void;
  /** Transactions keep their amounts and become "Uncategorised"; budgets for it are removed. */
  deleteCategory: (id: string) => void;

  addTransaction: (t: New<Transaction>) => void;
  updateTransaction: (id: string, patch: Partial<New<Transaction>>) => void;
  deleteTransaction: (id: string) => void;

  /** One budget per category (null = overall): saving replaces an existing one. */
  saveBudget: (b: New<Budget>, id?: string) => void;
  deleteBudget: (id: string) => void;

  addGoal: (g: Omit<New<SavingsGoal>, 'contributions'>) => SavingsGoal;
  updateGoal: (id: string, patch: Partial<Omit<New<SavingsGoal>, 'contributions'>>) => void;
  deleteGoal: (id: string) => void;
  addContribution: (goalId: string, c: Omit<Contribution, 'id'>) => void;
  deleteContribution: (goalId: string, contributionId: string) => void;

  addRecurring: (r: New<Recurring>) => void;
  updateRecurring: (id: string, patch: Partial<New<Recurring>>) => void;
  deleteRecurring: (id: string) => void;
  /** Records every due payment up to `today` as a transaction and moves the next date on. Returns how many were logged. */
  logDue: (id: string, today: DateKey) => number;
  /** Skip the next due payment without recording it. */
  skipNext: (id: string) => void;
  resetAll: () => void;
}

const initial = { currency: 'AUD', customCategories: [] as Category[], transactions: [] as Transaction[], budgets: [] as Budget[], goals: [] as SavingsGoal[], recurring: [] as Recurring[] };

export const useFinances = create<FinancesState>()(
  persist(
    (set, get) => ({
      ...initial,
      setCurrency: (currency) => set({ currency }),
      addCategory: (c) => {
        const cat: Category = { ...c, name: c.name.trim(), id: uuid(), builtIn: false };
        set((s) => ({ customCategories: [...s.customCategories, cat] }));
        return cat;
      },
      updateCategory: (id, patch) => set((s) => ({ customCategories: patchById(s.customCategories, id, patch) })),
      deleteCategory: (id) => set((s) => ({
        customCategories: removeById(s.customCategories, id),
        transactions: s.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: null } : t)),
        recurring: s.recurring.map((r) => (r.categoryId === id ? { ...r, categoryId: null } : r)),
        budgets: s.budgets.filter((b) => b.categoryId !== id),
      })),

      addTransaction: (t) => set((s) => ({ transactions: [...s.transactions, entity(t)] })),
      updateTransaction: (id, patch) => set((s) => ({ transactions: patchById(s.transactions, id, patch) })),
      deleteTransaction: (id) => set((s) => ({ transactions: removeById(s.transactions, id) })),

      saveBudget: (b, id) => set((s) => {
        const others = s.budgets.filter((x) => x.id !== id && x.categoryId !== b.categoryId);
        const existing = s.budgets.find((x) => x.id === id);
        return { budgets: [...others, existing ? { ...existing, ...b } : entity(b)] };
      }),
      deleteBudget: (id) => set((s) => ({ budgets: removeById(s.budgets, id) })),

      addGoal: (g) => { const x = entity({ ...g, name: g.name.trim(), contributions: [] as Contribution[] }); set((s) => ({ goals: [...s.goals, x] })); return x; },
      updateGoal: (id, patch) => set((s) => ({ goals: patchById(s.goals, id, patch) })),
      deleteGoal: (id) => set((s) => ({ goals: removeById(s.goals, id) })),
      addContribution: (goalId, c) => set((s) => ({ goals: s.goals.map((g) => (g.id === goalId ? { ...g, contributions: [...g.contributions, { ...c, id: uuid() }] } : g)) })),
      deleteContribution: (goalId, cid) => set((s) => ({ goals: s.goals.map((g) => (g.id === goalId ? { ...g, contributions: g.contributions.filter((c) => c.id !== cid) } : g)) })),

      addRecurring: (r) => set((s) => ({ recurring: [...s.recurring, entity({ ...r, name: r.name.trim() })] })),
      updateRecurring: (id, patch) => set((s) => ({ recurring: patchById(s.recurring, id, patch) })),
      deleteRecurring: (id) => set((s) => ({ recurring: removeById(s.recurring, id) })),
      logDue: (id, today) => {
        const r = get().recurring.find((x) => x.id === id);
        if (!r) return 0;
        const dates = dueDates(r, today);
        if (!dates.length) return 0;
        const txs = dates.map((date) => entity({ date, kind: r.kind, amountCents: r.amountCents, categoryId: r.categoryId, note: r.name, recurringId: r.id }));
        set((s) => ({ transactions: [...s.transactions, ...txs], recurring: patchById(s.recurring, id, { nextDate: nextOccurrence(dates[dates.length - 1], r.frequency) }) }));
        return dates.length;
      },
      skipNext: (id) => set((s) => ({ recurring: s.recurring.map((r) => (r.id === id ? { ...r, nextDate: nextOccurrence(r.nextDate, r.frequency) } : r)) })),
      resetAll: () => set(initial),
    }),
    { name: 'allward.finances', storage, version: 1 },
  ),
);
