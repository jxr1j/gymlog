import { db } from './db';
import { seedExercises, seedHash } from './seed';
import type { SeedExercise } from './types';

/** The shipped exercise library, loaded on demand to keep the start bundle small. */
export async function loadSeed(): Promise<SeedExercise[]> {
  return (await import('../data/exercises.json')).default as SeedExercise[];
}

let ready: Promise<void> | undefined;

/** Seeds the exercise library and asks the browser to keep our data. Safe to call repeatedly. */
export function initDb(): Promise<void> {
  ready ??= (async () => {
    const seed = await loadSeed();
    await seedExercises(db, seed, seedHash(seed));
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist().catch(() => false);
    }
  })();
  return ready;
}
