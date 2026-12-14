import type { HabitFrequency, Routine } from '@/features/habits/types';
import type { RoutineExercise } from '@/features/gym/types';
import type { TrackerType, Aggregate, TrackerGoal } from '@/features/trackers/types';

export type TemplateKind = 'habits' | 'gym' | 'challenge' | 'budgets' | 'trackers';

export const TEMPLATE_KINDS: { value: TemplateKind; label: string; feature: 'habits' | 'gym' | 'challenges' | 'finances' | 'customTrackers' }[] = [
  { value: 'habits', label: 'Routines', feature: 'habits' },
  { value: 'gym', label: 'Workouts', feature: 'gym' },
  { value: 'challenge', label: 'Challenges', feature: 'challenges' },
  { value: 'budgets', label: 'Budgets', feature: 'finances' },
  { value: 'trackers', label: 'Trackers', feature: 'customTrackers' },
];

export interface HabitsPayload { habits: { name: string; routine: Routine; frequency: HabitFrequency; color: string }[] }
export interface GymPayload { routines: { name: string; exercises: RoutineExercise[] }[] }
export interface ChallengePayload { name: string; description: string; durationDays: number; strict: boolean; rules: string[]; color: string }
/** Shares of a monthly total the user chooses when applying. categoryId null = overall cap. */
export interface BudgetsPayload { shares: { categoryId: string; share: number }[] }
export interface TrackersPayload { trackers: { name: string; type: TrackerType; unit?: string; aggregate: Aggregate; goal: TrackerGoal | null; color: string }[] }

export type TemplatePayload =
  | { kind: 'habits'; data: HabitsPayload }
  | { kind: 'gym'; data: GymPayload }
  | { kind: 'challenge'; data: ChallengePayload }
  | { kind: 'budgets'; data: BudgetsPayload }
  | { kind: 'trackers'; data: TrackersPayload };

export type Template = TemplatePayload & {
  id: string;
  name: string;
  description: string;
  builtIn: boolean;
  createdAt?: string;
};
