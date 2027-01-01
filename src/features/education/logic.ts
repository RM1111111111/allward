/** AI Study Tools — pure helpers: scoring, weak topics and labels. */
import type { ExamAnswer, Generated, Quiz, QuizAttempt, StudyToolTask } from './types';

export const TOOL_LABEL: Record<StudyToolTask, string> = {
  summary: 'Summary', quiz: 'Quiz', flashcards: 'Flashcards', practice_exam: 'Practice exam',
};
export const TOOL_HINT: Record<StudyToolTask, string> = {
  summary: 'Revision notes and key terms',
  quiz: 'Multiple choice, with explanations',
  flashcards: 'Save them to a deck for spaced review',
  practice_exam: 'Write answers and get AI feedback',
};

/** Pasted notes shorter than this rarely make useful material. */
export const MIN_NOTES_CHARS = 200;
export const MAX_NOTES_CHARS = 60_000;

export function scoreQuiz(quiz: Quiz, answers: number[]): { score: number; outOf: number } {
  const score = quiz.questions.reduce((n, q, i) => n + (answers[i] === q.answerIndex ? 1 : 0), 0);
  return { score, outOf: quiz.questions.length };
}

export interface TopicStat { topic: string; asked: number; missed: number; rate: number }

/**
 * Topics the person gets wrong most, from their quiz attempts and marked exam
 * answers (an exam answer under half marks counts as a miss). Only topics
 * asked at least twice, missed at least once, and missed at least a third of the time.
 */
export function weakTopics(generated: Generated[], attempts: QuizAttempt[], examAnswers: ExamAnswer[], materialId?: string): TopicStat[] {
  const byId = new Map(generated.filter((g) => !materialId || g.materialId === materialId).map((g) => [g.id, g]));
  const stats = new Map<string, { label: string; asked: number; missed: number }>();
  const tally = (topic: string, missed: boolean) => {
    const key = topic.trim().toLowerCase();
    if (!key) return;
    const s = stats.get(key) ?? { label: topic.trim(), asked: 0, missed: 0 };
    s.asked += 1;
    if (missed) s.missed += 1;
    stats.set(key, s);
  };
  for (const a of attempts) {
    const g = byId.get(a.generatedId);
    if (g?.task !== 'quiz') continue;
    g.result.questions.forEach((q, i) => tally(q.topic, a.answers[i] !== q.answerIndex));
  }
  for (const e of examAnswers) {
    const g = byId.get(e.generatedId);
    if (g?.task !== 'practice_exam' || !e.marking) continue;
    const q = g.result.questions[e.index];
    if (q) tally(q.topic, e.marking.score * 2 < e.marking.outOf);
  }
  return [...stats.values()]
    .map((s) => ({ topic: s.label, asked: s.asked, missed: s.missed, rate: s.missed / s.asked }))
    .filter((s) => s.asked >= 2 && s.missed >= 1 && s.rate >= 1 / 3)
    .sort((a, b) => b.rate - a.rate || b.missed - a.missed || a.topic.localeCompare(b.topic))
    .slice(0, 8);
}

/** Best score so far on a quiz, e.g. "Best 8/10". */
export function bestAttempt(attempts: QuizAttempt[], generatedId: string): QuizAttempt | null {
  return attempts.filter((a) => a.generatedId === generatedId).reduce<QuizAttempt | null>((best, a) => (!best || a.score / a.outOf > best.score / best.outOf ? a : best), null);
}

/** Total marks earned and available across the marked answers of a practice exam. */
export function examTotal(answers: ExamAnswer[], generatedId: string): { score: number; outOf: number; marked: number } {
  const marked = answers.filter((a) => a.generatedId === generatedId && a.marking);
  return {
    score: marked.reduce((n, a) => n + a.marking!.score, 0),
    outOf: marked.reduce((n, a) => n + a.marking!.outOf, 0),
    marked: marked.length,
  };
}

/** "Maths notes" from the first line of pasted notes, or a file name. */
export function suggestTitle(source: string): string {
  const first = source.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  const clean = first.replace(/\.(pdf|jpe?g|png|webp|txt)$/i, '').replace(/[_-]+/g, ' ').trim();
  return (clean.length > 60 ? `${clean.slice(0, 57)}…` : clean) || 'Study notes';
}
