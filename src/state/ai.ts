import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { AI_MAX_STORED, type AiMessage, type AiQuota } from '@/features/ai/logic';
import type { WeeklyReview } from '../../supabase/functions/_shared/ai-tools-core.ts';

export interface SavedReview { id: string; at: string; result: WeeklyReview }

/**
 * ALLWARD AI chat, kept on this phone only. Conversations are not stored on
 * ALLWARD's servers and are not part of cloud backup.
 */
export interface AiState {
  /** When the person agreed to how ALLWARD AI works (null = not yet). */
  consentAt: string | null;
  messages: AiMessage[];
  /** Last allowance numbers from the server, for "N left today". */
  quota: AiQuota | null;
  /** Weekly reviews, newest first (the last 12 are kept). */
  reviews: SavedReview[];

  giveConsent: () => void;
  withdrawConsent: () => void;
  add: (m: AiMessage) => void;
  patch: (id: string, p: Partial<AiMessage>) => void;
  remove: (id: string) => void;
  clearChat: () => void;
  setQuota: (q: AiQuota) => void;
  addReview: (r: SavedReview) => void;
  deleteReview: (id: string) => void;
  resetAll: () => void;
}

const initial = { consentAt: null as string | null, messages: [] as AiMessage[], quota: null as AiQuota | null, reviews: [] as SavedReview[] };

export const useAi = create<AiState>()(
  persist(
    (set) => ({
      ...initial,
      giveConsent: () => set({ consentAt: new Date().toISOString() }),
      withdrawConsent: () => set({ consentAt: null }),
      add: (m) => set((s) => ({ messages: [...s.messages, m].slice(-AI_MAX_STORED) })),
      patch: (id, p) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...p } : m)) })),
      remove: (id) => set((s) => ({ messages: s.messages.filter((m) => m.id !== id) })),
      clearChat: () => set({ messages: [] }),
      setQuota: (quota) => set({ quota }),
      addReview: (r) => set((s) => ({ reviews: [r, ...s.reviews].slice(0, 12) })),
      deleteReview: (id) => set((s) => ({ reviews: s.reviews.filter((r) => r.id !== id) })),
      resetAll: () => set(initial),
    }),
    { name: 'allward.ai', storage, version: 2, migrate: (old) => ({ ...initial, ...(old as object) }) as never },
  ),
);
