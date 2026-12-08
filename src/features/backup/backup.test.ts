import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB, getKv, setKv } from '../../db/db';
import type { Exercise, Routine, SeedExercise, Workout } from '../../db/types';
import { createBackup, parseBackup, restoreBackup, workoutsToCsv, BACKUP_FORMAT } from './backup';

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
