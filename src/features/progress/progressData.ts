import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Exercise, MuscleGroup, Workout } from '../../db/types';
import type { ChartPoint } from '../../components/charts';
import { muscleWeekly, strengthIndex, trend, weekRange, weekStart } from '../../lib/calc';
import { formatNumber, formatShortDate, plural } from '../../lib/format';
import { periodStart, type Period } from '../../lib/period';

export type Metric = 'sets' | 'volume' | 'strength';
export type Trend = ReturnType<typeof trend>;

export const METRICS: { id: Metric; label: string }[] = [
  { id: 'sets', label: 'Sätze' },
  { id: 'volume', label: 'Volumen' },
  { id: 'strength', label: 'Kraft' },
];

export const METRIC_HINTS: Record<Metric, string> = {
  sets: 'Harte Sätze pro Woche. Aufwärmsätze zählen nicht; Primärmuskel zählt 1, Sekundärmuskel 0,5.',
  volume: 'Gewicht × Wiederholungen pro Woche, gleich gewichtet wie die Sätze.',
  strength: 'Geschätztes 1RM (Epley) der Hauptübungen, Startwoche = 100 %.',
};

export function isMetric(v: unknown): v is Metric {
  return v === 'sets' || v === 'volume' || v === 'strength';
}

/** Completed workouts, oldest first; undefined while loading. */
export function useDoneWorkouts(): Workout[] | undefined {
  return useLiveQuery(() => db.workouts.where('status').equals('done').sortBy('startedAt'));
}

const WEEK = 7 * 24 * 3600 * 1000;

export const weekLabel = (week: number) => formatShortDate(week);
export const weekTooltip = (week: number) => `Woche ab ${formatShortDate(week)}`;

/** Start of the shown range: the period, but never before the week of the first workout. */
export function rangeStart(period: Period, now: number, workouts: Workout[]): number {
  const first = workouts[0]?.startedAt ?? now;
  return Math.max(periodStart(period, now, first), weekStart(first));
}

export function formatMetricValue(metric: Metric, v: number): string {
  if (metric === 'sets') return plural(v, 'Satz', 'Sätze', 1);
  if (metric === 'volume') return `${formatNumber(v)} kg`;
  return `${formatNumber(v, 1)} %`;
}

export interface MuscleSeries {
  points: ChartPoint[];
  /** values for the overview sparkline (completed weeks only for sets/volume) */
  spark: number[];
  /** sets/volume: average per completed week; strength: change since the first week */
  headline: string;
  headlineLabel: string;
  trend: Trend;
  /** strength: exercises the index is based on */
  exerciseIds: string[];
  hasData: boolean;
}

/**
 * Chart data and headline of one muscle group. The trend always compares the last
 * 4 completed weeks with the 4 before, independent of the chosen period.
 */
export function computeMuscleSeries(
  metric: Metric,
  muscle: MuscleGroup,
  workouts: Workout[],
  exercises: Map<string, Exercise>,
  from: number,
  now: number,
  weekly?: Map<MuscleGroup, Map<number, number>>,
): MuscleSeries {
  const trendFrom = weekStart(now) - 8 * WEEK;
  if (metric === 'strength') {
    const { points, exerciseIds } = strengthIndex(workouts, exercises, muscle, from);
    const last = points[points.length - 1]?.value;
    const delta = last !== undefined ? last - 100 : undefined;
    const recent = strengthIndex(workouts, exercises, muscle, Math.min(from, trendFrom)).points;
    return {
      points: points.map((p) => ({ x: p.week, value: p.value })),
      spark: points.map((p) => p.value),
      headline: delta === undefined ? '–' : `${delta >= 0 ? '+' : '−'}${formatNumber(Math.abs(delta), 1)} %`,
      headlineLabel: 'seit Beginn',
      trend: trend(recent, now),
      exerciseIds,
      hasData: points.length > 1,
    };
  }
  const byWeek = (weekly ?? muscleWeekly(workouts, exercises, metric)).get(muscle) ?? new Map<number, number>();
  const points = weekRange(from, now).map((week) => ({ x: week, value: byWeek.get(week) ?? 0 }));
  const current = weekStart(now);
  const completed = points.filter((p) => p.x < current);
  const basis = completed.length > 0 ? completed : points;
  const avg = basis.reduce((s, p) => s + p.value, 0) / Math.max(1, basis.length);
  const recent = weekRange(trendFrom, now).map((week) => ({ week, value: byWeek.get(week) ?? 0 }));
  return {
    points,
    spark: completed.map((p) => p.value),
    headline: metric === 'sets' ? formatNumber(avg, 1) : `${formatNumber(avg)} kg`,
    headlineLabel: 'Ø pro Woche',
    trend: trend(recent, now),
    exerciseIds: [],
    hasData: points.some((p) => p.value > 0),
  };
}

/** Weighted hard sets per exercise for a muscle since `from`, most first. */
export function muscleExerciseSets(
  workouts: Workout[],
  exercises: Map<string, Exercise>,
  muscle: MuscleGroup,
  from: number,
): { exercise: Exercise; sets: number; role: 'primary' | 'secondary' }[] {
  const totals = new Map<string, number>();
  for (const w of workouts) {
    if (w.status !== 'done' || w.startedAt < from) continue;
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId);
      if (!ex) continue;
      const weight = ex.primary.includes(muscle) ? 1 : ex.secondary.includes(muscle) ? 0.5 : 0;
      if (!weight) continue;
      const hard = we.sets.filter((s) => s.done && s.type !== 'warmup' && (s.reps ?? 0) > 0).length;
      if (hard) totals.set(ex.id, (totals.get(ex.id) ?? 0) + hard * weight);
    }
  }
  return [...totals.entries()]
    .map(([id, sets]) => {
      const exercise = exercises.get(id)!;
      return { exercise, sets, role: exercise.primary.includes(muscle) ? ('primary' as const) : ('secondary' as const) };
    })
    .sort((a, b) => b.sets - a.sets || a.exercise.name.localeCompare(b.exercise.name));
}
