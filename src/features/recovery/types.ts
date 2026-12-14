import type { DateKey } from '@/utilities/dates';

/** Daily body check-in. All ratings 1–5. */
export interface CheckIn {
  id: string;
  createdAt: string;
  date: DateKey;
  /** 1 = no soreness … 5 = very sore */
  soreness: number;
  /** 1 = fresh … 5 = exhausted */
  fatigue: number;
  /** 1 = flat … 5 = full of energy */
  energy: number;
  /** 1 = very stressed … 5 = calm (optional) */
  mood: number | null;
  restDay: boolean;
  sorePlaces?: string[];
  notes?: string;
}

export type InjuryStatus = 'active' | 'recovering' | 'resolved';

export interface InjuryNote {
  id: string;
  date: DateKey;
  /** 0 (no pain) … 10 (worst) */
  pain: number | null;
  text: string;
}

export interface Injury {
  id: string;
  createdAt: string;
  name: string;
  area: string;
  startDate: DateKey;
  status: InjuryStatus;
  resolvedDate?: DateKey | null;
  /** Advice from a physio/doctor, recorded by the user. ALLWARD never diagnoses. */
  professionalAdvice?: string;
  rehabExercises: string[];
  notes: InjuryNote[];
}

export const BODY_AREAS = ['Neck', 'Shoulders', 'Upper back', 'Lower back', 'Chest', 'Arms', 'Wrists/hands', 'Hips', 'Glutes', 'Quads', 'Hamstrings', 'Knees', 'Calves', 'Ankles/feet'];
