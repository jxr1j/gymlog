import Dexie, { type EntityTable } from 'dexie';
import type { DayLog, Exercise, Food, FoodEntry, KvEntry, MealTemplate, Routine, WeightEntry, Workout } from './types';

export class GymDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  workouts!: EntityTable<Workout, 'id'>;
  kv!: EntityTable<KvEntry, 'key'>;
  foods!: EntityTable<Food, 'id'>;
  mealTemplates!: EntityTable<MealTemplate, 'id'>;
  foodEntries!: EntityTable<FoodEntry, 'id'>;
  days!: EntityTable<DayLog, 'date'>;
  weights!: EntityTable<WeightEntry, 'date'>;

  constructor(name = 'gymlog') {
    super(name);
    this.version(1).stores({
      exercises: 'id, name, equipment, *primary',
      routines: 'id, name, updatedAt',
      workouts: 'id, startedAt, status, routineId, *exerciseIds',
      kv: 'key',
    });
    // Version 2 only adds tables for nutrition and body weight; training tables stay as they are.
    this.version(2).stores({
      foods: 'id, name, barcode',
      mealTemplates: 'id, name',
      foodEntries: 'id, date, foodId, createdAt',
      days: 'date',
      weights: 'date',
    });
  }
}

export const db = new GymDB();

export function newId(): string {
  return crypto.randomUUID();
}

export async function getKv<T>(database: GymDB, key: string): Promise<T | undefined> {
  const entry = await database.kv.get(key);
  return entry?.value as T | undefined;
}

export async function setKv<T>(database: GymDB, key: string, value: T): Promise<void> {
  await database.kv.put({ key, value });
}
