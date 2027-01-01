import type { Flashcards, Marking, PracticeExam, Quiz, StudySummary } from '../../../supabase/functions/_shared/ai-tools-core.ts';

export type { Flashcards, Marking, PracticeExam, Quiz, StudySummary };

/** Notes or a document the person added. Kept on this phone only. */
export interface StudyMaterial {
  id: string;
  createdAt: string;
  title: string;
  subjectId: string | null;
  kind: 'text' | 'pdf' | 'image';
  /** Pasted notes (kind 'text'). */
  text?: string;
  /** File name in the app's private study-docs folder (kind 'pdf' or 'image'). */
  file?: string;
  bytes?: number;
}

export type StudyToolTask = 'summary' | 'quiz' | 'flashcards' | 'practice_exam';

export type GeneratedResult =
  | { task: 'summary'; result: StudySummary }
  | { task: 'quiz'; result: Quiz }
  | { task: 'flashcards'; result: Flashcards }
  | { task: 'practice_exam'; result: PracticeExam };

/** Something ALLWARD AI made from a material. */
export type Generated = GeneratedResult & {
  id: string;
  materialId: string;
  createdAt: string;
  /** Flashcards: the Study deck they were saved to. */
  deckId?: string;
};

/** One go at a quiz. */
export interface QuizAttempt {
  id: string;
  generatedId: string;
  at: string;
  /** Chosen option per question (-1 = skipped). */
  answers: number[];
  score: number;
  outOf: number;
}

/** The person's answer to one practice exam question, and its AI marking. */
export interface ExamAnswer {
  generatedId: string;
  index: number;
  answer: string;
  marking: Marking | null;
  at: string;
}
