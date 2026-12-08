import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Workout } from '../../db/types';
import { getActiveWorkout } from './workoutStore';

/** null = no workout running, undefined = loading */
export function useActiveWorkout(): Workout | null | undefined {
  return useLiveQuery(async () => (await getActiveWorkout(db)) ?? null);
}
