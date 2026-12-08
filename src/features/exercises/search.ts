import type { Equipment, Exercise, MuscleGroup } from '../../db/types';
import { EQUIPMENT_LABELS } from '../../domain/equipment';
import { MUSCLE_LABELS } from '../../domain/muscles';

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface ExerciseQuery {
  text: string;
  muscle?: MuscleGroup;
  equipment?: Equipment;
}

interface Haystack {
  name: string;
  nameWords: string[];
  labelWords: string[];
}

const cache = new WeakMap<Exercise, Haystack>();

function haystack(ex: Exercise): Haystack {
  let h = cache.get(ex);
  if (!h) {
    const name = normalize(ex.name);
    const labels = normalize([EQUIPMENT_LABELS[ex.equipment], ...ex.primary.map((m) => MUSCLE_LABELS[m])].join(' '));
    h = { name, nameWords: name.split(' '), labelWords: labels.split(' ') };
    cache.set(ex, h);
  }
  return h;
}

/** 0 = whole word, 1 = word prefix, 2 = prefix across joined words ("pullup" → "pull up"), null = no match */
function tokenScore(token: string, words: string[]): number | null {
  if (words.includes(token)) return 0;
  if (words.some((w) => w.startsWith(token))) return 1;
  for (let i = 0; i < words.length - 1; i++) {
    if (words.slice(i).join('').startsWith(token)) return 2;
  }
  return null;
}

function matchScore(tokens: string[], words: string[]): number | null {
  let total = 0;
  for (const t of tokens) {
    const s = tokenScore(t, words);
    if (s === null) return null;
    total += s;
  }
  return total;
}

/**
 * Every query word must start a word of the exercise name (hyphens/spaces ignored),
 * or every word must start a word of its German equipment/primary-muscle labels.
 * Order: name starts with the query, then name matches (whole words before prefixes),
 * then label matches. Muscle filter uses primary muscles only.
 */
export function filterExercises(list: Exercise[], query: ExerciseQuery): Exercise[] {
  const q = normalize(query.text);
  const tokens = q ? q.split(' ') : [];
  const ranked: { ex: Exercise; group: number; score: number; i: number }[] = [];

  list.forEach((ex, i) => {
    if (query.muscle && !ex.primary.includes(query.muscle)) return;
    if (query.equipment && ex.equipment !== query.equipment) return;
    if (tokens.length === 0) {
      ranked.push({ ex, group: 0, score: 0, i });
      return;
    }
    const h = haystack(ex);
    const nameScore = matchScore(tokens, h.nameWords);
    if (nameScore !== null) {
      ranked.push({ ex, group: h.name.startsWith(q) ? 0 : 1, score: nameScore, i });
      return;
    }
    const labelScore = matchScore(tokens, h.labelWords);
    if (labelScore !== null) ranked.push({ ex, group: 2, score: labelScore, i });
  });

  return ranked.sort((a, b) => a.group - b.group || a.score - b.score || a.i - b.i).map((r) => r.ex);
}

export function findDuplicateName(list: Exercise[], name: string, ignoreId?: string): Exercise | undefined {
  const key = normalize(name);
  if (!key) return undefined;
  return list.find((e) => e.id !== ignoreId && normalize(e.name) === key);
}
