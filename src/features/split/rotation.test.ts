import { describe, expect, it } from 'vitest';
import type { SplitConfig } from '../../db/types';
import {
  EMPTY_SPLIT,
  addToSplit,
  advanceAfterWorkout,
  cleanSplit,
  nextRoutineId,
  removeFromSplit,
  reorderSplit,
  setNext,
  skipNext,
} from './rotation';

const split = (nextIndex = 0): SplitConfig => ({ routineIds: ['A', 'B', 'C'], nextIndex });

describe('rotation', () => {
  it('returns the routine at the pointer, undefined for an empty split', () => {
    expect(nextRoutineId(split())).toBe('A');
    expect(nextRoutineId(split(2))).toBe('C');
    expect(nextRoutineId(EMPTY_SPLIT)).toBeUndefined();
  });

  it('skips forward and wraps around', () => {
    expect(nextRoutineId(skipNext(split()))).toBe('B');
    expect(nextRoutineId(skipNext(split(2)))).toBe('A');
    expect(skipNext(EMPTY_SPLIT)).toEqual(EMPTY_SPLIT);
  });

  it('continues after the routine that was actually trained', () => {
    expect(nextRoutineId(advanceAfterWorkout(split(0), 'A'))).toBe('B');
    expect(nextRoutineId(advanceAfterWorkout(split(0), 'B'))).toBe('C');
    expect(nextRoutineId(advanceAfterWorkout(split(1), 'C'))).toBe('A');
  });

  it('leaves the split unchanged for routines outside it and for empty workouts', () => {
    expect(advanceAfterWorkout(split(1), 'X')).toEqual(split(1));
    expect(advanceAfterWorkout(split(1), undefined)).toEqual(split(1));
  });

  it('sets a routine as next manually', () => {
    expect(nextRoutineId(setNext(split(0), 'C'))).toBe('C');
    expect(setNext(split(0), 'X')).toEqual(split(0));
  });

  it('appends routines once and keeps the pointer', () => {
    expect(addToSplit(split(1), 'D')).toEqual({ routineIds: ['A', 'B', 'C', 'D'], nextIndex: 1 });
    expect(addToSplit(split(1), 'B')).toEqual(split(1));
    expect(addToSplit(EMPTY_SPLIT, 'A')).toEqual({ routineIds: ['A'], nextIndex: 0 });
  });

  it('keeps the same next routine when removing one before the pointer', () => {
    const s = removeFromSplit(split(2), 'A');
    expect(s.routineIds).toEqual(['B', 'C']);
    expect(nextRoutineId(s)).toBe('C');
  });

  it('moves on to the following routine when removing the next one', () => {
    expect(nextRoutineId(removeFromSplit(split(1), 'B'))).toBe('C');
    expect(nextRoutineId(removeFromSplit(split(2), 'C'))).toBe('A');
  });

  it('empties the split when removing the last routine', () => {
    expect(removeFromSplit({ routineIds: ['A'], nextIndex: 0 }, 'A')).toEqual(EMPTY_SPLIT);
  });

  it('keeps the next routine when reordering', () => {
    const s = reorderSplit(split(1), ['C', 'A', 'B']);
    expect(s.routineIds).toEqual(['C', 'A', 'B']);
    expect(nextRoutineId(s)).toBe('B');
  });

  it('drops deleted routines while keeping the next one', () => {
    const s = cleanSplit(split(2), new Set(['B', 'C']));
    expect(s.routineIds).toEqual(['B', 'C']);
    expect(nextRoutineId(s)).toBe('C');
    expect(cleanSplit(split(0), new Set())).toEqual(EMPTY_SPLIT);
  });
});
