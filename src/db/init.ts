import seedData from '../data/exercises.json';
import { db } from './db';
import { seedExercises, seedHash } from './seed';
import type { SeedExercise } from './types';

const seed = seedData as SeedExercise[];

let ready: Promise<void> | undefined;

/** Seeds the exercise library and asks the browser to keep our data. Safe to call repeatedly. */
export function initDb(): Promise<void> {
  ready ??= (async () => {
    await seedExercises(db, seed, seedHash(seed));
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist().catch(() => false);
    }
  })();
  return ready;
}
