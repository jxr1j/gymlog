import type { SetType, WorkoutSet } from '../../db/types';
import type { PrFlags } from '../../lib/calc';

export const SET_TYPE_LABELS: Record<SetType, string> = {
  warmup: 'Aufwärmen',
  normal: 'Normal',
  drop: 'Drop-Satz',
  failure: 'Bis zum Versagen',
};

/** Badge text: W / D / F, or the running number of working sets. */
export function setBadge(sets: WorkoutSet[], index: number): string {
  const s = sets[index];
  if (s.type === 'warmup') return 'W';
  if (s.type === 'drop') return 'D';
  if (s.type === 'failure') return 'F';
  return String(sets.slice(0, index + 1).filter((x) => x.type !== 'warmup').length);
}

export const SET_BADGE_STYLE: Record<SetType, string> = {
  warmup: 'text-amber-300',
  normal: 'text-zinc-200',
  drop: 'text-fuchsia-300',
  failure: 'text-red-400',
};

export function prLabel(f: PrFlags): string {
  return [f.weight && 'Gewicht', f.e1rm && '1RM', f.reps && 'Wdh.'].filter(Boolean).join(' · ');
}
