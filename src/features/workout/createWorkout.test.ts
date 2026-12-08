import { describe, expect, it } from 'vitest';
import type { Routine } from '../../db/types';
import { createEmptyWorkout, createWorkoutFromRoutine, uniqueExerciseIds } from './createWorkout';

function idMaker() {
  let n = 0;
  return () => `id${++n}`;
}

const routine: Routine = {
  id: 'r1',
  name: 'Chest/Back',
  updatedAt: 0,
  exercises: [
    { id: 're1', exerciseId: 'bench', sets: 3, repsMin: 8, repsMax: 12, supersetId: 's1' },
    { id: 're2', exerciseId: 'row', sets: 2, repsMin: 10, supersetId: 's1' },
    { id: 're3', exerciseId: 'bench', sets: 1 },
  ],
};

describe('createWorkoutFromRoutine', () => {
  const w = createWorkoutFromRoutine(routine, 1000, idMaker());

  it('creates an active workout linked to the routine', () => {
    expect(w).toMatchObject({ name: 'Chest/Back', routineId: 'r1', status: 'active', startedAt: 1000 });
    expect(w.endedAt).toBeUndefined();
  });

  it('creates the target number of empty normal sets per exercise', () => {
    expect(w.exercises.map((e) => e.sets.length)).toEqual([3, 2, 1]);
    for (const set of w.exercises.flatMap((e) => e.sets)) {
      expect(set).toMatchObject({ type: 'normal', weight: null, reps: null, done: false });
    }
  });

  it('copies supersets and rep targets, gives every exercise and set its own id', () => {
    expect(w.exercises.map((e) => e.supersetId)).toEqual(['s1', 's1', undefined]);
    expect(w.exercises[0]).toMatchObject({ exerciseId: 'bench', repsMin: 8, repsMax: 12 });
    const ids = [w.id, ...w.exercises.map((e) => e.id), ...w.exercises.flatMap((e) => e.sets.map((s) => s.id))];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lists each exercise id once', () => {
    expect(w.exerciseIds).toEqual(['bench', 'row']);
    expect(uniqueExerciseIds(w.exercises)).toEqual(['bench', 'row']);
  });
});

describe('createEmptyWorkout', () => {
  it('creates an active workout without exercises or routine', () => {
    const w = createEmptyWorkout(5, idMaker());
    expect(w).toMatchObject({ name: 'Workout', status: 'active', startedAt: 5, exercises: [], exerciseIds: [] });
    expect(w.routineId).toBeUndefined();
  });
});
