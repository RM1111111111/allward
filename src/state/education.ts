import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import type { ExamAnswer, Generated, GeneratedResult, QuizAttempt, StudyMaterial } from '@/features/education/types';
import { removeAllDocFiles, removeDocFile } from '@/features/education/docStorage';
import { uuid } from '@/utilities/id';

/**
 * AI Study Tools: notes and documents, and what ALLWARD AI made from them.
 * Educational documents are private: kept on this phone only, never part of
 * cloud backup. Included in Export; removed by Erase.
 */
interface EducationState {
  materials: StudyMaterial[];
  generated: Generated[];
  attempts: QuizAttempt[];
  examAnswers: ExamAnswer[];

  addMaterial: (m: Omit<StudyMaterial, 'id' | 'createdAt'> & { id?: string }) => StudyMaterial;
  renameMaterial: (id: string, title: string, subjectId: string | null) => void;
  deleteMaterial: (id: string) => void;
  addGenerated: (materialId: string, g: GeneratedResult) => Generated;
  deleteGenerated: (id: string) => void;
  setDeck: (generatedId: string, deckId: string) => void;
  addAttempt: (a: Omit<QuizAttempt, 'id' | 'at'>) => QuizAttempt;
  saveExamAnswer: (a: Omit<ExamAnswer, 'at'>) => void;
  resetAll: () => void;
}

const initial = { materials: [] as StudyMaterial[], generated: [] as Generated[], attempts: [] as QuizAttempt[], examAnswers: [] as ExamAnswer[] };

export const useEducation = create<EducationState>()(
  persist(
    (set, get) => ({
      ...initial,
      addMaterial: ({ id, ...m }) => {
        const material: StudyMaterial = { ...m, title: m.title.trim() || 'Study notes', id: id ?? uuid(), createdAt: new Date().toISOString() };
        set((s) => ({ materials: [material, ...s.materials] }));
        return material;
      },
      renameMaterial: (id, title, subjectId) =>
        set((s) => ({ materials: s.materials.map((m) => (m.id === id ? { ...m, title: title.trim() || m.title, subjectId } : m)) })),
      deleteMaterial: (id) => {
        const m = get().materials.find((x) => x.id === id);
        if (m?.file) removeDocFile(m.file);
        const gone = new Set(get().generated.filter((g) => g.materialId === id).map((g) => g.id));
        set((s) => ({
          materials: s.materials.filter((x) => x.id !== id),
          generated: s.generated.filter((g) => !gone.has(g.id)),
          attempts: s.attempts.filter((a) => !gone.has(a.generatedId)),
          examAnswers: s.examAnswers.filter((a) => !gone.has(a.generatedId)),
        }));
      },
      addGenerated: (materialId, g) => {
        const item = { ...g, id: uuid(), materialId, createdAt: new Date().toISOString() } as Generated;
        set((s) => ({ generated: [item, ...s.generated] }));
        return item;
      },
      deleteGenerated: (id) =>
        set((s) => ({
          generated: s.generated.filter((g) => g.id !== id),
          attempts: s.attempts.filter((a) => a.generatedId !== id),
          examAnswers: s.examAnswers.filter((a) => a.generatedId !== id),
        })),
      setDeck: (generatedId, deckId) => set((s) => ({ generated: s.generated.map((g) => (g.id === generatedId ? { ...g, deckId } : g)) })),
      addAttempt: (a) => {
        const attempt = { ...a, id: uuid(), at: new Date().toISOString() };
        set((s) => ({ attempts: [...s.attempts, attempt] }));
        return attempt;
      },
      saveExamAnswer: (a) =>
        set((s) => ({
          examAnswers: [...s.examAnswers.filter((x) => !(x.generatedId === a.generatedId && x.index === a.index)), { ...a, at: new Date().toISOString() }],
        })),
      resetAll: () => {
        removeAllDocFiles();
        set(initial);
      },
    }),
    { name: 'allward.education', storage, version: 1 },
  ),
);
