/**
 * Generates src/data/exercises.json from free-exercise-db (Unlicense).
 * Usage: npm run exercises [-- path/to/exercises.json]
 */
import { readFile, writeFile } from 'node:fs/promises';
import { buildSeed, type SourceExercise } from './exercise-import/mapping.ts';

export const SOURCE_COMMIT = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4';
const SOURCE_URL = `https://raw.githubusercontent.com/yuhonas/free-exercise-db/${SOURCE_COMMIT}/dist/exercises.json`;
const OUT = new URL('../src/data/exercises.json', import.meta.url);

async function loadSource(): Promise<SourceExercise[]> {
  const localPath = process.argv[2];
  if (localPath) return JSON.parse(await readFile(localPath, 'utf8')) as SourceExercise[];
  const res = await fetch(SOURCE_URL);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${SOURCE_URL}`);
  return (await res.json()) as SourceExercise[];
}

const source = await loadSource();
const seed = buildSeed(source);
await writeFile(OUT, JSON.stringify(seed, null, 1) + '\n');
console.log(`${source.length} source exercises -> ${seed.length} written to src/data/exercises.json`);
