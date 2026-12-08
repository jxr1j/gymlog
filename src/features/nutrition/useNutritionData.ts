import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../../db/db';
import type { DayKey, Food, FoodEntry, MealTemplate } from '../../db/types';
import { addDays } from '../../lib/days';
import { usageStats } from './foodStore';

export function useDayEntries(date: DayKey): FoodEntry[] | undefined {
  return useLiveQuery(() => db.foodEntries.where('date').equals(date).sortBy('createdAt'), [date]);
}

export function useDayLog(date: DayKey) {
  return useLiveQuery(async () => (await db.days.get(date)) ?? { date, complete: false }, [date]);
}

/** All foods sorted by name; undefined while loading. */
export function useFoods(): Food[] | undefined {
  return useLiveQuery(async () => (await db.foods.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'de')));
}

export function useTemplates(): MealTemplate[] | undefined {
  return useLiveQuery(async () => (await db.mealTemplates.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'de')));
}

/** Usage statistics from the last 90 days of entries. */
export function useUsage(today: DayKey) {
  const entries = useLiveQuery(() => db.foodEntries.where('date').aboveOrEqual(addDays(today, -90)).toArray(), [today]);
  return useMemo(() => (entries ? usageStats(entries, today) : undefined), [entries, today]);
}
