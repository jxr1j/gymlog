import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { GymDB, newId } from '../../db/db';
import type { Routine } from '../../db/types';
import { createRoutine, deleteRoutine } from '../routines/routineStore';
import { getSplit, saveSplit } from '../split/splitStore';
import { createWorkoutFromRoutine } from './createWorkout';
import { NoCompletedSetsError, discardWorkout, finishWorkout, getActiveWorkout, startWorkout } from './workoutStore';

let database: GymDB;
afterEach(async () => {
  await database?.delete();
});

async function setup() {
  database = new GymDB(`test-${crypto.randomUUID()}`);
  const routine = (id: string): Routine => ({
    id,
    name: id,
    updatedAt: 0,
    exercises: [{ id: newId(), exerciseId: 'bench', sets: 2 }],
  });
  const [a, b, c] = [routine('A'), routine('B'), routine('C')];
  await database.routines.bulkAdd([a, b, c]);
  await saveSplit(database, { routineIds: ['A', 'B', 'C'], nextIndex: 0 });
  return { a, b, c };
}

describe('workoutStore', () => {
  it('never creates a second active workout', async () => {
    const { a, b } = await setup();
    const first = await startWorkout(database, createWorkoutFromRoutine(a, 1, newId));
    const second = await startWorkout(database, createWorkoutFromRoutine(b, 2, newId));
    expect(second.id).toBe(first.id);
    expect(await database.workouts.where('status').equals('active').count()).toBe(1);
    expect((await getActiveWorkout(database))?.id).toBe(first.id);
  });

  it('finishing keeps only completed sets and advances the split after the trained routine', async () => {
    const { b } = await setup();
    const w = await startWorkout(database, createWorkoutFromRoutine(b, 1000, newId));
    w.exercises[0].sets[0] = { ...w.exercises[0].sets[0], weight: 80, reps: 8, done: true };
    w.exercises[0].sets[1] = { ...w.exercises[0].sets[1], weight: 80, reps: 6, done: false };
    await database.workouts.put(w);

    const done = await finishWorkout(database, w.id, 5000);
    expect(done.status).toBe('done');
    expect(done.endedAt).toBe(5000);
    expect(done.exercises[0].sets).toHaveLength(1);
    expect((await getSplit(database)).nextIndex).toBe(2);
    expect(await getActiveWorkout(database)).toBeUndefined();
  });

  it('refuses to finish without a completed set and keeps the workout active', async () => {
    const { a } = await setup();
    const w = await startWorkout(database, createWorkoutFromRoutine(a, 1, newId));
    await expect(finishWorkout(database, w.id, 2)).rejects.toBeInstanceOf(NoCompletedSetsError);
    expect((await database.workouts.get(w.id))?.status).toBe('active');
    expect((await getSplit(database)).nextIndex).toBe(0);
  });

  it('discarding deletes the workout and leaves the split alone', async () => {
    const { a } = await setup();
    const w = await startWorkout(database, createWorkoutFromRoutine(a, 1, newId));
    await discardWorkout(database, w.id);
    expect(await database.workouts.count()).toBe(0);
    expect((await getSplit(database)).nextIndex).toBe(0);
  });

  it('deleting a routine removes it from the split', async () => {
    await setup();
    await saveSplit(database, { routineIds: ['A', 'B', 'C'], nextIndex: 2 });
    await deleteRoutine(database, 'A');
    const split = await getSplit(database);
    expect(split.routineIds).toEqual(['B', 'C']);
    expect(split.routineIds[split.nextIndex]).toBe('C');
    expect(await database.routines.get('A')).toBeUndefined();
  });

  it('creates routines with a trimmed name and no exercises', async () => {
    await setup();
    const r = await createRoutine(database, '  Legs ');
    expect(await database.routines.get(r.id)).toMatchObject({ name: 'Legs', exercises: [] });
  });
});
