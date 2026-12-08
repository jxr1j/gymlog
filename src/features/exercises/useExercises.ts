import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Exercise } from '../../db/types';

/** All exercises sorted by name; undefined while loading. */
export function useExercises(): Exercise[] | undefined {
  return useLiveQuery(async () => (await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'en')));
}

export function exercisePath(id: string): string {
  return `/exercises/${encodeURIComponent(id)}`;
}

/** Number of workouts and routines that reference the exercise. */
export async function exerciseUsage(id: string): Promise<number> {
  const workouts = await db.workouts.where('exerciseIds').equals(id).count();
  const routines = await db.routines.filter((r) => r.exercises.some((e) => e.exerciseId === id)).count();
  return workouts + routines;
}
