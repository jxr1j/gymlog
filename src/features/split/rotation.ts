import type { SplitConfig } from '../../db/types';

export const EMPTY_SPLIT: SplitConfig = { routineIds: [], nextIndex: 0 };

function pointer(split: SplitConfig): number {
  const n = split.routineIds.length;
  return n === 0 ? 0 : ((split.nextIndex % n) + n) % n;
}

export function nextRoutineId(split: SplitConfig): string | undefined {
  return split.routineIds[pointer(split)];
}

export function skipNext(split: SplitConfig): SplitConfig {
  const n = split.routineIds.length;
  if (n === 0) return split;
  return { ...split, nextIndex: (pointer(split) + 1) % n };
}

/** After finishing a workout of `routineId`, the routine after it in the split is next. */
export function advanceAfterWorkout(split: SplitConfig, routineId: string | undefined): SplitConfig {
  const pos = routineId ? split.routineIds.indexOf(routineId) : -1;
  if (pos < 0) return split;
  return { ...split, nextIndex: (pos + 1) % split.routineIds.length };
}

export function setNext(split: SplitConfig, routineId: string): SplitConfig {
  const pos = split.routineIds.indexOf(routineId);
  return pos < 0 ? split : { ...split, nextIndex: pos };
}

export function addToSplit(split: SplitConfig, routineId: string): SplitConfig {
  if (split.routineIds.includes(routineId)) return split;
  return { routineIds: [...split.routineIds, routineId], nextIndex: pointer(split) };
}

export function removeFromSplit(split: SplitConfig, routineId: string): SplitConfig {
  const pos = split.routineIds.indexOf(routineId);
  if (pos < 0) return split;
  const routineIds = split.routineIds.filter((id) => id !== routineId);
  if (routineIds.length === 0) return EMPTY_SPLIT;
  const cur = pointer(split);
  const nextIndex = pos < cur ? cur - 1 : cur % routineIds.length;
  return { routineIds, nextIndex };
}

export function reorderSplit(split: SplitConfig, routineIds: string[]): SplitConfig {
  const next = nextRoutineId(split);
  return { routineIds, nextIndex: Math.max(0, next ? routineIds.indexOf(next) : 0) };
}

/** Removes routines that no longer exist. */
export function cleanSplit(split: SplitConfig, existingIds: Set<string>): SplitConfig {
  return split.routineIds.filter((id) => !existingIds.has(id)).reduce(removeFromSplit, split);
}
