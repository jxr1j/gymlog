import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { GymDB } from './db';
import type { Exercise, Routine, Workout } from './types';

/** The schema exactly as shipped before nutrition tracking (DB version 1). */
function openV1(name: string) {
  const v1 = new Dexie(name);
  v1.version(1).stores({
    exercises: 'id, name, equipment, *primary',
    routines: 'id, name, updatedAt',
    workouts: 'id, startedAt, status, routineId, *exerciseIds',
    kv: 'key',
  });
  return v1;
}

const exercises: Exercise[] = [
  { id: 'fedb:bench', name: 'Bench Press (Barbell)', equipment: 'barbell', primary: ['chest'], secondary: ['triceps'], custom: false, note: 'Griff eng' },
  { id: 'c:1', name: 'My Press', equipment: 'machine', primary: ['chest'], secondary: [], custom: true, restSec: 90 },
];
const routines: Routine[] = [{ id: 'r1', name: 'Push', updatedAt: 5, exercises: [{ id: 're1', exerciseId: 'fedb:bench', sets: 3, repsMin: 8, repsMax: 12 }] }];
const workouts: Workout[] = [
  {
    id: 'w1',
    name: 'Push',
    routineId: 'r1',
    status: 'done',
    startedAt: 1000,
    endedAt: 4000,
    exerciseIds: ['fedb:bench'],
    exercises: [{ id: 'e1', exerciseId: 'fedb:bench', sets: [{ id: 's1', type: 'normal', weight: 80, reps: 8, done: true, doneAt: 2000 }] }],
  },
  { id: 'w2', name: 'Leer', status: 'active', startedAt: 9000, exerciseIds: ['c:1'], exercises: [{ id: 'e2', exerciseId: 'c:1', sets: [] }] },
];
const kv = [
  { key: 'settings', value: { defaultRestSec: 90, weightStep: 1.25, sound: false, vibrate: true, lastBackupAt: 123 } },
  { key: 'split', value: { routineIds: ['r1'], nextIndex: 0 } },
  { key: 'seedVersion', value: '337-abc' },
];

let n = 0;
const names: string[] = [];
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

describe('schema migration v1 → v2', () => {
  it('keeps every training record unchanged and adds empty nutrition tables', async () => {
    const name = `migration-${n++}`;
    names.push(name);
    const v1 = openV1(name);
    await v1.table('exercises').bulkPut(exercises);
    await v1.table('routines').bulkPut(routines);
    await v1.table('workouts').bulkPut(workouts);
    await v1.table('kv').bulkPut(kv);
    v1.close();

    const db = new GymDB(name);
    await db.open();
    expect(db.verno).toBe(2);
    expect(await db.exercises.orderBy('id').toArray()).toEqual([...exercises].sort((a, b) => a.id.localeCompare(b.id)));
    expect(await db.routines.toArray()).toEqual(routines);
    expect(await db.workouts.orderBy('startedAt').toArray()).toEqual(workouts);
    expect(await db.kv.orderBy('key').toArray()).toEqual([...kv].sort((a, b) => a.key.localeCompare(b.key)));

    // existing indexes still work
    expect((await db.workouts.where('exerciseIds').equals('fedb:bench').toArray()).map((w) => w.id)).toEqual(['w1']);
    expect(await db.workouts.where('status').equals('active').count()).toBe(1);
    expect(await db.exercises.where('primary').equals('chest').count()).toBe(2);

    // new tables exist, are empty and writable
    for (const t of [db.foods, db.mealTemplates, db.foodEntries, db.days, db.weights]) expect(await t.count()).toBe(0);
    await db.weights.put({ date: '2026-12-08', kg: 80.4, updatedAt: 1 });
    await db.foodEntries.put({
      id: 'fe1',
      date: '2026-12-08',
      meal: 'breakfast',
      name: 'Haferflocken',
      per100: { kcal: 370, protein: 13, carbs: 59, fat: 7 },
      grams: 80,
      createdAt: 1,
    });
    expect(await db.foodEntries.where('date').equals('2026-12-08').count()).toBe(1);
    expect(await db.workouts.count()).toBe(2);
    db.close();

    // opening again (already v2) changes nothing
    const again = new GymDB(name);
    expect(await again.workouts.count()).toBe(2);
    expect(await again.weights.get('2026-12-08')).toMatchObject({ kg: 80.4 });
    again.close();
  });

  it('creates a fresh database directly at version 2', async () => {
    const name = `fresh-${n++}`;
    names.push(name);
    const db = new GymDB(name);
    await db.open();
    expect(db.verno).toBe(2);
    expect(db.tables.map((t) => t.name).sort()).toEqual(['days', 'exercises', 'foodEntries', 'foods', 'kv', 'mealTemplates', 'routines', 'weights', 'workouts']);
    db.close();
  });
});
