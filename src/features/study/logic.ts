import { addDays, diffDays, rangeKeys, weekDays, type DateKey } from '@/utilities/dates';
import { sum } from '@/utilities/format';
import type { Assessment, FlashCard, ReviewRating, StudySession } from './types';

export function minutesOn(sessions: StudySession[], date: DateKey): number {
  return sum(sessions.filter((s) => s.date === date).map((s) => s.minutes));
}

export function minutesBetween(sessions: StudySession[], from: DateKey, to: DateKey, subjectId?: string | null): number {
  return sum(sessions.filter((s) => s.date >= from && s.date <= to && (subjectId === undefined || s.subjectId === subjectId)).map((s) => s.minutes));
}

/** Minutes for each day of the Monday-based week containing `date`. */
export function weekSeries(sessions: StudySession[], date: DateKey): { date: DateKey; minutes: number }[] {
  return weekDays(date).map((d) => ({ date: d, minutes: minutesOn(sessions, d) }));
}

/** Consecutive days with study up to today (a still-empty today doesn't break the streak). */
export function dayStreak(dates: Set<DateKey>, today: DateKey): number {
  let d = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function studyStreak(sessions: StudySession[], today: DateKey): number {
  return dayStreak(new Set(sessions.filter((s) => s.minutes > 0).map((s) => s.date)), today);
}

export function daysUntil(due: DateKey, today: DateKey): number {
  return diffDays(today, due);
}

export function countdownLabel(due: DateKey, today: DateKey): string {
  const n = daysUntil(due, today);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n > 1) return `In ${n} days`;
  if (n === -1) return 'Due yesterday';
  return `${-n} days overdue`;
}

export function upcomingAssessments(list: Assessment[], today: DateKey): Assessment[] {
  return list.filter((a) => !a.done).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

export function gradeRatio(a: Assessment): number | null {
  if (a.score === null || a.outOf === null || a.outOf <= 0) return null;
  return a.score / a.outOf;
}

/** Weighted average when every graded item has a weight, otherwise a simple mean. */
export function averageGrade(list: Assessment[]): number | null {
  const graded = list.map((a) => ({ a, r: gradeRatio(a) })).filter((x): x is { a: Assessment; r: number } => x.r !== null);
  if (!graded.length) return null;
  const allWeighted = graded.every((x) => x.a.weight !== null && x.a.weight > 0);
  if (allWeighted) {
    const w = sum(graded.map((x) => x.a.weight as number));
    return sum(graded.map((x) => x.r * (x.a.weight as number))) / w;
  }
  return sum(graded.map((x) => x.r)) / graded.length;
}

export function validateAssessment(input: { title: string; score: number | null; outOf: number | null; weight: number | null }): string | null {
  if (!input.title.trim()) return 'Give it a title.';
  if ((input.score === null) !== (input.outOf === null)) return 'Enter both the mark and what it was out of — or neither.';
  if (input.outOf !== null && input.outOf <= 0) return '“Out of” must be more than zero.';
  if (input.score !== null && input.outOf !== null && input.score > input.outOf * 1.5) return 'That mark looks higher than possible — check it.';
  if (input.weight !== null && (input.weight <= 0 || input.weight > 100)) return 'Weight must be between 1 and 100%.';
  return null;
}

// ── Flashcards: SM-2 style spaced repetition ────────────────────────────────

export function newCardState(today: DateKey) {
  return { ease: 2.5, intervalDays: 0, reps: 0, lapses: 0, due: today };
}

export function isDue(card: FlashCard, today: DateKey): boolean {
  return card.due <= today;
}

export function dueCards(cards: FlashCard[], today: DateKey): FlashCard[] {
  return cards.filter((c) => isDue(c, today)).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/**
 * Next scheduling state after a review.
 * again → relearn tomorrow; hard → small step; good → normal; easy → bigger step.
 */
export function reviewCard(card: FlashCard, rating: ReviewRating, today: DateKey): FlashCard {
  let { ease, intervalDays, reps, lapses } = card;
  if (rating === 'again') {
    lapses += 1;
    reps = 0;
    ease = Math.max(1.3, ease - 0.2);
    intervalDays = 1;
  } else {
    reps += 1;
    if (rating === 'hard') ease = Math.max(1.3, ease - 0.15);
    if (rating === 'easy') ease = ease + 0.15;
    if (reps === 1) intervalDays = rating === 'easy' ? 3 : 1;
    else if (reps === 2) intervalDays = rating === 'hard' ? 3 : rating === 'easy' ? 8 : 6;
    else {
      const mult = rating === 'hard' ? 1.2 : rating === 'easy' ? ease * 1.3 : ease;
      intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * mult));
    }
  }
  intervalDays = Math.min(intervalDays, 365);
  return { ...card, ease: Math.round(ease * 100) / 100, intervalDays, reps, lapses, due: addDays(today, intervalDays) };
}

/** Days in [from, to] with at least one session, for heat/consistency displays. */
export function activeDays(sessions: StudySession[], from: DateKey, to: DateKey): number {
  const set = new Set(sessions.filter((s) => s.minutes > 0).map((s) => s.date));
  return rangeKeys(from, to).filter((d) => set.has(d)).length;
}
