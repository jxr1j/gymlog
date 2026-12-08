import type { Routine, Workout, WorkoutExercise, WorkoutSet } from '../../db/types';

export function emptySet(makeId: () => string): WorkoutSet {
  return { id: makeId(), type: 'normal', weight: null, reps: null, done: false };
}

export function uniqueExerciseIds(exercises: Pick<WorkoutExercise, 'exerciseId'>[]): string[] {
  return [...new Set(exercises.map((e) => e.exerciseId))];
}

export function createWorkoutFromRoutine(routine: Routine, now: number, makeId: () => string): Workout {
  const exercises: WorkoutExercise[] = routine.exercises.map((re) => {
    const we: WorkoutExercise = {
      id: makeId(),
      exerciseId: re.exerciseId,
      sets: Array.from({ length: Math.max(1, re.sets) }, () => emptySet(makeId)),
    };
    if (re.supersetId) we.supersetId = re.supersetId;
    if (re.repsMin !== undefined) we.repsMin = re.repsMin;
    if (re.repsMax !== undefined) we.repsMax = re.repsMax;
    return we;
  });
  return {
    id: makeId(),
    name: routine.name,
    routineId: routine.id,
    status: 'active',
    startedAt: now,
    exercises,
    exerciseIds: uniqueExerciseIds(exercises),
  };
}

export function createEmptyWorkout(now: number, makeId: () => string): Workout {
  return { id: makeId(), name: 'Workout', status: 'active', startedAt: now, exercises: [], exerciseIds: [] };
}
