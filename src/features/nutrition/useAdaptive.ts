import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../../db/db';
import type { DayKey, WeightEntry } from '../../db/types';
import { ADAPTIVE, adaptiveNeed, type AdaptiveResult, type DayIntake } from '../../lib/adaptive';
import { addDays } from '../../lib/days';
import { entryNutrients } from './foodStore';

/** kcal of every complete day between `from` and `to`. */
export async function completeDayIntakes(from: DayKey, to: DayKey): Promise<DayIntake[]> {
  const [logs, entries] = await Promise.all([
    db.days.where('date').between(from, to, true, true).toArray(),
    db.foodEntries.where('date').between(from, to, true, true).toArray(),
  ]);
  const complete = new Set(logs.filter((d) => d.complete).map((d) => d.date));
  const kcal = new Map<DayKey, number>();
  for (const e of entries) if (complete.has(e.date)) kcal.set(e.date, (kcal.get(e.date) ?? 0) + entryNutrients(e).kcal);
  return [...complete].sort().map((date) => ({ date, kcal: kcal.get(date) ?? 0 }));
}

/** Live adaptive need for `today`; undefined while loading. */
export function useAdaptive(weights: WeightEntry[] | undefined, today: DayKey): AdaptiveResult | undefined {
  // windows of the last 7 days reach back 28 + 6 days
  const from = addDays(today, -(ADAPTIVE.windowDays + ADAPTIVE.smoothDays - 2));
  const intakes = useLiveQuery(() => completeDayIntakes(from, today), [from, today]);
  return useMemo(() => (intakes && weights ? adaptiveNeed(intakes, weights, today) : undefined), [intakes, weights, today]);
}
