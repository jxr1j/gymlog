import { getKv, setKv, type GymDB } from './db';
import type { Exercise, SeedExercise } from './types';

/**
 * Adds missing built-in exercises and refreshes unedited ones whenever the
 * shipped seed changes. User-edited (`edited`) and custom exercises are never touched.
 */
export async function seedExercises(database: GymDB, seed: SeedExercise[], version: string | number): Promise<void> {
  await database.transaction('rw', database.exercises, database.kv, async () => {
    if ((await getKv(database, 'seedVersion')) === version) return;
    const existing = new Map((await database.exercises.bulkGet(seed.map((s) => s.id))).flatMap((e) => (e ? [[e.id, e]] : [])));
    const toPut: Exercise[] = [];
    for (const s of seed) {
      const current = existing.get(s.id);
      if (current?.edited || current?.custom) continue;
      toPut.push({ ...current, ...s, custom: false });
    }
    await database.exercises.bulkPut(toPut);
    await setKv(database, 'seedVersion', version);
  });
}

/** Cheap, stable content hash so the seed version changes whenever exercises.json does. */
export function seedHash(seed: SeedExercise[]): string {
  const text = JSON.stringify(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${seed.length}-${(h >>> 0).toString(16)}`;
}
