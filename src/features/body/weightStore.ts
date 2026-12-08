import { useLiveQuery } from 'dexie-react-hooks';
import { db, type GymDB } from '../../db/db';
import type { DayKey, WeightEntry } from '../../db/types';

export async function saveWeight(database: GymDB, date: DayKey, kg: number, now = Date.now()): Promise<void> {
  await database.weights.put({ date, kg: Math.round(kg * 100) / 100, updatedAt: now });
}

export async function deleteWeight(database: GymDB, date: DayKey): Promise<void> {
  await database.weights.delete(date);
}

/** All weigh-ins, oldest first; undefined while loading. */
export function useWeights(): WeightEntry[] | undefined {
  return useLiveQuery(() => db.weights.orderBy('date').toArray());
}
