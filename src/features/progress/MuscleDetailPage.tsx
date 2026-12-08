import { ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { TrendLine, WeeklyBars } from '../../components/charts';
import { Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import { isMuscleGroup, MUSCLE_LABELS } from '../../domain/muscles';
import { plural } from '../../lib/format';
import { PERIODS } from '../../lib/period';
import { exercisePath, useExercises } from '../exercises/useExercises';
import {
  computeMuscleSeries,
  rangeStart,
  formatMetricValue,
  METRIC_HINTS,
  METRICS,
  muscleExerciseSets,
  useDoneWorkouts,
  weekLabel,
  weekTooltip,
} from './progressData';
import { TrendIcon } from './TrendIcon';
import { useProgressParams } from './useProgressParams';

export default function MuscleDetailPage() {
  const { muscle = '' } = useParams();
  const { metric, period, set } = useProgressParams();
  const workouts = useDoneWorkouts();
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);

  const data = useMemo(() => {
    if (!workouts || !exercises || !isMuscleGroup(muscle)) return undefined;
    const now = Date.now();
    const from = rangeStart(period, now, workouts);
    return {
      series: computeMuscleSeries(metric, muscle, workouts, byId, from, now),
      used: muscleExerciseSets(workouts, byId, muscle, from),
    };
  }, [workouts, exercises, byId, metric, period, muscle]);

  if (!isMuscleGroup(muscle)) {
    return (
      <Page title="Fortschritt" back>
        <p className="py-8 text-center text-zinc-400">Muskelgruppe nicht gefunden.</p>
      </Page>
    );
  }

  const filters = (
    <div className="space-y-2 px-4 pb-3">
      <Segmented label="Kennzahl" options={METRICS} value={metric} onChange={(m) => set({ metric: m })} />
      <Segmented label="Zeitraum" options={PERIODS} value={period} onChange={(p) => set({ period: p })} />
    </div>
  );

  const series = data?.series;
  const format = (v: number) => formatMetricValue(metric, v);

  return (
    <Page title={MUSCLE_LABELS[muscle]} back sticky={filters}>
      {series && (
        <>
          <section className="rounded-2xl bg-zinc-900 p-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-sm text-zinc-400">{series.headlineLabel}</p>
                <p className="text-3xl font-bold tabular-nums">{series.hasData ? series.headline : '–'}</p>
              </div>
              <TrendIcon trend={series.trend} withLabel />
            </div>
            <div className="mt-4">
              {!series.hasData ? (
                <p className="py-16 text-center text-sm text-zinc-500">
                  {metric === 'strength'
                    ? 'Für den Kraftindex braucht es mindestens zwei Wochen mit Gewicht.'
                    : 'In diesem Zeitraum keine Sätze für diese Muskelgruppe.'}
                </p>
              ) : metric === 'strength' ? (
                <TrendLine data={series.points} formatX={weekLabel} tooltipX={weekTooltip} formatValue={format} reference={100} />
              ) : (
                <WeeklyBars data={series.points} formatX={weekLabel} tooltipX={weekTooltip} formatValue={format} />
              )}
            </div>
            <p className="mt-3 text-xs text-zinc-500">{METRIC_HINTS[metric]} Trend: letzte 4 Wochen gegenüber den 4 davor.</p>
          </section>

          {metric === 'strength' && series.exerciseIds.length > 0 && (
            <section className="mt-5">
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">Basis des Kraftindex</h2>
              <ExerciseLinks items={series.exerciseIds.flatMap((id) => (byId.get(id) ? [{ id, name: byId.get(id)!.name }] : []))} />
            </section>
          )}

          {data.used.length > 0 && (
            <section className="mt-5">
              <h2 className="mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">Übungen im Zeitraum</h2>
              <ExerciseLinks
                items={data.used.map((u) => ({
                  id: u.exercise.id,
                  name: u.exercise.name,
                  detail: `${plural(u.sets, 'Satz', 'Sätze', 1)} · ${u.role === 'primary' ? 'primär' : 'sekundär'}`,
                }))}
              />
            </section>
          )}

          {series.hasData && (
            <details className="mt-5 rounded-2xl bg-zinc-900">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Werte als Tabelle</summary>
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-zinc-400">
                    <th className="px-4 py-2 font-medium">Woche</th>
                    <th className="px-4 py-2 text-right font-medium">Wert</th>
                  </tr>
                </thead>
                <tbody>
                  {[...series.points].reverse().map((p) => (
                    <tr key={p.x} className="border-t border-zinc-800">
                      <td className="px-4 py-2">{weekTooltip(p.x)}</td>
                      <td className="px-4 py-2 text-right">{format(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </>
      )}
    </Page>
  );
}

function ExerciseLinks({ items }: { items: { id: string; name: string; detail?: string }[] }) {
  return (
    <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">
      {items.map((it) => (
        <li key={it.id}>
          <Link to={exercisePath(it.id)} className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-zinc-800">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{it.name}</span>
              {it.detail && <span className="text-sm text-zinc-500">{it.detail}</span>}
            </span>
            <ChevronRight size={20} className="text-zinc-600" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
