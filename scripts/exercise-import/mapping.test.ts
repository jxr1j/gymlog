import { describe, expect, it } from 'vitest';
import { buildSeed, mapExercise, type SourceExercise } from './mapping.ts';

function src(partial: Partial<SourceExercise> & { name: string }): SourceExercise {
  return {
    id: partial.name.replace(/\W+/g, '_'),
    force: 'push',
    level: 'beginner',
    mechanic: 'compound',
    equipment: 'barbell',
    primaryMuscles: [],
    secondaryMuscles: [],
    category: 'strength',
    ...partial,
  };
}

describe('mapExercise', () => {
  it('maps a bench press with front delts as secondary', () => {
    const ex = mapExercise(
      src({
        id: 'Barbell_Bench_Press_-_Medium_Grip',
        name: 'Barbell Bench Press - Medium Grip',
        primaryMuscles: ['chest'],
        secondaryMuscles: ['shoulders', 'triceps'],
      }),
    );
    expect(ex).toEqual({
      id: 'fedb:Barbell_Bench_Press_-_Medium_Grip',
      name: 'Bench Press (Barbell)',
      equipment: 'barbell',
      primary: ['chest'],
      secondary: ['frontDelts', 'triceps'],
    });
  });

  it('splits shoulders into side, rear and front by name', () => {
    const side = mapExercise(src({ name: 'Side Lateral Raise', equipment: 'dumbbell', primaryMuscles: ['shoulders'] }));
    const face = mapExercise(
      src({ name: 'Face Pull', equipment: 'cable', force: 'pull', primaryMuscles: ['shoulders'], secondaryMuscles: ['middle back'] }),
    );
    const press = mapExercise(src({ name: 'Barbell Shoulder Press', primaryMuscles: ['shoulders'], secondaryMuscles: ['triceps'] }));
    const upright = mapExercise(src({ name: 'Upright Barbell Row', force: 'pull', primaryMuscles: ['shoulders'], secondaryMuscles: ['traps'] }));
    expect(side?.primary).toEqual(['sideDelts']);
    expect(face?.primary).toEqual(['rearDelts']);
    expect(face?.secondary).toEqual(['upperBack']);
    expect(press?.primary).toEqual(['frontDelts']);
    expect(upright?.primary).toEqual(['sideDelts']);
  });

  it('maps secondary shoulders of pulling movements to rear delts', () => {
    const row = mapExercise(
      src({
        name: 'Seated Cable Rows',
        equipment: 'cable',
        force: 'pull',
        primaryMuscles: ['middle back'],
        secondaryMuscles: ['lats', 'biceps', 'shoulders'],
      }),
    );
    expect(row?.primary).toEqual(['upperBack']);
    expect(row?.secondary).toEqual(['lats', 'biceps', 'rearDelts']);
  });

  it('merges traps and middle back into one upper back group without duplicates', () => {
    const ex = mapExercise(
      src({ name: 'Some Row', force: 'pull', primaryMuscles: ['middle back'], secondaryMuscles: ['traps', 'lats'] }),
    );
    expect(ex?.primary).toEqual(['upperBack']);
    expect(ex?.secondary).toEqual(['lats']);
  });

  it('maps abductors to glutes, adductors to quads and drops neck as secondary', () => {
    const abd = mapExercise(src({ name: 'Thigh Abductor', equipment: 'machine', primaryMuscles: ['abductors'] }));
    const add = mapExercise(src({ name: 'Thigh Adductor', equipment: 'machine', primaryMuscles: ['adductors'] }));
    const shrug = mapExercise(src({ name: 'Barbell Shrug', force: 'pull', primaryMuscles: ['traps'], secondaryMuscles: ['neck'] }));
    expect(abd?.primary).toEqual(['glutes']);
    expect(add?.primary).toEqual(['quads']);
    expect(shrug?.secondary).toEqual([]);
  });

  it('rejects non-gym categories, equipment, exotic keywords and neck exercises', () => {
    expect(mapExercise(src({ name: 'Chest Stretch', category: 'stretching', primaryMuscles: ['chest'] }))).toBeNull();
    expect(mapExercise(src({ name: 'Kettlebell Swing', equipment: 'kettlebells', primaryMuscles: ['glutes'] }))).toBeNull();
    expect(mapExercise(src({ name: 'Squat with Bands', primaryMuscles: ['quadriceps'] }))).toBeNull();
    expect(mapExercise(src({ name: 'Neck Press Thing', primaryMuscles: ['neck'] }))).toBeNull();
    expect(mapExercise(src({ name: 'Power Clean', category: 'olympic weightlifting', primaryMuscles: ['hamstrings'] }))).toBeNull();
  });

  it('drops calves as secondary and forearms as secondary of squat patterns', () => {
    const squat = mapExercise(
      src({ name: 'Barbell Hack Squat', primaryMuscles: ['quadriceps'], secondaryMuscles: ['calves', 'forearms', 'hamstrings'] }),
    );
    expect(squat?.secondary).toEqual(['hamstrings']);
  });

  it('applies muscle overrides for the deadlift', () => {
    const dl = mapExercise(
      src({
        name: 'Barbell Deadlift',
        force: 'pull',
        primaryMuscles: ['lower back'],
        secondaryMuscles: ['calves', 'forearms', 'glutes', 'hamstrings', 'lats', 'middle back', 'quadriceps', 'traps'],
      }),
    );
    expect(dl?.primary).toEqual(['glutes', 'hamstrings', 'lowerBack']);
    expect(dl?.secondary).toEqual(['quads', 'upperBack', 'forearms']);
  });

  it('maps internal rotation to front delts', () => {
    const ex = mapExercise(src({ name: 'Cable Internal Rotation', equipment: 'cable', force: 'pull', primaryMuscles: ['shoulders'] }));
    expect(ex?.primary).toEqual(['frontDelts']);
  });

  it('accepts whitelisted exercises with equipment "other"', () => {
    const dips = mapExercise(
      src({ name: 'Dips - Chest Version', equipment: 'other', primaryMuscles: ['chest'], secondaryMuscles: ['shoulders', 'triceps'] }),
    );
    expect(dips?.equipment).toBe('bodyweight');
    expect(mapExercise(src({ name: 'Plate Pinch', equipment: 'other', primaryMuscles: ['forearms'] }))).toBeNull();
  });

  it('maps body only to bodyweight and e-z curl bar to ezbar', () => {
    expect(mapExercise(src({ name: 'Pullups', equipment: 'body only', force: 'pull', primaryMuscles: ['lats'] }))?.equipment).toBe(
      'bodyweight',
    );
    expect(mapExercise(src({ name: 'EZ-Bar Curl', equipment: 'e-z curl bar', force: 'pull', primaryMuscles: ['biceps'] }))?.equipment).toBe(
      'ezbar',
    );
  });
});

describe('buildSeed', () => {
  const input: SourceExercise[] = [
    src({ name: 'Barbell Squat', primaryMuscles: ['quadriceps'], secondaryMuscles: ['glutes', 'hamstrings'] }),
    src({ id: 'dupe', name: 'barbell  squat', primaryMuscles: ['quadriceps'] }),
    src({ name: 'Chest Stretch', category: 'stretching', primaryMuscles: ['chest'] }),
    src({ name: 'Arnold Dumbbell Press', equipment: 'dumbbell', primaryMuscles: ['shoulders'], secondaryMuscles: ['shoulders', 'triceps'] }),
  ];

  it('drops rejected entries and duplicate names, adds extras and sorts by name', () => {
    const seed = buildSeed(input);
    const names = seed.map((e) => e.name);
    expect(names.filter((n) => n.toLowerCase().replace(/\s+/g, ' ') === 'barbell squat')).toHaveLength(1);
    expect(names).not.toContain('Chest Stretch');
    expect(names).toContain('Lateral Raise (Machine)');
    expect([...names].sort((a, b) => a.localeCompare(b, 'en'))).toEqual(names);
  });

  it('never lists a muscle as both primary and secondary and has unique ids', () => {
    const seed = buildSeed(input);
    for (const ex of seed) {
      expect(ex.primary.length).toBeGreaterThan(0);
      for (const m of ex.secondary) expect(ex.primary).not.toContain(m);
    }
    expect(new Set(seed.map((e) => e.id)).size).toBe(seed.length);
  });
});
