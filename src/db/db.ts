import Dexie, { type EntityTable } from 'dexie';
import type { Exercise, KvEntry, Routine, Workout } from './types';

export class GymDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  routines!: EntityTable<Routine, 'id'>;
  workouts!: EntityTable<Workout, 'id'>;
  kv!: EntityTable<KvEntry, 'key'>;

  constructor(name = 'gymlog') {
    super(name);
    this.version(1).stores({
      exercises: 'id, name, equipment, *primary, custom',
      routines: 'id, name, updatedAt',
      workouts: 'id, startedAt, status, routineId, *exerciseIds',
      kv: 'key',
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
