import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { AI_MAX_STORED, type AiMessage, type AiQuota } from '@/features/ai/logic';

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

  giveConsent: () => void;
  withdrawConsent: () => void;
  add: (m: AiMessage) => void;
  patch: (id: string, p: Partial<AiMessage>) => void;
  remove: (id: string) => void;
  clearChat: () => void;
  setQuota: (q: AiQuota) => void;
  resetAll: () => void;
}

const initial = { consentAt: null as string | null, messages: [] as AiMessage[], quota: null as AiQuota | null };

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
      resetAll: () => set(initial),
    }),
    { name: 'allward.ai', storage, version: 1 },
  ),
);
