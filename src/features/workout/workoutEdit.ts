import type { Workout, WorkoutExercise, WorkoutSet } from '../../db/types';
import { emptySet } from './createWorkout';

/**
 * Completed sets of the exercise in the latest completed workout started before `before`
 * (first occurrence within that workout). Used for "Vorher" values and prefilling.
 */
export function previousSets(workouts: Workout[], exerciseId: string, before: number, excludeWorkoutId?: string): WorkoutSet[] | undefined {
  let latest: Workout | undefined;
  for (const w of workouts) {
    if (w.status !== 'done' || w.startedAt >= before || w.id === excludeWorkoutId) continue;
    if (!w.exercises.some((e) => e.exerciseId === exerciseId)) continue;
    if (!latest || w.startedAt > latest.startedAt) latest = w;
  }
  const sets = latest?.exercises.find((e) => e.exerciseId === exerciseId)?.sets.filter((s) => s.done);
  return sets && sets.length > 0 ? sets : undefined;
}

/** Fills open, completely empty sets with type, weight and reps of last time at the same position. */
export function prefillSets(sets: WorkoutSet[], prev: WorkoutSet[] | undefined): WorkoutSet[] {
  if (!prev) return sets;
  return sets.map((s, i) => {
    const p = prev[i];
    if (!p || s.done || s.weight !== null || s.reps !== null) return s;
    return { ...s, type: p.type, weight: p.weight, reps: p.reps };
  });
}

/** New set: values of the last set in this exercise, else of last time at the same position. */
export function nextSet(current: WorkoutSet[], prev: WorkoutSet[] | undefined, makeId: () => string): WorkoutSet {
  const last = current[current.length - 1];
  const source = last && (last.weight !== null || last.reps !== null) ? last : prev?.[current.length];
  return { ...emptySet(makeId), weight: source?.weight ?? null, reps: source?.reps ?? null };
}

export function swapExercise(
  we: WorkoutExercise,
  exerciseId: string,
  prev: WorkoutSet[] | undefined,
  makeId: () => string,
): WorkoutExercise {
  const sets = prefillSets(
    we.sets.map(() => emptySet(makeId)),
    prev,
  );
  return { ...we, exerciseId, sets };
}

export function addExercises(
  current: WorkoutExercise[],
  exerciseIds: string[],
  prevOf: (exerciseId: string) => WorkoutSet[] | undefined,
  makeId: () => string,
): WorkoutExercise[] {
  const added = exerciseIds.map((exerciseId) => {
    const prev = prevOf(exerciseId);
    const count = prev?.length ?? 3;
    return { id: makeId(), exerciseId, sets: prefillSets(Array.from({ length: count }, () => emptySet(makeId)), prev) };
  });
  return [...current, ...added];
}
