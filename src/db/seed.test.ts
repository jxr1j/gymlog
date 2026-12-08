import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { GymDB, getKv } from './db';
import { seedExercises } from './seed';
import type { Exercise, SeedExercise } from './types';

const seedV1: SeedExercise[] = [
  { id: 'fedb:a', name: 'Bench Press (Barbell)', equipment: 'barbell', primary: ['chest'], secondary: ['triceps'] },
  { id: 'fedb:b', name: 'Barbell Curl', equipment: 'barbell', primary: ['biceps'], secondary: [] },
];

let database: GymDB;
function freshDb() {
  database = new GymDB(`test-${crypto.randomUUID()}`);
  return database;
}
afterEach(async () => {
  await database?.delete();
});

describe('seedExercises', () => {
  it('adds all exercises to an empty database and stores the version', async () => {
    const d = freshDb();
    await seedExercises(d, seedV1, 1);
    const all = await d.exercises.toArray();
    expect(all).toHaveLength(2);
    expect(all.every((e) => e.custom === false)).toBe(true);
    expect(await getKv(d, 'seedVersion')).toBe(1);
  });

  it('does nothing when the version is unchanged', async () => {
    const d = freshDb();
    await seedExercises(d, seedV1, 1);
    await d.exercises.update('fedb:b', { name: 'Changed Locally' });
    await seedExercises(d, seedV1, 1);
    expect((await d.exercises.get('fedb:b'))?.name).toBe('Changed Locally');
  });

  it('updates unedited built-ins on a new version and keeps edited and custom exercises', async () => {
    const d = freshDb();
    await seedExercises(d, seedV1, 1);
    await d.exercises.update('fedb:a', { primary: ['triceps'], edited: true });
    await d.exercises.update('fedb:b', { note: 'Bank 3' });
    const custom: Exercise = { id: 'c:1', name: 'My Row', equipment: 'cable', primary: ['lats'], secondary: [], custom: true };
    await d.exercises.add(custom);

    const seedV2: SeedExercise[] = [
      { ...seedV1[0], primary: ['chest'], secondary: ['frontDelts'] },
      { ...seedV1[1], secondary: ['forearms'] },
      { id: 'x:new', name: 'New One', equipment: 'machine', primary: ['quads'], secondary: [] },
    ];
    await seedExercises(d, seedV2, 2);

    const a = await d.exercises.get('fedb:a');
    const b = await d.exercises.get('fedb:b');
    expect(a?.primary).toEqual(['triceps']);
    expect(b?.secondary).toEqual(['forearms']);
    expect(b?.note).toBe('Bank 3');
    expect(await d.exercises.get('c:1')).toEqual(custom);
    expect(await d.exercises.get('x:new')).toBeDefined();
    expect(await getKv(d, 'seedVersion')).toBe(2);
  });
});
