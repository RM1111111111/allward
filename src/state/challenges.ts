import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { Challenge } from '@/features/challenges/types';
import type { DateKey } from '@/utilities/dates';
import { uuid } from '@/utilities/id';

export interface ChallengeInput {
  name: string;
  description?: string;
  color: string;
  startDate: DateKey;
  durationDays: number;
  rules: string[];
  strict: boolean;
  presetId?: string | null;
}

interface ChallengesState {
  challenges: Challenge[];
  addChallenge: (c: ChallengeInput) => Challenge;
  /** Rules keep their ids when their text is unchanged, so past check-ins stay valid. */
  updateChallenge: (id: string, c: ChallengeInput) => void;
  deleteChallenge: (id: string) => void;
  toggleRule: (id: string, date: DateKey, ruleId: string) => void;
  /** End this attempt and start a fresh copy from `startDate`. Returns the new challenge. */
  restart: (id: string, startDate: DateKey) => Challenge | null;
  endChallenge: (id: string) => void;
  resetAll: () => void;
}

const toRules = (texts: string[], existing: Challenge['rules'] = []) =>
  texts.map((t) => t.trim()).filter(Boolean).map((text) => existing.find((r) => r.text === text) ?? { id: uuid(), text });

export const useChallenges = create<ChallengesState>()(
  persist(
    (set, get) => ({
      challenges: [],
      addChallenge: (c) => {
        const x = entity({ name: c.name.trim(), description: c.description?.trim() || undefined, color: c.color, startDate: c.startDate, durationDays: c.durationDays, strict: c.strict, rules: toRules(c.rules), checks: {}, endedAt: null, presetId: c.presetId ?? null });
        set((s) => ({ challenges: [...s.challenges, x] }));
        return x;
      },
      updateChallenge: (id, c) => set((s) => ({ challenges: s.challenges.map((x) => (x.id === id ? { ...x, name: c.name.trim(), description: c.description?.trim() || undefined, color: c.color, startDate: c.startDate, durationDays: c.durationDays, strict: c.strict, rules: toRules(c.rules, x.rules) } : x)) })),
      deleteChallenge: (id) => set((s) => ({ challenges: removeById(s.challenges, id) })),
      toggleRule: (id, date, ruleId) => set((s) => ({
        challenges: s.challenges.map((c) => {
          if (c.id !== id) return c;
          const day = c.checks[date] ?? [];
          const next = day.includes(ruleId) ? day.filter((r) => r !== ruleId) : [...day, ruleId];
          return { ...c, checks: { ...c.checks, [date]: next } };
        }),
      })),
      restart: (id, startDate) => {
        const c = get().challenges.find((x) => x.id === id);
        if (!c) return null;
        const fresh = entity({ ...c, startDate, checks: {}, endedAt: null });
        set((s) => ({ challenges: [...patchById(s.challenges, id, { endedAt: c.endedAt ?? new Date().toISOString() }), fresh] }));
        return fresh;
      },
      endChallenge: (id) => set((s) => ({ challenges: patchById(s.challenges, id, { endedAt: new Date().toISOString() }) })),
      resetAll: () => set({ challenges: [] }),
    }),
    { name: 'allward.challenges', storage, version: 1 },
  ),
);
