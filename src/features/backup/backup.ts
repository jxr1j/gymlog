import { getKv, setKv, type GymDB } from '../../db/db';
import { seedExercises, seedHash } from '../../db/seed';
import {
  DEFAULT_GOALS,
  DEFAULT_SETTINGS,
  type DayLog,
  type Food,
  type FoodEntry,
  type MealTemplate,
  type NutritionGoals,
  type Profile,
  type WeightEntry,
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
import { isDayKey } from '../../lib/days';
import { sortWeights, trendAt } from '../../lib/weight';
import { entryNutrients, normalizeQuickEntry } from '../nutrition/foodStore';
import { ACTIVITY_LEVELS, MEALS } from '../../lib/nutrition';
import { SET_TYPE_LABELS } from '../workout/setLabels';

/** 1: training only · 2: plus nutrition and body weight */
export const BACKUP_FORMAT = 2;

export interface NutritionBackup {
  profile: Partial<Profile>;
  goals: NutritionGoals;
  foods: Food[];
  mealTemplates: MealTemplate[];
  foodEntries: FoodEntry[];
  days: DayLog[];
  weights: WeightEntry[];
}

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
  /** missing in format 1 backups: importing those keeps nutrition and weight data */
  nutrition?: NutritionBackup;
}

export async function createBackup(database: GymDB, now = Date.now()): Promise<Backup> {
  const [exercises, routines, workouts, settings, split, profile, goals, foods, mealTemplates, foodEntries, days, weights] = await Promise.all([
    database.exercises.filter((e) => e.custom || !!e.edited || !!e.note || e.restSec !== undefined).toArray(),
    database.routines.toArray(),
    database.workouts.orderBy('startedAt').toArray(),
    getKv<Partial<Settings>>(database, 'settings'),
    getKv<SplitConfig>(database, 'split'),
    getKv<Partial<Profile>>(database, 'profile'),
    getKv<Partial<NutritionGoals>>(database, 'nutritionGoals'),
    database.foods.toArray(),
    database.mealTemplates.toArray(),
    database.foodEntries.orderBy('date').toArray(),
    database.days.toArray(),
    database.weights.orderBy('date').toArray(),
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
    nutrition: {
      profile: profile ?? {},
      goals: { ...DEFAULT_GOALS, ...goals },
      foods,
      mealTemplates,
      foodEntries,
      days,
      weights,
    },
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

const MEAL_IDS = new Set<string>(MEALS.map((m) => m.id));
const ACTIVITY_IDS = new Set<string>(ACTIVITY_LEVELS.map((l) => l.id));
const isNonNeg = (v: unknown): v is number => isNum(v) && v >= 0;
const isOptStr = (v: unknown) => v === undefined || typeof v === 'string';
const validNutrients = (n: unknown) => isObj(n) && isNonNeg(n.kcal) && isNonNeg(n.protein) && isNonNeg(n.carbs) && isNonNeg(n.fat);
const validPortionAmount = (p: unknown) => p === undefined || (isObj(p) && typeof p.label === 'string' && isNum(p.grams) && p.grams > 0 && isNonNeg(p.count));

function validFood(f: unknown): f is Food {
  return (
    isObj(f) &&
    isStr(f.id) &&
    isStr(f.name) &&
    isOptStr(f.brand) &&
    isOptStr(f.barcode) &&
    validNutrients(f.per100) &&
    (f.portions === undefined ||
      (Array.isArray(f.portions) && f.portions.every((p) => isObj(p) && isStr(p.id) && typeof p.label === 'string' && isNum(p.grams) && p.grams > 0)))
  );
}

function validTemplate(t: unknown): t is MealTemplate {
  return (
    isObj(t) &&
    isStr(t.id) &&
    typeof t.name === 'string' &&
    Array.isArray(t.items) &&
    t.items.every((i) => isObj(i) && isStr(i.foodId) && isNonNeg(i.grams) && validPortionAmount(i.portion))
  );
}

function validEntry(e: unknown): e is FoodEntry {
  return (
    isObj(e) &&
    isStr(e.id) &&
    isDayKey(e.date) &&
    MEAL_IDS.has(e.meal as string) &&
    typeof e.name === 'string' &&
    isOptStr(e.brand) &&
    isOptStr(e.foodId) &&
    validNutrients(e.per100) &&
    isNonNeg(e.grams) &&
    validPortionAmount(e.portion) &&
    (e.quick === undefined || typeof e.quick === 'boolean')
  );
}

const validDay = (d: unknown): d is DayLog => isObj(d) && isDayKey(d.date) && typeof d.complete === 'boolean';
const validWeight = (w: unknown): w is WeightEntry => isObj(w) && isDayKey(w.date) && isNum(w.kg) && w.kg > 0 && w.kg < 1000;

/** Unknown or implausible profile values are dropped, not fatal. */
function parseProfile(p: unknown): Partial<Profile> {
  if (!isObj(p)) return {};
  const out: Partial<Profile> = {};
  if (isNum(p.heightCm) && p.heightCm >= 100 && p.heightCm <= 250) out.heightCm = p.heightCm;
  if (isDayKey(p.birthDate)) out.birthDate = p.birthDate;
  if (p.sex === 'male' || p.sex === 'female') out.sex = p.sex;
  if (ACTIVITY_IDS.has(p.activity as string)) out.activity = p.activity as Profile['activity'];
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function parseGoals(g: unknown): NutritionGoals {
  const out: NutritionGoals = { ...DEFAULT_GOALS, deltas: { ...DEFAULT_GOALS.deltas }, overrides: {} };
  if (!isObj(g)) return out;
  if (g.goal === 'bulk' || g.goal === 'maintain' || g.goal === 'cut') out.goal = g.goal;
  if (isObj(g.deltas)) for (const k of ['bulk', 'maintain', 'cut'] as const) if (isNum(g.deltas[k])) out.deltas[k] = clamp(g.deltas[k], -1500, 1500);
  if (isNum(g.proteinPerKg)) out.proteinPerKg = clamp(g.proteinPerKg, 1.6, 2.4);
  if (isNum(g.fatPercent)) out.fatPercent = clamp(g.fatPercent, 20, 35);
  if (g.needSource === 'formula' || g.needSource === 'adaptive') out.needSource = g.needSource;
  if (isObj(g.overrides)) for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) if (isNum(g.overrides[k]) && g.overrides[k] > 0) out.overrides[k] = g.overrides[k];
  return out;
}

function parseNutrition(n: unknown): NutritionBackup {
  const data = isObj(n) ? n : {};
  const foods = checkList(data.foods, 'Lebensmittel', validFood).map((f) => ({
    ...f,
    portions: f.portions ?? [],
    favorite: f.favorite === true,
    createdAt: isNum(f.createdAt) ? f.createdAt : 0,
  }));
  const withCreated = <T extends { createdAt: number }>(x: T): T => ({ ...x, createdAt: isNum(x.createdAt) ? x.createdAt : 0 });
  // one entry per day, the last one wins
  const days = [...new Map(checkList(data.days, 'Tag', validDay).map((d) => [d.date, { date: d.date, complete: d.complete }])).values()];
  const weights = [
    ...new Map(checkList(data.weights, 'Gewicht', validWeight).map((w) => [w.date, { date: w.date, kg: w.kg, updatedAt: isNum(w.updatedAt) ? w.updatedAt : 0 }])).values(),
  ];
  return {
    profile: parseProfile(data.profile),
    goals: parseGoals(data.goals),
    foods,
    mealTemplates: checkList(data.mealTemplates, 'Standardmahlzeit', validTemplate).map(withCreated),
    // quick entries (format 2 from this version on) are brought into their canonical form
    foodEntries: checkList(data.foodEntries, 'Eintrag', validEntry).map((e) => normalizeQuickEntry(withCreated(e))),
    days,
    weights,
  };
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
    nutrition: data.format >= 2 ? parseNutrition(data.nutrition) : undefined,
  };
}

/** Data a training-only (format 1) backup does not replace. */
const NUTRITION_KV = ['profile', 'nutritionGoals'] as const;

/**
 * Replaces the data with the backup, then re-adds the shipped exercise library.
 * A backup without nutrition data (format 1) replaces training data only.
 */
export async function restoreBackup(database: GymDB, backup: Backup, seed: SeedExercise[], now = Date.now()): Promise<void> {
  const n = backup.nutrition;
  const nutritionTables = [database.foods, database.mealTemplates, database.foodEntries, database.days, database.weights];
  await database.transaction('rw', [database.exercises, database.routines, database.workouts, database.kv, ...nutritionTables], async () => {
    const kept = n ? [] : await database.kv.bulkGet([...NUTRITION_KV]);
    await Promise.all([database.exercises.clear(), database.routines.clear(), database.workouts.clear(), database.kv.clear()]);
    await database.exercises.bulkPut(backup.exercises);
    await database.routines.bulkPut(backup.routines);
    await database.workouts.bulkPut(backup.workouts);
    await setKv(database, 'settings', { ...backup.settings, lastBackupAt: now });
    await setKv(database, 'split', backup.split);
    if (!n) {
      await database.kv.bulkPut(kept.filter((x) => x !== undefined));
      return;
    }
    await Promise.all(nutritionTables.map((t) => t.clear()));
    await setKv(database, 'profile', n.profile);
    await setKv(database, 'nutritionGoals', n.goals);
    await database.foods.bulkPut(n.foods);
    await database.mealTemplates.bulkPut(n.mealTemplates);
    await database.foodEntries.bulkPut(n.foodEntries);
    await database.days.bulkPut(n.days);
    await database.weights.bulkPut(n.weights);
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

/**
 * One row per day with food entries or a weigh-in: totals, whether the day was
 * marked complete, the measured weight and the 7-day trend weight.
 */
export function nutritionToCsv(entries: FoodEntry[], days: DayLog[], weights: WeightEntry[]): string {
  const totals = new Map<string, { kcal: number; protein: number; carbs: number; fat: number }>();
  for (const e of entries) {
    const n = entryNutrients(e);
    const t = totals.get(e.date) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    totals.set(e.date, { kcal: t.kcal + n.kcal, protein: t.protein + n.protein, carbs: t.carbs + n.carbs, fat: t.fat + n.fat });
  }
  const sorted = sortWeights(weights);
  const kg = new Map(sorted.map((w) => [w.date, w.kg]));
  const complete = new Set(days.filter((d) => d.complete).map((d) => d.date));
  const dates = [...new Set([...totals.keys(), ...kg.keys()])].sort();
  const round1 = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 10);
  const rows: (string | number | null | undefined)[][] = [
    ['Datum', 'kcal', 'Protein (g)', 'KH (g)', 'Fett (g)', 'Vollständig', 'Gewicht (kg)', 'Trendgewicht (kg)'],
  ];
  for (const date of dates) {
    const t = totals.get(date);
    rows.push([
      date,
      t && Math.round(t.kcal),
      t && round1(t.protein),
      t && round1(t.carbs),
      t && round1(t.fat),
      complete.has(date) ? 'ja' : 'nein',
      kg.get(date),
      sorted.length ? trendAt(sorted, date) : undefined,
    ]);
  }
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}

export function backupFileName(kind: 'json' | 'csv' | 'nutrition', now = Date.now()): string {
  const d = new Date(now);
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (kind === 'nutrition') return `gymlog-ernaehrung-${date}.csv`;
  return `gymlog-${kind === 'json' ? 'backup' : 'export'}-${date}.${kind}`;
}
