import type { Exercise, MuscleGroup, Workout, WorkoutSet } from '../db/types';

export const PRIMARY_WEIGHT = 1;
export const SECONDARY_WEIGHT = 0.5;

const WEEK = 7 * 86_400_000;

/** Estimated one-rep max (Epley). A single counts as the weight itself. */
export function e1rm(weight: number | null | undefined, reps: number | null | undefined): number {
  if (!weight || weight <= 0 || !reps || reps < 1) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

/** A hard set: checked off, not a warm-up, with reps. */
export function isCountable(set: WorkoutSet): boolean {
  return set.done && set.type !== 'warmup' && (set.reps ?? 0) > 0;
}

export function setVolume(set: WorkoutSet): number {
  return (set.weight ?? 0) * (set.reps ?? 0);
}

export function countableSets(workout: Workout): WorkoutSet[] {
  return workout.exercises.flatMap((e) => e.sets.filter(isCountable));
}

export function workoutVolume(workout: Workout): number {
  return countableSets(workout).reduce((sum, s) => sum + setVolume(s), 0);
}

export function countableSetCount(workout: Workout): number {
  return countableSets(workout).length;
}

/** Muscle → factor (primary 1, secondary 0.5; a muscle listed as both counts as primary). */
export function muscleWeights(ex: Pick<Exercise, 'primary' | 'secondary'>): Map<MuscleGroup, number> {
  const map = new Map<MuscleGroup, number>();
  for (const m of ex.secondary) map.set(m, SECONDARY_WEIGHT);
  for (const m of ex.primary) map.set(m, PRIMARY_WEIGHT);
  return map;
}

/** Monday 00:00 local time of the week containing `ts`. */
export function weekStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return d.getTime();
}

/** All week starts from the week of `from` to the week of `to`, inclusive. */
export function weekRange(from: number, to: number): number[] {
  const weeks: number[] = [];
  const end = weekStart(to);
  for (let w = weekStart(from); w <= end; ) {
    weeks.push(w);
    const d = new Date(w);
    d.setDate(d.getDate() + 7); // DST-safe
    w = d.getTime();
  }
  return weeks;
}

export function completedWorkouts(workouts: Workout[]): Workout[] {
  return workouts.filter((w) => w.status === 'done');
}

/** Per muscle: week start → weighted hard sets or volume. Only completed workouts. */
export function muscleWeekly(
  workouts: Workout[],
  exercises: Map<string, Exercise>,
  metric: 'sets' | 'volume',
): Map<MuscleGroup, Map<number, number>> {
  const result = new Map<MuscleGroup, Map<number, number>>();
  for (const w of completedWorkouts(workouts)) {
    const week = weekStart(w.startedAt);
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId);
      if (!ex) continue;
      const sets = we.sets.filter(isCountable);
      if (sets.length === 0) continue;
      const amount = metric === 'sets' ? sets.length : sets.reduce((sum, s) => sum + setVolume(s), 0);
      for (const [muscle, factor] of muscleWeights(ex)) {
        let byWeek = result.get(muscle);
        if (!byWeek) result.set(muscle, (byWeek = new Map()));
        byWeek.set(week, (byWeek.get(week) ?? 0) + amount * factor);
      }
    }
  }
  return result;
}

// ---------- Personal records ----------

export interface ExerciseBests {
  hasHistory: boolean;
  maxWeight: number;
  maxE1rm: number;
  /** weight → most reps done with exactly that weight */
  repsAtWeight: Map<number, number>;
}

export interface PrFlags {
  weight: boolean;
  e1rm: boolean;
  reps: boolean;
}

function emptyBests(): ExerciseBests {
  return { hasHistory: false, maxWeight: 0, maxE1rm: 0, repsAtWeight: new Map() };
}

function addToBests(bests: ExerciseBests, set: WorkoutSet): void {
  const weight = set.weight ?? 0;
  const reps = set.reps ?? 0;
  bests.maxWeight = Math.max(bests.maxWeight, weight);
  bests.maxE1rm = Math.max(bests.maxE1rm, e1rm(weight, reps));
  bests.repsAtWeight.set(weight, Math.max(bests.repsAtWeight.get(weight) ?? 0, reps));
}

/** Bests of an exercise from completed workouts started before `before`. */
export function bestsBefore(workouts: Workout[], exerciseId: string, before: number, excludeWorkoutId?: string): ExerciseBests {
  const bests = emptyBests();
  for (const w of workouts) {
    if (w.status !== 'done' || w.startedAt >= before || w.id === excludeWorkoutId) continue;
    for (const we of w.exercises) {
      if (we.exerciseId !== exerciseId) continue;
      for (const s of we.sets) {
        if (!isCountable(s)) continue;
        addToBests(bests, s);
        bests.hasHistory = true;
      }
    }
  }
  return bests;
}

/**
 * Flags record sets in order, comparing with history and with earlier sets of the
 * same list. Without history from earlier sessions nothing is flagged: the first
 * session sets the baseline. Mutates `bests` (not `hasHistory`) so it can be carried
 * across several lists of the same exercise within one session.
 */
export function detectPrs(bests: ExerciseBests, sets: WorkoutSet[]): Map<string, PrFlags> {
  const flags = new Map<string, PrFlags>();
  for (const s of sets) {
    if (!isCountable(s)) continue;
    if (bests.hasHistory) {
      const weight = s.weight ?? 0;
      const reps = s.reps ?? 0;
      const est = e1rm(weight, reps);
      const known = bests.repsAtWeight.get(weight);
      const f: PrFlags = {
        weight: weight > 0 && weight > bests.maxWeight,
        e1rm: est > 0 && est > bests.maxE1rm,
        reps: known !== undefined && reps > known,
      };
      if (f.weight || f.e1rm || f.reps) flags.set(s.id, f);
    }
    addToBests(bests, s);
  }
  return flags;
}

/** Record sets of a workout (active or done), judged against workouts started before it. */
export function workoutPrs(workout: Workout, allWorkouts: Workout[]): Map<string, PrFlags> {
  const result = new Map<string, PrFlags>();
  const bestsByExercise = new Map<string, ExerciseBests>();
  for (const we of workout.exercises) {
    let bests = bestsByExercise.get(we.exerciseId);
    if (!bests) {
      bests = bestsBefore(allWorkouts, we.exerciseId, workout.startedAt, workout.id);
      bestsByExercise.set(we.exerciseId, bests);
    }
    for (const [id, f] of detectPrs(bests, we.sets)) result.set(id, f);
  }
  return result;
}

/** Number of record sets per completed workout, computed in one chronological pass. */
export function prCountsByWorkout(workouts: Workout[]): Map<string, number> {
  const bests = new Map<string, ExerciseBests>();
  const counts = new Map<string, number>();
  for (const w of [...completedWorkouts(workouts)].sort((a, b) => a.startedAt - b.startedAt)) {
    let count = 0;
    for (const we of w.exercises) {
      let b = bests.get(we.exerciseId);
      if (!b) bests.set(we.exerciseId, (b = emptyBests()));
      count += detectPrs(b, we.sets).size;
    }
    // from the next session on, this one counts as history
    for (const we of w.exercises) if (we.sets.some(isCountable)) bests.get(we.exerciseId)!.hasHistory = true;
    counts.set(w.id, count);
  }
  return counts;
}

// ---------- Per exercise ----------

export interface ExerciseSession {
  workoutId: string;
  workoutName: string;
  date: number;
  bestWeight: number;
  bestE1rm: number;
  volume: number;
  setCount: number;
  sets: WorkoutSet[];
}

/** One entry per completed workout that has hard sets of the exercise, oldest first. */
export function exerciseSessions(workouts: Workout[], exerciseId: string): ExerciseSession[] {
  const sessions: ExerciseSession[] = [];
  for (const w of completedWorkouts(workouts)) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
    const hard = sets.filter(isCountable);
    if (hard.length === 0) continue;
    sessions.push({
      workoutId: w.id,
      workoutName: w.name,
      date: w.startedAt,
      bestWeight: Math.max(...hard.map((s) => s.weight ?? 0)),
      bestE1rm: Math.max(...hard.map((s) => e1rm(s.weight, s.reps))),
      volume: hard.reduce((sum, s) => sum + setVolume(s), 0),
      setCount: hard.length,
      sets: sets.filter((s) => s.done),
    });
  }
  return sessions.sort((a, b) => a.date - b.date);
}

export interface RecordValue {
  value: number;
  date: number;
  workoutId: string;
}

export interface ExerciseRecords {
  maxWeight?: RecordValue;
  maxE1rm?: RecordValue;
  maxVolume?: RecordValue;
  /** best reps per weight, heaviest first */
  repsAtWeight: { weight: number; reps: number; date: number }[];
}

export function exerciseRecords(sessions: ExerciseSession[]): ExerciseRecords {
  const records: ExerciseRecords = { repsAtWeight: [] };
  const better = (current: RecordValue | undefined, value: number) => value > 0 && (!current || value > current.value);
  const reps = new Map<number, { reps: number; date: number }>();
  for (const s of sessions) {
    const rv = (value: number): RecordValue => ({ value, date: s.date, workoutId: s.workoutId });
    if (better(records.maxWeight, s.bestWeight)) records.maxWeight = rv(s.bestWeight);
    if (better(records.maxE1rm, s.bestE1rm)) records.maxE1rm = rv(s.bestE1rm);
    if (better(records.maxVolume, s.volume)) records.maxVolume = rv(s.volume);
    for (const set of s.sets.filter(isCountable)) {
      const w = set.weight ?? 0;
      const r = set.reps ?? 0;
      if (r > (reps.get(w)?.reps ?? 0)) reps.set(w, { reps: r, date: s.date });
    }
  }
  records.repsAtWeight = [...reps.entries()].map(([weight, v]) => ({ weight, ...v })).sort((a, b) => b.weight - a.weight);
  return records;
}

// ---------- Strength index and trend ----------

export interface WeekPoint {
  week: number;
  value: number;
}

/**
 * Strength index of a muscle since `from`: the (up to) 3 exercises with this muscle as
 * primary that were trained with weight in the most workouts; per week the best e1RM of
 * each relative to its first week (= 100), averaged over exercises with data that week.
 */
export function strengthIndex(
  workouts: Workout[],
  exercises: Map<string, Exercise>,
  muscle: MuscleGroup,
  from: number,
  maxExercises = 3,
): { points: WeekPoint[]; exerciseIds: string[] } {
  const bestPerWeek = new Map<string, Map<number, number>>(); // exercise → week → best e1rm
  const workoutCount = new Map<string, number>();
  for (const w of completedWorkouts(workouts)) {
    if (w.startedAt < from) continue;
    const week = weekStart(w.startedAt);
    const seen = new Set<string>();
    for (const we of w.exercises) {
      if (!exercises.get(we.exerciseId)?.primary.includes(muscle)) continue;
      const best = Math.max(0, ...we.sets.filter(isCountable).map((s) => e1rm(s.weight, s.reps)));
      if (best <= 0) continue;
      let byWeek = bestPerWeek.get(we.exerciseId);
      if (!byWeek) bestPerWeek.set(we.exerciseId, (byWeek = new Map()));
      byWeek.set(week, Math.max(byWeek.get(week) ?? 0, best));
      seen.add(we.exerciseId);
    }
    for (const id of seen) workoutCount.set(id, (workoutCount.get(id) ?? 0) + 1);
  }

  const exerciseIds = [...workoutCount.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, maxExercises)
    .map(([id]) => id);

  const ratios = new Map<number, number[]>();
  for (const id of exerciseIds) {
    const byWeek = [...bestPerWeek.get(id)!.entries()].sort((a, b) => a[0] - b[0]);
    const base = byWeek[0][1];
    for (const [week, value] of byWeek) {
      const list = ratios.get(week) ?? [];
      list.push((value / base) * 100);
      ratios.set(week, list);
    }
  }
  const points = [...ratios.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([week, list]) => ({ week, value: list.reduce((s, v) => s + v, 0) / list.length }));
  return { points, exerciseIds };
}

/**
 * Average of the last 4 completed weeks vs. the 4 weeks before (±10 % threshold).
 * null when there is nothing to compare.
 */
export function trend(points: WeekPoint[], now: number): 'up' | 'down' | 'flat' | null {
  const current = weekStart(now);
  const lastFrom = current - 4 * WEEK - WEEK / 2; // half a week of slack for DST shifts
  const prevFrom = current - 8 * WEEK - WEEK / 2;
  const last: number[] = [];
  const prev: number[] = [];
  for (const p of points) {
    if (p.week >= current) continue;
    if (p.week >= lastFrom) last.push(p.value);
    else if (p.week >= prevFrom) prev.push(p.value);
  }
  if (last.length === 0 || prev.length === 0) return null;
  const avg = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const a = avg(last);
  const b = avg(prev);
  if (a === 0 && b === 0) return null;
  if (b === 0) return 'up';
  const change = (a - b) / b;
  return change > 0.1 ? 'up' : change < -0.1 ? 'down' : 'flat';
}
