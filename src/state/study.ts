import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import { entity, patchById, removeById } from './helpers';
import type { ActiveStudyTimer, Assessment, FlashCard, FlashDeck, ReviewRating, StudySession, Subject } from '@/features/study/types';
import { newCardState, reviewCard } from '@/features/study/logic';
import { pauseTimer, resumeTimer, startTimer } from '@/utilities/timer';
import type { DateKey } from '@/utilities/dates';

type New<T> = Omit<T, 'id' | 'createdAt'>;

interface StudyState {
  subjects: Subject[];
  sessions: StudySession[];
  assessments: Assessment[];
  decks: FlashDeck[];
  cards: FlashCard[];
  active: ActiveStudyTimer | null;

  addSubject: (s: New<Subject>) => Subject;
  updateSubject: (id: string, patch: Partial<New<Subject>>) => void;
  /** Sessions and assessments are kept and become "No subject". */
  deleteSubject: (id: string) => void;
  addSession: (s: New<StudySession>) => void;
  updateSession: (id: string, patch: Partial<New<StudySession>>) => void;
  deleteSession: (id: string) => void;
  addAssessment: (a: New<Assessment>) => void;
  updateAssessment: (id: string, patch: Partial<New<Assessment>>) => void;
  deleteAssessment: (id: string) => void;
  addDeck: (d: New<FlashDeck>) => FlashDeck;
  updateDeck: (id: string, patch: Partial<New<FlashDeck>>) => void;
  deleteDeck: (id: string) => void;
  addCard: (deckId: string, front: string, back: string, today: DateKey) => void;
  updateCard: (id: string, patch: { front?: string; back?: string }) => void;
  deleteCard: (id: string) => void;
  review: (id: string, rating: ReviewRating, today: DateKey) => void;
  startTimer: (subjectId: string | null) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  setTimerSubject: (subjectId: string | null) => void;
  clearTimer: () => void;
  resetAll: () => void;
}

const empty = { subjects: [], sessions: [], assessments: [], decks: [], cards: [], active: null };

export const useStudy = create<StudyState>()(
  persist(
    (set) => ({
      ...empty,
      addSubject: (s) => {
        const subject = entity({ ...s, name: s.name.trim() });
        set((st) => ({ subjects: [...st.subjects, subject] }));
        return subject;
      },
      updateSubject: (id, patch) => set((st) => ({ subjects: patchById(st.subjects, id, patch.name ? { ...patch, name: patch.name.trim() } : patch) })),
      deleteSubject: (id) =>
        set((st) => ({
          subjects: removeById(st.subjects, id),
          sessions: st.sessions.map((x) => (x.subjectId === id ? { ...x, subjectId: null } : x)),
          assessments: st.assessments.map((x) => (x.subjectId === id ? { ...x, subjectId: null } : x)),
          decks: st.decks.map((x) => (x.subjectId === id ? { ...x, subjectId: null } : x)),
          active: st.active?.subjectId === id ? { ...st.active, subjectId: null } : st.active,
        })),
      addSession: (s) => set((st) => ({ sessions: [...st.sessions, entity(s)] })),
      updateSession: (id, patch) => set((st) => ({ sessions: patchById(st.sessions, id, patch) })),
      deleteSession: (id) => set((st) => ({ sessions: removeById(st.sessions, id) })),
      addAssessment: (a) => set((st) => ({ assessments: [...st.assessments, entity({ ...a, title: a.title.trim() })] })),
      updateAssessment: (id, patch) => set((st) => ({ assessments: patchById(st.assessments, id, patch) })),
      deleteAssessment: (id) => set((st) => ({ assessments: removeById(st.assessments, id) })),
      addDeck: (d) => {
        const deck = entity({ ...d, name: d.name.trim() });
        set((st) => ({ decks: [...st.decks, deck] }));
        return deck;
      },
      updateDeck: (id, patch) => set((st) => ({ decks: patchById(st.decks, id, patch) })),
      deleteDeck: (id) => set((st) => ({ decks: removeById(st.decks, id), cards: st.cards.filter((c) => c.deckId !== id) })),
      addCard: (deckId, front, back, today) =>
        set((st) => ({ cards: [...st.cards, entity({ deckId, front: front.trim(), back: back.trim(), ...newCardState(today) })] })),
      updateCard: (id, patch) => set((st) => ({ cards: patchById(st.cards, id, patch) })),
      deleteCard: (id) => set((st) => ({ cards: removeById(st.cards, id) })),
      review: (id, rating, today) => set((st) => ({ cards: st.cards.map((c) => (c.id === id ? reviewCard(c, rating, today) : c)) })),
      startTimer: (subjectId) => set({ active: { timer: startTimer(Date.now()), subjectId } }),
      pauseTimer: () => set((st) => (st.active ? { active: { ...st.active, timer: pauseTimer(st.active.timer, Date.now()) } } : {})),
      resumeTimer: () => set((st) => (st.active ? { active: { ...st.active, timer: resumeTimer(st.active.timer, Date.now()) } } : {})),
      setTimerSubject: (subjectId) => set((st) => (st.active ? { active: { ...st.active, subjectId } } : {})),
      clearTimer: () => set({ active: null }),
      resetAll: () => set({ ...empty }),
    }),
    { name: 'allward.study', storage, version: 1 },
  ),
);
