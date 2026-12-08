import { getKv, setKv, type GymDB } from '../../db/db';
import { seedExercises, seedHash } from '../../db/seed';
import {
  DEFAULT_SETTINGS,
  type Exercise,
  type Routine,
  type SeedExercise,
  type Settings,
  type SplitConfig,
  type Workout,
} from '../../db/types';
import { isEquipment } from '../../domain/equipment';
import { isMuscleGroup } from '../../domain/muscles';
import { isCountable, setVolume } from '../../lib/calc';
import { SET_TYPE_LABELS } from '../workout/setLabels';

export const BACKUP_FORMAT = 1;

export interface Backup {
  app: 'gymlog';
  format: number;
  exportedAt: number;
  /** custom exercises and built-ins the user changed (edited, note, rest time) */
  exercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  settings: Settings;
  split: SplitConfig;
}

export async function createBackup(database: GymDB, now = Date.now()): Promise<Backup> {
  const [exercises, routines, workouts, settings, split] = await Promise.all([
    database.exercises.filter((e) => e.custom || !!e.edited || !!e.note || e.restSec !== undefined).toArray(),
    database.routines.toArray(),
    database.workouts.orderBy('startedAt').toArray(),
    getKv<Partial<Settings>>(database, 'settings'),
    getKv<SplitConfig>(database, 'split'),
  ]);
  const { lastBackupAt: _ignored, ...rest } = { ...DEFAULT_SETTINGS, ...settings };
  return {
    app: 'gymlog',
    format: BACKUP_FORMAT,
    exportedAt: now,
    exercises,
    routines,
    workouts,
    settings: rest,
    split: split ?? { routineIds: [], nextIndex: 0 },
  };
}

// ---------- Validation ----------

class BackupError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isNumOrNull = (v: unknown) => v === null || isNum(v);
const isOptNum = (v: unknown) => v === undefined || v === null || isNum(v);
const SET_TYPES = new Set(['warmup', 'normal', 'drop', 'failure']);

function validExercise(e: unknown): e is Exercise {
  return (
    isObj(e) &&
    isStr(e.id) &&
    isStr(e.name) &&
    isEquipment(e.equipment) &&
    Array.isArray(e.primary) &&
    e.primary.every(isMuscleGroup) &&
    Array.isArray(e.secondary) &&
    e.secondary.every(isMuscleGroup) &&
    isOptNum(e.restSec)
  );
}

function validRoutine(r: unknown): r is Routine {
  return (
    isObj(r) &&
    isStr(r.id) &&
    typeof r.name === 'string' &&
    Array.isArray(r.exercises) &&
    r.exercises.every((x) => isObj(x) && isStr(x.id) && isStr(x.exerciseId) && isNum(x.sets))
  );
}

function validWorkout(w: unknown): w is Workout {
  return (
    isObj(w) &&
    isStr(w.id) &&
    typeof w.name === 'string' &&
    (w.status === 'done' || w.status === 'active') &&
    isNum(w.startedAt) &&
    isOptNum(w.endedAt) &&
    Array.isArray(w.exercises) &&
    w.exercises.every(
      (x) =>
        isObj(x) &&
        isStr(x.id) &&
        isStr(x.exerciseId) &&
        Array.isArray(x.sets) &&
        x.sets.every(
          (s) =>
            isObj(s) && isStr(s.id) && SET_TYPES.has(s.type as string) && isNumOrNull(s.weight) && isNumOrNull(s.reps) && typeof s.done === 'boolean',
        ),
    )
  );
}

function checkList<T>(list: unknown, label: string, valid: (v: unknown) => v is T): T[] {
  if (list === undefined) return [];
  if (!Array.isArray(list)) throw new BackupError(`Die Sicherung ist beschädigt (${label}).`);
  list.forEach((item, i) => {
    if (!valid(item)) throw new BackupError(`Die Sicherung ist beschädigt: ${label} ${i + 1} ist ungültig.`);
  });
  return list as T[];
}

/** Parses and validates a backup file; throws an Error with a German message. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('Das ist keine gültige JSON-Datei.');
  }
  if (!isObj(data) || data.app !== 'gymlog') throw new BackupError('Die Datei ist keine GymLog-Sicherung.');
  if (!isNum(data.format) || data.format > BACKUP_FORMAT) {
    throw new BackupError('Die Sicherung stammt aus einer neueren Version von GymLog. Bitte App aktualisieren.');
  }
  const exercises = checkList(data.exercises, 'Übung', validExercise).map((e) => ({ ...e, custom: !!e.custom }));
  const routines = checkList(data.routines, 'Routine', validRoutine);
  const workouts = checkList(data.workouts, 'Workout', validWorkout).map((w) => ({
    ...w,
    exerciseIds: [...new Set(w.exercises.map((e) => e.exerciseId))],
  }));
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (isObj(data.settings)) {
    const s = data.settings;
    if (isNum(s.defaultRestSec) && s.defaultRestSec >= 0) settings.defaultRestSec = s.defaultRestSec;
    if (isNum(s.weightStep) && s.weightStep > 0) settings.weightStep = s.weightStep;
    if (typeof s.sound === 'boolean') settings.sound = s.sound;
    if (typeof s.vibrate === 'boolean') settings.vibrate = s.vibrate;
  }
  const routineIds = new Set(routines.map((r) => r.id));
  let split: SplitConfig = { routineIds: [], nextIndex: 0 };
  if (isObj(data.split) && Array.isArray(data.split.routineIds)) {
    const ids = [...new Set(data.split.routineIds.filter((id): id is string => typeof id === 'string' && routineIds.has(id)))];
    const next = isNum(data.split.nextIndex) ? Math.floor(data.split.nextIndex) : 0;
    split = { routineIds: ids, nextIndex: ids.length ? ((next % ids.length) + ids.length) % ids.length : 0 };
  }
  return {
    app: 'gymlog',
    format: data.format,
    exportedAt: isNum(data.exportedAt) ? data.exportedAt : 0,
    exercises,
    routines,
    workouts,
    settings,
    split,
  };
}

/** Replaces all data with the backup, then re-adds the shipped exercise library. */
export async function restoreBackup(database: GymDB, backup: Backup, seed: SeedExercise[], now = Date.now()): Promise<void> {
  await database.transaction('rw', [database.exercises, database.routines, database.workouts, database.kv], async () => {
    await Promise.all([database.exercises.clear(), database.routines.clear(), database.workouts.clear(), database.kv.clear()]);
    await database.exercises.bulkPut(backup.exercises);
    await database.routines.bulkPut(backup.routines);
    await database.workouts.bulkPut(backup.workouts);
    await setKv(database, 'settings', { ...backup.settings, lastBackupAt: now });
    await setKv(database, 'split', backup.split);
  });
  await seedExercises(database, seed, seedHash(seed));
}

// ---------- CSV ----------

const pad = (n: number) => String(n).padStart(2, '0');

function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : v;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per completed set of completed workouts. Semicolon separated with a BOM so Excel opens it directly. */
export function workoutsToCsv(workouts: Workout[], exercises: Map<string, Exercise>): string {
  const rows: (string | number | null | undefined)[][] = [
    ['Datum', 'Zeit', 'Workout', 'Übung', 'Satz', 'Typ', 'Gewicht (kg)', 'Wiederholungen', 'RPE', 'Volumen (kg)'],
  ];
  const done = workouts.filter((w) => w.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  for (const w of done) {
    const d = new Date(w.startedAt);
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    for (const we of w.exercises) {
      const name = exercises.get(we.exerciseId)?.name ?? we.exerciseId;
      we.sets
        .filter((s) => s.done)
        .forEach((s, i) => {
          rows.push([date, time, w.name, name, i + 1, SET_TYPE_LABELS[s.type], s.weight, s.reps, s.rpe, isCountable(s) ? setVolume(s) : 0]);
        });
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

export function backupFileName(kind: 'json' | 'csv', now = Date.now()): string {
  const d = new Date(now);
  return `gymlog-${kind === 'json' ? 'backup' : 'export'}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.${kind}`;
}
