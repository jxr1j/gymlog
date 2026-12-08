import type { Equipment } from '../domain/equipment';
import type { MuscleGroup } from '../domain/muscles';

export type { Equipment, MuscleGroup };

export interface Exercise {
  /** 'fedb:<source id>' | 'x:<slug>' (built-in addition) | 'c:<uuid>' (user-created) */
  id: string;
  name: string;
  equipment: Equipment;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  /** created by the user */
  custom: boolean;
  /** built-in exercise changed by the user: never overwritten by seeding */
  edited?: boolean;
  /** persistent note, e.g. seat setting */
  note?: string;
  /** rest time for this exercise in seconds */
  restSec?: number;
}

/** Built-in exercise as shipped in src/data/exercises.json */
export type SeedExercise = Pick<Exercise, 'id' | 'name' | 'equipment' | 'primary' | 'secondary'>;

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  sets: number;
  repsMin?: number;
  repsMax?: number;
  supersetId?: string;
}

export interface Routine {
  id: string;
  name: string;
  exercises: RoutineExercise[];
  updatedAt: number;
}

export type SetType = 'warmup' | 'normal' | 'drop' | 'failure';

export interface WorkoutSet {
  id: string;
  type: SetType;
  weight: number | null;
  reps: number | null;
  rpe?: number | null;
  done: boolean;
  doneAt?: number;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  supersetId?: string;
  /** rep target copied from the routine */
  repsMin?: number;
  repsMax?: number;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  name: string;
  routineId?: string;
  status: 'active' | 'done';
  startedAt: number;
  endedAt?: number;
  exercises: WorkoutExercise[];
  /** derived from exercises, indexed for "last time" lookups */
  exerciseIds: string[];
}

export interface Settings {
  defaultRestSec: number;
  weightStep: number;
  sound: boolean;
  vibrate: boolean;
  lastBackupAt?: number;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultRestSec: 120,
  weightStep: 2.5,
  sound: true,
  vibrate: true,
};

export interface SplitConfig {
  routineIds: string[];
  nextIndex: number;
}

export interface RestTimerState {
  endsAt: number;
  durationSec: number;
}

export interface KvEntry {
  key: string;
  value: unknown;
}
