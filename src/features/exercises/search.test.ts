import { describe, expect, it } from 'vitest';
import type { Exercise } from '../../db/types';
import { filterExercises, findDuplicateName, normalize } from './search';

function ex(id: string, name: string, partial: Partial<Exercise> = {}): Exercise {
  return { id, name, equipment: 'barbell', primary: ['chest'], secondary: [], custom: false, ...partial };
}

const list: Exercise[] = [
  ex('1', 'Bench Press (Barbell)', { secondary: ['triceps'] }),
  ex('2', 'Pull-Up', { equipment: 'bodyweight', primary: ['lats'], secondary: ['biceps'] }),
  ex('3', 'Wide-Grip Lat Pulldown', { equipment: 'cable', primary: ['lats'] }),
  ex('4', 'Close-Grip Barbell Bench Press', { primary: ['triceps'], secondary: ['chest'] }),
  ex('5', 'Cable Crossover', { equipment: 'cable' }),
  ex('6', 'Seated Row (Machine)', { equipment: 'machine', primary: ['upperBack', 'lats'] }),
  ex('7', 'Bent Over Low-Pulley Side Lateral', { equipment: 'cable', primary: ['rearDelts'] }),
  ex('8', 'Flat Bench Leg Pull-In', { equipment: 'bodyweight', primary: ['abs'] }),
];

const names = (r: Exercise[]) => r.map((e) => e.name);

describe('normalize', () => {
  it('lowercases, strips accents and punctuation', () => {
    expect(normalize('  Rücken (Lat) – Pull-Up ')).toBe('rucken lat pull up');
  });
});

describe('filterExercises', () => {
  it('returns everything for an empty query', () => {
    expect(filterExercises(list, { text: '' })).toHaveLength(list.length);
  });

  it('finds Pull-Up for pullup, pull-up and PULL UP', () => {
    for (const text of ['pullup', 'pull-up', 'PULL UP']) {
      expect(names(filterExercises(list, { text }))).toContain('Pull-Up');
    }
  });

  it('matches words only at word starts and ranks whole words first', () => {
    expect(names(filterExercises(list, { text: 'lat pull' }))).toEqual(['Wide-Grip Lat Pulldown', 'Bent Over Low-Pulley Side Lateral']);
    expect(names(filterExercises(list, { text: 'lat' }))).not.toContain('Flat Bench Leg Pull-In');
  });

  it('matches all words in any order', () => {
    expect(names(filterExercises(list, { text: 'press bench' }))).toEqual(['Bench Press (Barbell)', 'Close-Grip Barbell Bench Press']);
  });

  it('finds exercises by German muscle and equipment labels', () => {
    expect(names(filterExercises(list, { text: 'brust' }))).toEqual(['Bench Press (Barbell)', 'Cable Crossover']);
    expect(names(filterExercises(list, { text: 'kabel' }))).toEqual([
      'Wide-Grip Lat Pulldown',
      'Cable Crossover',
      'Bent Over Low-Pulley Side Lateral',
    ]);
  });

  it('ranks name matches before label matches', () => {
    const r = names(filterExercises(list, { text: 'lat' }));
    expect(r[0]).toBe('Wide-Grip Lat Pulldown');
    expect(r).toContain('Pull-Up');
  });

  it('filters by primary muscle only', () => {
    expect(names(filterExercises(list, { text: '', muscle: 'chest' }))).toEqual(['Bench Press (Barbell)', 'Cable Crossover']);
    expect(names(filterExercises(list, { text: '', muscle: 'lats' }))).toEqual([
      'Pull-Up',
      'Wide-Grip Lat Pulldown',
      'Seated Row (Machine)',
    ]);
  });

  it('filters by equipment and combines with text', () => {
    expect(names(filterExercises(list, { text: '', equipment: 'cable' }))).toEqual([
      'Wide-Grip Lat Pulldown',
      'Cable Crossover',
      'Bent Over Low-Pulley Side Lateral',
    ]);
    expect(names(filterExercises(list, { text: 'cross', equipment: 'cable' }))).toEqual(['Cable Crossover']);
    expect(filterExercises(list, { text: 'cross', equipment: 'machine' })).toEqual([]);
  });
});

describe('findDuplicateName', () => {
  it('finds names that differ only in case, spacing and punctuation', () => {
    expect(findDuplicateName(list, ' bench press (barbell) ')?.id).toBe('1');
    expect(findDuplicateName(list, 'Bench Press Barbell')?.id).toBe('1');
  });

  it('ignores the exercise being edited and unrelated names', () => {
    expect(findDuplicateName(list, 'Bench Press (Barbell)', '1')).toBeUndefined();
    expect(findDuplicateName(list, 'Bench Press')).toBeUndefined();
  });
});
