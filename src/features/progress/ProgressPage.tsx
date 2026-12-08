import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { Sparkline } from '../../components/charts';
import { Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import { MUSCLE_GROUPS, MUSCLE_LABELS } from '../../domain/muscles';
import { muscleWeekly } from '../../lib/calc';
import { PERIODS } from '../../lib/period';
import { useExercises, exercisePath } from '../exercises/useExercises';
import { computeMuscleSeries, METRIC_HINTS, METRICS, rangeStart, useDoneWorkouts } from './progressData';
import { ProgressSwitch } from './ProgressSwitch';
import { TrendIcon } from './TrendIcon';
import { useProgressParams } from './useProgressParams';

export default function ProgressPage() {
  const { metric, period, set, query } = useProgressParams();
  const workouts = useDoneWorkouts();
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);

  const cards = useMemo(() => {
    if (!workouts || workouts.length === 0) return [];
    const now = Date.now();
    const from = rangeStart(period, now, workouts);
    const weekly = metric === 'strength' ? undefined : muscleWeekly(workouts, byId, metric);
    return MUSCLE_GROUPS.map((muscle) => ({
      muscle,
      ...computeMuscleSeries(metric, muscle, workouts, byId, from, now, weekly),
    }));
  }, [workouts, byId, metric, period]);

  const topExercises = useMemo(() => {
    if (!workouts) return [];
    const counts = new Map<string, number>();
    for (const w of workouts) for (const id of new Set(w.exerciseIds)) counts.set(id, (counts.get(id) ?? 0) + 1);
    return [...counts.entries()]
      .filter(([id]) => byId.has(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, count]) => ({ exercise: byId.get(id)!, count }));
  }, [workouts, byId]);

  const filters = (
    <div className="space-y-2 px-4 pb-3">
      <ProgressSwitch value="training" />
      <Segmented label="Kennzahl" options={METRICS} value={metric} onChange={(m) => set({ metric: m })} />
      <Segmented label="Zeitraum" options={PERIODS} value={period} onChange={(p) => set({ period: p })} />
    </div>
  );

  if (workouts === undefined || exercises === undefined) return <Page title="Fortschritt">{null}</Page>;

  if (workouts.length === 0) {
    return (
      <Page title="Fortschritt" sticky={<div className="px-4 pb-3"><ProgressSwitch value="training" /></div>}>
        <div className="mt-4 rounded-2xl bg-zinc-900 p-6 text-center">
          <p className="font-semibold">Noch keine Daten</p>
          <p className="mt-1 text-sm text-zinc-400">Sobald du ein Workout abgeschlossen hast, siehst du hier deinen Fortschritt pro Muskelgruppe.</p>
        </div>
      </Page>
    );
  }

  return (
    <Page title="Fortschritt" sticky={filters}>
      <p className="mb-3 text-sm text-zinc-400">{METRIC_HINTS[metric]}</p>
      <ul className="grid grid-cols-2 gap-2">
        {cards.map((c) => (
          <li key={c.muscle}>
            <Link
              to={`/progress/${c.muscle}?${query}`}
              className={`block rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800 ${c.hasData ? '' : 'opacity-60'}`}
            >
              <div className="flex items-start justify-between gap-1">
                <h3 className="min-w-0 text-sm leading-tight font-medium text-zinc-300">{MUSCLE_LABELS[c.muscle]}</h3>
                <TrendIcon trend={c.trend} />
              </div>
              {c.hasData ? (
                <>
                  <p className="mt-1 text-xl font-bold tabular-nums">{c.headline}</p>
                  <p className="text-xs text-zinc-500">{c.headlineLabel}</p>
                  <div className="mt-2">
                    <Sparkline values={c.spark} height={36} />
                  </div>
                </>
              ) : (
                <p className="mt-2 pb-[2.4rem] text-sm text-zinc-500">Keine Daten</p>
              )}
            </Link>
          </li>
        ))}
      </ul>

      {topExercises.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">Übungen</h2>
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">
            {topExercises.map(({ exercise, count }) => (
              <li key={exercise.id}>
                <Link to={exercisePath(exercise.id)} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-zinc-800">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{exercise.name}</span>
                    <span className="text-sm text-zinc-500">{count === 1 ? '1 Workout' : `${count} Workouts`}</span>
                  </span>
                  <ChevronRight size={20} className="text-zinc-600" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-center text-sm text-zinc-500">
            Alle Übungen findest du im Tab <Link to="/exercises" className="text-blue-300">Übungen</Link>.
          </p>
        </section>
      )}
    </Page>
  );
}
