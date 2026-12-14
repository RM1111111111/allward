import type { DateKey } from '@/utilities/dates';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snacks' },
];

export interface Macros {
  calories: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

/** One logged food. Values are what the user entered for the portion eaten. */
export interface FoodLog extends Macros {
  id: string;
  createdAt: string;
  date: DateKey;
  meal: MealType;
  name: string;
  servings: number;
  /** Per-serving values (so changing servings rescales). */
  perServing: Macros;
  savedFoodId?: string | null;
}

export interface SavedFood {
  id: string;
  createdAt: string;
  name: string;
  serving: string;
  perServing: Macros;
  favourite: boolean;
}

export interface WaterLog {
  date: DateKey;
  ml: number;
}

export interface NutritionTargets {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  waterMl: number | null;
}

/** Hydration colour used for water progress. */
export const WATER_COLOR = '#38BDF8';
