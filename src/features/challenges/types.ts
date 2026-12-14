import type { DateKey } from '@/utilities/dates';

export interface ChallengeRule {
  id: string;
  text: string;
}

export interface Challenge {
  id: string;
  createdAt: string;
  name: string;
  description?: string;
  color: string;
  startDate: DateKey;
  durationDays: number;
  rules: ChallengeRule[];
  /** Strict: missing any rule on a day fails the challenge (you can restart). */
  strict: boolean;
  /** date → ids of rules completed that day */
  checks: Record<DateKey, string[]>;
  /** Set when the user gives up or restarts; the challenge then counts as ended. */
  endedAt?: string | null;
  presetId?: string | null;
}

export interface ChallengePreset {
  id: string;
  name: string;
  description: string;
  durationDays: number;
  strict: boolean;
  rules: string[];
  color: string;
}

export const CHALLENGE_PRESETS: ChallengePreset[] = [
  { id: 'preset-75', name: '75-day discipline', description: 'A demanding all-round challenge. Every rule, every day, for 75 days — miss one and you start again.', durationDays: 75, strict: true, color: '#F59E0B',
    rules: ['Two 45-minute workouts (one outdoors)', 'Follow your chosen eating plan', 'Drink your water target', 'Read 10 pages', 'Take a progress photo'] },
  { id: 'preset-study-30', name: '30-day study streak', description: 'Build a revision habit before exams.', durationDays: 30, strict: false, color: '#A78BFA',
    rules: ['Study for at least 60 minutes', 'Review your flashcards'] },
  { id: 'preset-gym-30', name: '30-day gym kickstart', description: 'Train consistently for a month.', durationDays: 30, strict: false, color: '#39F58B',
    rules: ['Train or do active recovery', 'Hit your protein target', 'Sleep at least 7 hours'] },
  { id: 'preset-no-spend', name: 'No-spend week', description: 'Only essentials for 7 days.', durationDays: 7, strict: true, color: '#FACC15',
    rules: ['Spend only on essentials', 'Log every purchase'] },
  { id: 'preset-early', name: '21-day early riser', description: 'Wake up early and own your morning.', durationDays: 21, strict: false, color: '#38BDF8',
    rules: ['Wake up by your target time', 'No phone for the first 30 minutes'] },
  { id: 'preset-detox', name: '14-day digital detox', description: 'Take back your attention.', durationDays: 14, strict: false, color: '#F472B6',
    rules: ['Under 2 hours of social media', 'No screens 30 minutes before bed'] },
];
