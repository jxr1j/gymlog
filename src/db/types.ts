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

// ---------- Nutrition and body weight (DB version 2) ----------

/** Local calendar day, "YYYY-MM-DD". */
export type DayKey = string;

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very' | 'extreme';
export type GoalType = 'bulk' | 'maintain' | 'cut';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface Profile {
  heightCm: number;
  birthDate: DayKey;
  sex: Sex;
  activity: ActivityLevel;
}

export interface NutritionGoals {
  goal: GoalType;
  /** kcal added to the daily need, per goal */
  deltas: Record<GoalType, number>;
  /** g protein per kg body weight (1.6–2.4) */
  proteinPerKg: number;
  /** share of calories from fat in % (20–35) */
  fatPercent: number;
  /** which daily need the calorie target is based on */
  needSource: 'formula' | 'adaptive';
  /** manual targets; undefined = calculated */
  overrides: { kcal?: number; protein?: number; carbs?: number; fat?: number };
}

export const DEFAULT_GOALS: NutritionGoals = {
  goal: 'maintain',
  deltas: { bulk: 300, maintain: 0, cut: -500 },
  proteinPerKg: 2,
  fatPercent: 25,
  needSource: 'formula',
  overrides: {},
};

export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Portion {
  id: string;
  /** e.g. "1 Scoop" */
  label: string;
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  brand?: string;
  /** EAN-13 / EAN-8 */
  barcode?: string;
  /** values per 100 g */
  per100: Nutrients;
  portions: Portion[];
  favorite: boolean;
  createdAt: number;
}

/** Amount as entered: grams, or a number of portions. */
export interface Amount {
  grams: number;
  portion?: { label: string; grams: number; count: number };
}

export interface FoodEntry extends Amount {
  id: string;
  date: DayKey;
  meal: MealType;
  foodId?: string;
  /** snapshot at entry time, so later edits of the food don't change history */
  name: string;
  brand?: string;
  per100: Nutrients;
  createdAt: number;
  /**
   * Quick entry without a food ("Restaurant", "Geburtstagskuchen"): `per100` holds
   * the entered totals and `grams` is always 100, so every sum (day, card, adaptive
   * need, CSV) works unchanged. Never has `foodId` or `portion`.
   */
  quick?: true;
}

export interface MealTemplateItem extends Amount {
  foodId: string;
}

export interface MealTemplate {
  id: string;
  name: string;
  items: MealTemplateItem[];
  createdAt: number;
}

export interface DayLog {
  date: DayKey;
  /** all food of the day is logged (used by the adaptive estimate) */
  complete: boolean;
}

export interface WeightEntry {
  date: DayKey;
  kg: number;
  updatedAt: number;
}
