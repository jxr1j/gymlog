import { describe, expect, it } from 'vitest';
import { linkWithNext, normalizeSupersets, supersetPosition, unlinkFromSuperset } from './supersets';

type Item = { id: string; supersetId?: string };
const items = (...ids: (string | undefined)[]): Item[] => ids.map((s, i) => (s ? { id: `e${i}`, supersetId: s } : { id: `e${i}` }));
const groups = (list: Item[]) => list.map((i) => i.supersetId ?? '-');

function idMaker() {
  let n = 0;
  return () => `new${++n}`;
}

describe('supersets', () => {
  it('links an exercise with the next one', () => {
    const r = linkWithNext(items(undefined, undefined, undefined), 0, idMaker());
    expect(groups(r)).toEqual(['new1', 'new1', '-']);
  });

  it('extends an existing group to three exercises', () => {
    const make = idMaker();
    const r = linkWithNext(linkWithNext(items(undefined, undefined, undefined), 0, make), 1, make);
    expect(groups(r)).toEqual(['new1', 'new1', 'new1']);
  });

  it('merges two adjacent groups', () => {
    const r = linkWithNext(items('a', 'a', 'b', 'b'), 1, idMaker());
    expect(groups(r)).toEqual(['a', 'a', 'a', 'a']);
  });

  it('ignores linking the last exercise', () => {
    expect(groups(linkWithNext(items(undefined, undefined), 1, idMaker()))).toEqual(['-', '-']);
  });

  it('dissolves a pair when unlinking one member', () => {
    expect(groups(unlinkFromSuperset(items('a', 'a', undefined), 1, idMaker()))).toEqual(['-', '-', '-']);
  });

  it('unlinking the middle of three leaves no single-member group', () => {
    expect(groups(unlinkFromSuperset(items('a', 'a', 'a'), 1, idMaker()))).toEqual(['-', '-', '-']);
  });

  it('unlinking from a group of four keeps the remaining pair', () => {
    expect(groups(unlinkFromSuperset(items('a', 'a', 'a', 'a'), 1, idMaker()))).toEqual(['-', '-', 'a', 'a']);
  });

  it('removes ids that are no longer contiguous after reordering', () => {
    expect(groups(normalizeSupersets(items('a', undefined, 'a'), idMaker()))).toEqual(['-', '-', '-']);
  });

  it('gives a second separate run of the same id a new id', () => {
    expect(groups(normalizeSupersets(items('a', 'a', undefined, 'a', 'a'), idMaker()))).toEqual(['a', 'a', '-', 'new1', 'new1']);
  });

  it('does not mutate the input', () => {
    const input = items('a', undefined);
    normalizeSupersets(input, idMaker());
    expect(input[0].supersetId).toBe('a');
  });

  it('reports the position inside a group', () => {
    const list = items(undefined, 'a', 'a', 'a');
    expect([0, 1, 2, 3].map((i) => supersetPosition(list, i))).toEqual(['single', 'first', 'middle', 'last']);
  });
});
