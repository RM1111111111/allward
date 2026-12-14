import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { removeById } from './helpers';
import type { Template, TemplatePayload } from '@/features/templates/types';
import { uuid } from '@/utilities/id';

interface TemplatesState {
  saved: Template[];
  saveTemplate: (name: string, description: string, payload: TemplatePayload) => Template;
  deleteTemplate: (id: string) => void;
  resetAll: () => void;
}

export const useTemplates = create<TemplatesState>()(
  persist(
    (set) => ({
      saved: [],
      saveTemplate: (name, description, payload) => {
        const t = { ...payload, id: uuid(), name: name.trim(), description: description.trim(), builtIn: false, createdAt: new Date().toISOString() } as Template;
        set((s) => ({ saved: [...s.saved, t] }));
        return t;
      },
      deleteTemplate: (id) => set((s) => ({ saved: removeById(s.saved, id) })),
      resetAll: () => set({ saved: [] }),
    }),
    { name: 'allward.templates', storage, version: 1 },
  ),
);
