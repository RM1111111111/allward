import type { DateKey } from '@/utilities/dates';
import type { TimerState } from '@/utilities/timer';

export interface Subject {
  id: string;
  createdAt: string;
  name: string;
  color: string;
  /** Optional weekly study target in minutes. */
  weeklyTargetMin: number | null;
  archived: boolean;
}

export interface StudySession {
  id: string;
  createdAt: string;
  subjectId: string | null;
  date: DateKey;
  minutes: number;
  note?: string;
  source: 'timer' | 'manual';
  /** Timer sessions: times the person left ALLWARD (only when "Stay in ALLWARD" was on). */
  leftCount?: number;
  /** Timer sessions: whole minutes away from ALLWARD. */
  awayMin?: number;
}

export type AssessmentKind = 'assignment' | 'test' | 'exam' | 'quiz' | 'project';

export const ASSESSMENT_KINDS: { value: AssessmentKind; label: string }[] = [
  { value: 'assignment', label: 'Assignment' },
  { value: 'test', label: 'Test' },
  { value: 'exam', label: 'Exam' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'project', label: 'Project' },
];

export interface Assessment {
  id: string;
  createdAt: string;
  subjectId: string | null;
  title: string;
  kind: AssessmentKind;
  due: DateKey;
  done: boolean;
  /** Mark received, e.g. 42 … */
  score: number | null;
  /** … out of 50. */
  outOf: number | null;
  /** Weight toward the subject grade, in percent (optional). */
  weight: number | null;
  notes?: string;
}

export interface FlashDeck {
  id: string;
  createdAt: string;
  name: string;
  subjectId: string | null;
}

export interface FlashCard {
  id: string;
  createdAt: string;
  deckId: string;
  front: string;
  back: string;
  /** Spaced-repetition state (SM-2 style). */
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  due: DateKey;
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface ActiveStudyTimer {
  timer: TimerState;
  subjectId: string | null;
}
