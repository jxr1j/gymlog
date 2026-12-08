import { describe, expect, it } from 'vitest';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../db/types';
import { addExercises, nextSet, prefillSets, previousSets, swapExercise } from './workoutEdit';

let n = 0;
const makeId = () => `id${++n}`;
const s = (weight: number | null, reps: number | null, partial: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: makeId(),
  type: 'normal',
  weight,
  reps,
  done: false,
  ...partial,
});
const done = (weight: number | null, reps: number | null, partial: Partial<WorkoutSet> = {}) => s(weight, reps, { done: true, ...partial });

function w(id: string, startedAt: number, status: Workout['status'], exercises: [string, WorkoutSet[]][]): Workout {
  return {
    id,
    name: id,
    status,
    startedAt,
    exercises: exercises.map(([exerciseId, sets]) => ({ id: makeId(), exerciseId, sets })),
    exerciseIds: exercises.map(([e]) => e),
  };
}

const history = [
  w('old', 100, 'done', [['bench', [done(80, 8)]]]),
  w('last', 200, 'done', [['bench', [done(60, 10, { type: 'warmup' }), done(85, 8), done(85, 7)]], ['bench', [done(50, 15)]]]),
  w('active', 300, 'active', [['bench', [done(90, 5)]]]),
];

describe('previousSets', () => {
  it('returns the completed sets of the latest earlier completed workout', () => {
    expect(previousSets(history, 'bench', 300)?.map((x) => [x.type, x.weight, x.reps])).toEqual([
      ['warmup', 60, 10],
      ['normal', 85, 8],
      ['normal', 85, 7],
    ]);
    expect(previousSets(history, 'bench', 150)?.map((x) => x.weight)).toEqual([80]);
  });

  it('returns undefined for exercises never done before', () => {
    expect(previousSets(history, 'curl', 300)).toBeUndefined();
    expect(previousSets(history, 'bench', 50)).toBeUndefined();
  });

  it('skips the workout being edited', () => {
    expect(previousSets(history, 'bench', 250, 'last')?.map((x) => x.weight)).toEqual([80]);
  });
});

describe('prefillSets', () => {
  it('copies type, weight and reps by position into empty open sets', () => {
    const prev = previousSets(history, 'bench', 300);
    const sets = [s(null, null), s(null, null), s(100, null), s(null, null), done(null, 5)];
    const r = prefillSets(sets, prev);
    expect(r.map((x) => [x.type, x.weight, x.reps])).toEqual([
      ['warmup', 60, 10],
      ['normal', 85, 8],
      ['normal', 100, null],
      ['normal', null, null],
      ['normal', null, 5],
    ]);
    expect(r.map((x) => x.done)).toEqual([false, false, false, false, true]);
    expect(r[0].id).toBe(sets[0].id);
  });

  it('leaves sets unchanged without history', () => {
    const sets = [s(null, null)];
    expect(prefillSets(sets, undefined)).toEqual(sets);
  });
});

describe('nextSet', () => {
  it('copies weight and reps of the last set in the exercise as a normal open set', () => {
    const r = nextSet([done(100, 5), s(102.5, 4, { type: 'drop' })], undefined, makeId);
    expect(r).toMatchObject({ type: 'normal', weight: 102.5, reps: 4, done: false });
  });

  it('falls back to the previous workout at the same position', () => {
    const prev = [done(60, 10), done(85, 8)];
    expect(nextSet([s(null, null)], prev, makeId)).toMatchObject({ weight: 85, reps: 8 });
    expect(nextSet([], prev, makeId)).toMatchObject({ weight: 60, reps: 10 });
    expect(nextSet([], undefined, makeId)).toMatchObject({ weight: null, reps: null });
  });
});

describe('swapExercise and addExercises', () => {
  it('swaps keeping the set count and superset, resetting values from the new history', () => {
    const we: WorkoutExercise = { id: 'we', exerciseId: 'curl', supersetId: 'x', sets: [done(20, 10), s(20, 10)] };
    const r = swapExercise(we, 'bench', previousSets(history, 'bench', 300), makeId);
    expect(r).toMatchObject({ id: 'we', exerciseId: 'bench', supersetId: 'x' });
    expect(r.sets.map((x) => [x.weight, x.reps, x.done])).toEqual([
      [60, 10, false],
      [85, 8, false],
    ]);
  });

  it('adds exercises with as many sets as last time (default 3), prefilled', () => {
    const r = addExercises([], ['bench', 'curl'], (id) => previousSets(history, id, 300), makeId);
    expect(r.map((e) => [e.exerciseId, e.sets.length])).toEqual([
      ['bench', 3],
      ['curl', 3],
    ]);
    expect(r[0].sets[1]).toMatchObject({ weight: 85, reps: 8, done: false });
  });
});
