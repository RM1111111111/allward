import type { DateKey } from '@/utilities/dates';

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'glutes' | 'core' | 'fullBody' | 'cardio';

export const MUSCLE_GROUPS: { value: MuscleGroup; label: string }[] = [
  { value: 'chest', label: 'Chest' }, { value: 'back', label: 'Back' }, { value: 'shoulders', label: 'Shoulders' },
  { value: 'arms', label: 'Arms' }, { value: 'legs', label: 'Legs' }, { value: 'glutes', label: 'Glutes' },
  { value: 'core', label: 'Core' }, { value: 'fullBody', label: 'Full body' }, { value: 'cardio', label: 'Cardio' },
];

/** weight = load × reps; bodyweight = reps (optional added load); time = seconds per set. */
export type ExerciseKind = 'weight' | 'bodyweight' | 'time';

export interface Exercise {
  id: string;
  name: string;
  muscle: MuscleGroup;
  kind: ExerciseKind;
  custom: boolean;
  /** Your own how-to notes (custom exercises). */
  notes?: string;
}

export interface GymSet {
  /** Stored in kilograms. */
  weight: number | null;
  reps: number | null;
  /** For time-based exercises. */
  seconds?: number | null;
  done: boolean;
}

export interface WorkoutExercise {
  exerciseId: string;
  sets: GymSet[];
}

export interface Workout {
  id: string;
  createdAt: string;
  date: DateKey;
  name: string;
  startedAt: string;
  /** null while the workout is in progress. */
  endedAt: string | null;
  exercises: WorkoutExercise[];
  notes?: string;
  routineId?: string | null;
}

export interface RoutineExercise {
  exerciseId: string;
  sets: number;
  reps: number;
}

export interface Routine {
  id: string;
  createdAt: string;
  name: string;
  exercises: RoutineExercise[];
}

export type WeightUnit = 'kg' | 'lb';
