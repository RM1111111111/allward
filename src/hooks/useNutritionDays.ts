import { useMemo } from 'react';
import { useHealth, useNutrition } from '@/state';
import { averageCaloriesWithHealth, caloriesSeriesWithHealth, nutritionDay } from '@/features/health/logic';
import type { DateKey } from '@/utilities/dates';

/**
 * Food and water per day: the user's own log, with food and drink that other
 * apps wrote to Apple Health / Health Connect filling in days they didn't log
 * here. Their own entries always win (see nutritionDay).
 */
export function useNutritionDays() {
  const logs = useNutrition((s) => s.logs);
  const water = useNutrition((s) => s.water);
  const health = useHealth((s) => s.nutrition);
  const from = useHealth((s) => s.dataFrom);
  return useMemo(() => ({
    day: (date: DateKey) => nutritionDay(logs, water, health, from, date),
    series: (today: DateKey, days = 7) => caloriesSeriesWithHealth(logs, health, from, today, days),
    average: (start: DateKey, end: DateKey) => averageCaloriesWithHealth(logs, health, from, start, end),
    platform: from,
  }), [logs, water, health, from]);
}
