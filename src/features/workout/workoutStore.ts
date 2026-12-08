import { newId, type GymDB } from '../../db/db';
import type { Routine, Workout } from '../../db/types';
import { normalizeSupersets } from '../routines/supersets';
import { advanceAfterWorkout } from '../split/rotation';
import { getSplit, saveSplit } from '../split/splitStore';
import { createEmptyWorkout, createWorkoutFromRoutine, uniqueExerciseIds } from './createWorkout';
import { prefillSets, previousSets } from './workoutEdit';

export class NoCompletedSetsError extends Error {
  constructor() {
    super('Workout has no completed sets');
    this.name = 'NoCompletedSetsError';
  }
}

export function getActiveWorkout(database: GymDB): Promise<Workout | undefined> {
  return database.workouts.where('status').equals('active').first();
}

/** Starts the workout unless one is already running; returns the running one. */
export async function startWorkout(database: GymDB, workout: Workout): Promise<Workout> {
  return database.transaction('rw', database.workouts, async () => {
    const active = await getActiveWorkout(database);
    if (active) return active;
    await database.workouts.add(workout);
    return workout;
  });
}

/** Stores a workout, keeping the derived exerciseIds index in sync. */
export async function saveWorkout(database: GymDB, workout: Workout): Promise<void> {
  await database.workouts.put({ ...workout, exerciseIds: uniqueExerciseIds(workout.exercises) });
}

export async function discardWorkout(database: GymDB, id: string): Promise<void> {
  await database.workouts.delete(id);
}

export async function deleteWorkout(database: GymDB, id: string): Promise<void> {
  await database.workouts.delete(id);
}

/**
 * Drops sets that were not checked off and exercises left without sets, marks the
 * workout done and moves the split rotation on.
 */
export async function finishWorkout(database: GymDB, id: string, now: number): Promise<Workout> {
  return database.transaction('rw', database.workouts, database.kv, async () => {
    const workout = await database.workouts.get(id);
    if (!workout || workout.status !== 'active') throw new Error('No active workout');
    const pruned = completedOnly(workout);
    if (pruned.exercises.length === 0) throw new NoCompletedSetsError();
    const done: Workout = { ...pruned, status: 'done', endedAt: now };
    await database.workouts.put(done);
    if (workout.routineId) await saveSplit(database, advanceAfterWorkout(await getSplit(database), workout.routineId));
    return done;
  });
}

/** Builds a workout from a routine (or an empty one), prefilled with last time's values, and starts it. */
export async function launchWorkout(database: GymDB, routine: Routine | undefined, now = Date.now()): Promise<Workout> {
  const base = routine ? createWorkoutFromRoutine(routine, now, newId) : createEmptyWorkout(now, newId);
  const history = base.exerciseIds.length ? await database.workouts.where('exerciseIds').anyOf(base.exerciseIds).toArray() : [];
  const workout = {
    ...base,
    exercises: base.exercises.map((we) => ({ ...we, sets: prefillSets(we.sets, previousSets(history, we.exerciseId, now)) })),
  };
  return startWorkout(database, workout);
}

/** Sets that were checked off; exercises without such sets are dropped. */
export function completedOnly(workout: Workout): Workout {
  const exercises = normalizeSupersets(
    workout.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length > 0),
    newId,
  );
  return { ...workout, exercises, exerciseIds: uniqueExerciseIds(exercises) };
}
