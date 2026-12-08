import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB, getKv, setKv } from '../../db/db';
import { DEFAULT_GOALS, type Exercise, type Food, type FoodEntry, type MealTemplate, type Routine, type SeedExercise, type WeightEntry, type Workout } from '../../db/types';
import { createBackup, nutritionToCsv, parseBackup, restoreBackup, workoutsToCsv, BACKUP_FORMAT } from './backup';

const seed: SeedExercise[] = [
  { id: 'fedb:bench', name: 'Bench Press (Barbell)', equipment: 'barbell', primary: ['chest'], secondary: ['triceps', 'frontDelts'] },
  { id: 'fedb:squat', name: 'Squat (Barbell)', equipment: 'barbell', primary: ['quads', 'glutes'], secondary: [] },
];

const custom: Exercise = { id: 'c:1', name: 'My Press', equipment: 'machine', primary: ['chest'], secondary: [], custom: true };

const routine: Routine = {
  id: 'r1',
  name: 'Push',
  updatedAt: 1,
  exercises: [{ id: 're1', exerciseId: 'fedb:bench', sets: 3, repsMin: 8, repsMax: 12 }],
};

function workout(id: string, startedAt: number, extra: Partial<Workout> = {}): Workout {
  return {
    id,
    name: 'Push; "A"',
    routineId: 'r1',
    status: 'done',
    startedAt,
    endedAt: startedAt + 3600_000,
    exerciseIds: ['fedb:bench'],
    exercises: [
      {
        id: `${id}-e1`,
        exerciseId: 'fedb:bench',
        sets: [
          { id: `${id}-s1`, type: 'warmup', weight: 40, reps: 10, done: true },
          { id: `${id}-s2`, type: 'normal', weight: 82.5, reps: 8, rpe: 8.5, done: true },
          { id: `${id}-s3`, type: 'normal', weight: 82.5, reps: 6, done: false },
        ],
      },
    ],
    ...extra,
  };
}

let db: GymDB;
let n = 0;

beforeEach(async () => {
  db = new GymDB(`backup-test-${n++}`);
  await db.exercises.bulkPut([...seed.map((s) => ({ ...s, custom: false })), custom]);
  await db.exercises.update('fedb:squat', { note: 'Sitz 4', restSec: 180 });
  await db.routines.put(routine);
  await db.workouts.bulkPut([workout('w1', new Date(2026, 10, 3, 18, 5).getTime()), workout('w2', new Date(2026, 10, 5, 7, 30).getTime())]);
  await setKv(db, 'settings', { defaultRestSec: 90, weightStep: 1.25, sound: false, vibrate: true });
  await setKv(db, 'split', { routineIds: ['r1'], nextIndex: 0 });
});

afterEach(async () => {
  await db.delete();
});

describe('createBackup', () => {
  it('contains user data and only exercises that differ from the shipped library', async () => {
    const b = await createBackup(db, 1000);
    expect(b.app).toBe('gymlog');
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.exportedAt).toBe(1000);
    expect(b.exercises.map((e) => e.id).sort()).toEqual(['c:1', 'fedb:squat']);
    expect(b.routines).toHaveLength(1);
    expect(b.workouts).toHaveLength(2);
    expect(b.settings.weightStep).toBe(1.25);
    expect(b.split).toEqual({ routineIds: ['r1'], nextIndex: 0 });
  });
});

describe('parseBackup', () => {
  it('round-trips a created backup', async () => {
    const b = await createBackup(db, 1000);
    const parsed = parseBackup(JSON.stringify(b));
    expect(parsed.workouts).toHaveLength(2);
    expect(parsed.exercises).toHaveLength(2);
  });

  it('rejects invalid input with a German message', () => {
    expect(() => parseBackup('not json')).toThrow('keine gültige JSON-Datei');
    expect(() => parseBackup('{"app":"other"}')).toThrow('keine GymLog-Sicherung');
    expect(() => parseBackup(JSON.stringify({ app: 'gymlog', format: 99 }))).toThrow('neueren Version');
    expect(() =>
      parseBackup(JSON.stringify({ app: 'gymlog', format: 1, exercises: [], routines: [], workouts: [{ id: 'x' }] })),
    ).toThrow('Workout 1');
    expect(() =>
      parseBackup(
        JSON.stringify({
          app: 'gymlog',
          format: 1,
          exercises: [{ id: 'c:2', name: 'X', equipment: 'spaceship', primary: [], secondary: [] }],
          routines: [],
          workouts: [],
        }),
      ),
    ).toThrow('Übung 1');
  });

  it('recomputes derived exercise ids and fills defaults', () => {
    const w = workout('w9', 5);
    const parsed = parseBackup(
      JSON.stringify({ app: 'gymlog', format: 1, exercises: [], routines: [], workouts: [{ ...w, exerciseIds: [] }] }),
    );
    expect(parsed.workouts[0].exerciseIds).toEqual(['fedb:bench']);
    expect(parsed.settings.defaultRestSec).toBe(120);
    expect(parsed.split).toEqual({ routineIds: [], nextIndex: 0 });
  });
});

describe('restoreBackup', () => {
  it('replaces all data and re-adds the built-in library', async () => {
    const b = await createBackup(db, 1000);
    await db.workouts.put(workout('w-new', 9));
    await db.routines.clear();
    await db.exercises.delete('fedb:bench');
    await db.exercises.put({ ...custom, id: 'c:later', name: 'Later' });
    await setKv(db, 'restTimer', { endsAt: 1, durationSec: 60 });

    await restoreBackup(db, parseBackup(JSON.stringify(b)), seed);

    expect((await db.workouts.toArray()).map((w) => w.id).sort()).toEqual(['w1', 'w2']);
    expect(await db.routines.count()).toBe(1);
    expect((await db.exercises.toArray()).map((e) => e.id).sort()).toEqual(['c:1', 'fedb:bench', 'fedb:squat']);
    expect((await db.exercises.get('fedb:squat'))?.note).toBe('Sitz 4');
    expect(await getKv(db, 'restTimer')).toBeUndefined();
    expect((await getKv<{ weightStep: number }>(db, 'settings'))?.weightStep).toBe(1.25);
  });
});

describe('workoutsToCsv', () => {
  it('writes one row per completed set, Excel-friendly', async () => {
    const workouts = await db.workouts.toArray();
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    const csv = workoutsToCsv(workouts, exercises);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('Datum;Zeit;Workout;Übung;Satz;Typ;Gewicht (kg);Wiederholungen;RPE;Volumen (kg)');
    expect(lines).toHaveLength(1 + 4); // 2 workouts × 2 completed sets
    expect(lines[1]).toBe('2026-11-03;18:05;"Push; ""A""";Bench Press (Barbell);1;Aufwärmen;40;10;;0');
    expect(lines[2]).toBe('2026-11-03;18:05;"Push; ""A""";Bench Press (Barbell);2;Normal;82,5;8;8,5;660');
  });

  it('skips active workouts', () => {
    const csv = workoutsToCsv([workout('a', 1, { status: 'active' })], new Map());
    expect(csv.slice(1).split('\r\n')).toHaveLength(1);
  });
});

// ---------- Nutrition and body weight (format 2) ----------

const oats: Food = {
  id: 'f1',
  name: 'Haferflocken',
  brand: 'Migros',
  barcode: '7613035676497',
  per100: { kcal: 370, protein: 13, carbs: 59, fat: 7 },
  portions: [{ id: 'p1', label: 'Schale', grams: 60 }],
  favorite: true,
  createdAt: 1,
};
const entry = (id: string, date: string, grams: number, extra: Partial<FoodEntry> = {}): FoodEntry => ({
  id,
  date,
  meal: 'breakfast',
  foodId: 'f1',
  name: 'Haferflocken',
  brand: 'Migros',
  per100: oats.per100,
  grams,
  createdAt: 2,
  ...extra,
});
const template: MealTemplate = { id: 't1', name: 'Zmorge', items: [{ foodId: 'f1', grams: 120, portion: { label: 'Schale', grams: 60, count: 2 } }], createdAt: 3 };
const weight = (date: string, kg: number): WeightEntry => ({ date, kg, updatedAt: 4 });
const profile = { heightCm: 180, birthDate: '1996-06-01', sex: 'male', activity: 'moderate' } as const;

async function addNutrition(database: GymDB) {
  await setKv(database, 'profile', profile);
  await setKv(database, 'nutritionGoals', { ...DEFAULT_GOALS, goal: 'bulk', needSource: 'adaptive', overrides: { protein: 170 } });
  await database.foods.put(oats);
  await database.mealTemplates.put(template);
  await database.foodEntries.bulkPut([entry('e1', '2026-12-01', 80), entry('e2', '2026-12-01', 60, { meal: 'snack', portion: { label: 'Schale', grams: 60, count: 1 } }), entry('e3', '2026-12-02', 100)]);
  await database.days.bulkPut([{ date: '2026-12-01', complete: true }, { date: '2026-12-02', complete: false }]);
  await database.weights.bulkPut([weight('2026-12-01', 80), weight('2026-12-02', 80.6), weight('2026-12-04', 80.2)]);
}

const tables = async (database: GymDB) => ({
  foods: await database.foods.toArray(),
  mealTemplates: await database.mealTemplates.toArray(),
  foodEntries: await database.foodEntries.orderBy('id').toArray(),
  days: await database.days.toArray(),
  weights: await database.weights.toArray(),
  profile: await getKv(database, 'profile'),
  goals: await getKv(database, 'nutritionGoals'),
});

describe('backup format 2', () => {
  it('exports profile, goals, foods, templates, entries, days and weights', async () => {
    await addNutrition(db);
    const b = await createBackup(db, 1000);
    expect(BACKUP_FORMAT).toBe(2);
    expect(b.nutrition?.profile).toEqual(profile);
    expect(b.nutrition?.goals).toMatchObject({ goal: 'bulk', needSource: 'adaptive', overrides: { protein: 170 } });
    expect(b.nutrition?.foods).toEqual([oats]);
    expect(b.nutrition?.mealTemplates).toEqual([template]);
    expect(b.nutrition?.foodEntries.map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(b.nutrition?.days).toHaveLength(2);
    expect(b.nutrition?.weights.map((w) => w.kg)).toEqual([80, 80.6, 80.2]);
  });

  it('restores everything exactly and drops data added after the backup', async () => {
    await addNutrition(db);
    const before = await tables(db);
    const b = parseBackup(JSON.stringify(await createBackup(db, 1000)));

    await db.foods.put({ ...oats, id: 'f-later', name: 'Später' });
    await db.foodEntries.clear();
    await db.weights.put(weight('2026-12-07', 90));
    await setKv(db, 'profile', { ...profile, heightCm: 150 });

    await restoreBackup(db, b, seed);
    expect(await tables(db)).toEqual(before);
    expect((await db.workouts.toArray()).map((w) => w.id).sort()).toEqual(['w1', 'w2']);
  });

  it('keeps nutrition, weight and profile when importing an old training-only backup', async () => {
    const old = { ...(await createBackup(db, 1000)), format: 1 } as Record<string, unknown>;
    delete old.nutrition;
    await addNutrition(db);
    const before = await tables(db);
    await db.workouts.clear();

    const parsed = parseBackup(JSON.stringify(old));
    expect(parsed.nutrition).toBeUndefined();
    await restoreBackup(db, parsed, seed);

    expect(await tables(db)).toEqual(before);
    expect(await db.workouts.count()).toBe(2);
    expect((await getKv<{ weightStep: number }>(db, 'settings'))?.weightStep).toBe(1.25);
  });

  it('ignores nutrition fields in a format 1 file', () => {
    const parsed = parseBackup(JSON.stringify({ app: 'gymlog', format: 1, nutrition: { foods: [{ bad: true }] } }));
    expect(parsed.nutrition).toBeUndefined();
  });

  it('rejects broken nutrition data with a German message', () => {
    const base = { app: 'gymlog', format: 2, exercises: [], routines: [], workouts: [] };
    const bad = (nutrition: unknown) => () => parseBackup(JSON.stringify({ ...base, nutrition }));
    expect(bad({ foods: [{ ...oats, per100: { kcal: 'viel' } }] })).toThrow('Lebensmittel 1 ist ungültig');
    expect(bad({ foodEntries: [entry('e1', '2026-12-01', 80), entry('e2', '1.12.2026', 80)] })).toThrow('Eintrag 2 ist ungültig');
    expect(bad({ foodEntries: [entry('e1', '2026-12-01', 80, { meal: 'brunch' as never })] })).toThrow('Eintrag 1');
    expect(bad({ weights: [weight('2026-12-01', -3)] })).toThrow('Gewicht 1');
    expect(bad({ days: [{ date: '2026-12-01', complete: 'yes' }] })).toThrow('Tag 1');
    expect(bad({ mealTemplates: [{ id: 't', name: 'x', items: [{ grams: 5 }] }] })).toThrow('Standardmahlzeit 1');
    expect(bad({ foods: 'nope' })).toThrow('beschädigt (Lebensmittel)');
  });

  it('cleans profile and goals instead of failing', () => {
    const parsed = parseBackup(
      JSON.stringify({
        app: 'gymlog',
        format: 2,
        nutrition: {
          profile: { heightCm: 20, birthDate: '1990-02-03', sex: 'other', activity: 'very' },
          goals: { goal: 'cut', proteinPerKg: 5, fatPercent: 10, deltas: { cut: -3000, bulk: 'x' }, overrides: { kcal: 2400, fat: -1 }, needSource: 'magic' },
          foods: [{ id: 'f', name: 'Apfel', per100: { kcal: 52, protein: 0.3, carbs: 14, fat: 0.2 } }],
        },
      }),
    );
    expect(parsed.nutrition?.profile).toEqual({ birthDate: '1990-02-03', activity: 'very' });
    expect(parsed.nutrition?.goals).toEqual({
      goal: 'cut',
      deltas: { bulk: 300, maintain: 0, cut: -1500 },
      proteinPerKg: 2.4,
      fatPercent: 20,
      needSource: 'formula',
      overrides: { kcal: 2400 },
    });
    expect(parsed.nutrition?.foods[0]).toMatchObject({ portions: [], favorite: false, createdAt: 0 });
    expect(parsed.nutrition?.foodEntries).toEqual([]);
  });
});

describe('nutritionToCsv', () => {
  it('writes one row per day with totals, completeness and weight', () => {
    const csv = nutritionToCsv(
      [entry('e1', '2026-12-01', 80), entry('e2', '2026-12-01', 60), entry('e3', '2026-12-03', 100)],
      [{ date: '2026-12-01', complete: true }],
      [weight('2026-12-01', 80), weight('2026-12-02', 80.6)],
    );
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Datum;kcal;Protein (g);KH (g);Fett (g);Vollständig;Gewicht (kg);Trendgewicht (kg)',
      '2026-12-01;518;18,2;82,6;9,8;ja;80;80',
      '2026-12-02;;;;;nein;80,6;80,3',
      '2026-12-03;370;13;59;7;nein;;80,3',
    ]);
  });

  it('is just the header without data', () => {
    expect(nutritionToCsv([], [], []).slice(1)).toBe('Datum;kcal;Protein (g);KH (g);Fett (g);Vollständig;Gewicht (kg);Trendgewicht (kg)');
  });
});

describe('quick entries in backups', () => {
  const quick = (id: string, date: string, kcal: number, extra: Partial<FoodEntry> = {}): FoodEntry => ({
    id,
    date,
    meal: 'dinner',
    name: 'Restaurant',
    per100: { kcal, protein: 35, carbs: 90, fat: 38 },
    grams: 100,
    quick: true,
    createdAt: 5,
    ...extra,
  });

  it('round-trips quick entries unchanged', async () => {
    await addNutrition(db);
    await db.foodEntries.bulkPut([quick('q1', '2026-12-01', 850), quick('q2', '2026-12-02', 420, { meal: 'snack', name: 'Kuchen' })]);
    const before = await tables(db);
    const b = parseBackup(JSON.stringify(await createBackup(db, 1000)));
    expect(b.nutrition?.foodEntries.filter((e) => e.quick).map((e) => e.id)).toEqual(['q1', 'q2']);

    await db.foodEntries.clear();
    await restoreBackup(db, b, seed);
    expect(await tables(db)).toEqual(before);
    expect(await db.foodEntries.get('q1')).toEqual(quick('q1', '2026-12-01', 850));
  });

  it('validates the quick flag and normalizes odd quick entries', () => {
    const base = { app: 'gymlog', format: 2, exercises: [], routines: [], workouts: [] };
    const parse = (foodEntries: unknown[]) => parseBackup(JSON.stringify({ ...base, nutrition: { foodEntries } }));
    expect(() => parse([quick('q', '2026-12-01', 850, { quick: 'yes' as never })])).toThrow('Eintrag 1 ist ungültig');
    expect(() => parse([quick('q', '2026-12-01', -1)])).toThrow('Eintrag 1');

    const [odd, plain] = parse([
      quick('q', '2026-12-01', 400, { grams: 250, foodId: 'f1', portion: { label: 'Stück', grams: 125, count: 2 }, name: '' }),
      { ...quick('p', '2026-12-01', 100), quick: false, foodId: 'f1' },
    ]).nutrition!.foodEntries;
    expect(odd).toEqual({
      id: 'q',
      date: '2026-12-01',
      meal: 'dinner',
      name: 'Schnelleintrag',
      per100: { kcal: 1000, protein: 87.5, carbs: 225, fat: 95 },
      grams: 100,
      quick: true,
      createdAt: 5,
    });
    expect('quick' in plain).toBe(false);
  });

  it('still imports entries without the flag (older backups)', () => {
    const parsed = parseBackup(JSON.stringify({ app: 'gymlog', format: 2, nutrition: { foodEntries: [entry('e1', '2026-12-01', 80)] } }));
    expect(parsed.nutrition?.foodEntries).toEqual([entry('e1', '2026-12-01', 80)]);
  });

  it('counts quick entries in the CSV', () => {
    const csv = nutritionToCsv([entry('e1', '2026-12-01', 80), quick('q', '2026-12-01', 850)], [{ date: '2026-12-01', complete: true }], []);
    expect(csv.slice(1).split('\r\n')[1]).toBe('2026-12-01;1146;45,4;137,2;43,6;ja;;');
  });
});
