import { addDays, rangeKeys, type DateKey } from '@/utilities/dates';
import { average, sum } from '@/utilities/format';
import type { FoodLog, Macros, MealType, WaterLog } from './types';

export function scaleMacros(m: Macros, servings: number): Macros {
  const r = (n: number | null) => (n === null ? null : Math.round(n * servings * 10) / 10);
  return { calories: Math.round(m.calories * servings), protein: r(m.protein), carbs: r(m.carbs), fat: r(m.fat) };
}

export interface DayTotals { calories: number; protein: number; carbs: number; fat: number; items: number }

export function dayTotals(logs: FoodLog[], date: DateKey, meal?: MealType): DayTotals {
  const xs = logs.filter((l) => l.date === date && (!meal || l.meal === meal));
  return {
    calories: sum(xs.map((l) => l.calories)),
    protein: Math.round(sum(xs.map((l) => l.protein ?? 0)) * 10) / 10,
    carbs: Math.round(sum(xs.map((l) => l.carbs ?? 0)) * 10) / 10,
    fat: Math.round(sum(xs.map((l) => l.fat ?? 0)) * 10) / 10,
    items: xs.length,
  };
}

/** Energy from macros using 4/4/9 kcal per gram — shown as a hint when the user leaves calories blank. */
export function caloriesFromMacros(p: number | null, c: number | null, f: number | null): number | null {
  if (p === null && c === null && f === null) return null;
  return Math.round((p ?? 0) * 4 + (c ?? 0) * 4 + (f ?? 0) * 9);
}

export function waterOn(water: WaterLog[], date: DateKey): number {
  return water.find((w) => w.date === date)?.ml ?? 0;
}

export function caloriesSeries(logs: FoodLog[], today: DateKey, days = 7) {
  return rangeKeys(addDays(today, -(days - 1)), today).map((d) => ({ date: d, calories: dayTotals(logs, d).calories }));
}

/** Average over days that have at least one entry (empty days aren't counted as zero). */
export function averageCalories(logs: FoodLog[], from: DateKey, to: DateKey): number | null {
  const days = rangeKeys(from, to).filter((d) => logs.some((l) => l.date === d));
  return average(days.map((d) => dayTotals(logs, d).calories));
}

export function loggedDayStreak(logs: FoodLog[], today: DateKey): number {
  const days = new Set(logs.map((l) => l.date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/** Most recently logged distinct foods, for one-tap re-logging. */
export function recentFoods(logs: FoodLog[], limit = 8): FoodLog[] {
  const seen = new Set<string>();
  const out: FoodLog[] = [];
  for (const l of [...logs].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))) {
    const k = l.name.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(l);
    if (out.length >= limit) break;
  }
  return out;
}

export function validateFood(input: { name: string; calories: number | null; servings: number | null }): string | null {
  if (!input.name.trim()) return 'Give the food a name.';
  if (input.calories === null) return 'Enter the calories (or fill in protein, carbs and fat and tap “Use”).';
  if (!input.servings || input.servings <= 0) return 'Servings must be more than 0.';
  return null;
}
