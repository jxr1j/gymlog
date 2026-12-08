import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { TrendLine, type ChartPoint } from '../../components/charts';
import { Segmented } from '../../components/Segmented';
import { db } from '../../db/db';
import { exerciseRecords, exerciseSessions, isCountable, type ExerciseSession, type RecordValue } from '../../lib/calc';
import { formatDate, formatNumber, formatShortDate, formatWeight, plural } from '../../lib/format';
import { isPeriod, PERIODS, periodStart, type Period } from '../../lib/period';
import { SET_BADGE_STYLE, setBadge } from '../workout/setLabels';

type StatMetric = 'weight' | 'e1rm' | 'volume' | 'reps';

const WEIGHTED: { id: StatMetric; label: string }[] = [
  { id: 'weight', label: 'Gewicht' },
  { id: 'e1rm', label: '1RM' },
  { id: 'volume', label: 'Volumen' },
];
const UNWEIGHTED: { id: StatMetric; label: string }[] = [
  { id: 'reps', label: 'Wdh.' },
  { id: 'volume', label: 'Sätze' },
];

const maxReps = (s: ExerciseSession) => Math.max(0, ...s.sets.filter(isCountable).map((x) => x.reps ?? 0));

function metricValue(metric: StatMetric, s: ExerciseSession, weighted: boolean): number {
  if (metric === 'weight') return s.bestWeight;
  if (metric === 'e1rm') return s.bestE1rm;
  if (metric === 'reps') return maxReps(s);
  return weighted ? s.volume : s.setCount;
}

function metricFormat(metric: StatMetric, weighted: boolean): (v: number) => string {
  if (metric === 'reps') return (v) => `${v} Wdh.`;
  if (metric === 'volume' && !weighted) return (v) => plural(v, 'Satz', 'Sätze');
  if (metric === 'volume') return (v) => `${formatNumber(v)} kg`;
  return (v) => `${formatWeight(Math.round(v * 10) / 10)} kg`;
}

/** Progress, records and full history of one exercise. */
export function ExerciseStats({ exerciseId }: { exerciseId: string }) {
  const [params, setParams] = useSearchParams();
  const workouts = useLiveQuery(() => db.workouts.where('exerciseIds').equals(exerciseId).toArray(), [exerciseId]);
  const sessions = useMemo(() => (workouts ? exerciseSessions(workouts, exerciseId) : undefined), [workouts, exerciseId]);
  const records = useMemo(() => (sessions ? exerciseRecords(sessions) : undefined), [sessions]);

  if (!sessions || !records) return null;
  if (sessions.length === 0) {
    return (
      <section className="mt-5 rounded-2xl bg-zinc-900 p-5 text-center text-sm text-zinc-400">
        Noch keine abgeschlossenen Sätze mit dieser Übung.
      </section>
    );
  }

  const weighted = sessions.some((s) => s.bestWeight > 0);
  const options = weighted ? WEIGHTED : UNWEIGHTED;
  const p = params.get('period');
  const period: Period = isPeriod(p) ? p : 'all';
  const m = params.get('metric') as StatMetric | null;
  const metric: StatMetric = options.some((o) => o.id === m) ? m! : options[0].id;
  const update = (next: { period?: Period; metric?: StatMetric }) =>
    setParams({ period: next.period ?? period, metric: next.metric ?? metric }, { replace: true });

  const from = periodStart(period, Date.now(), sessions[0].date);
  const points: ChartPoint[] = sessions.filter((s) => s.date >= from).map((s) => ({ x: s.date, value: metricValue(metric, s, weighted) }));
  const format = metricFormat(metric, weighted);
  const bw = records.repsAtWeight.find((r) => r.weight === 0);
  const bodyweightReps: RecordValue | undefined = bw && { value: bw.reps, date: bw.date, workoutId: '' };

  return (
    <>
      <section className="mt-5 space-y-2">
        <Segmented label="Kennzahl" options={options} value={metric} onChange={(v) => update({ metric: v })} />
        <Segmented label="Zeitraum" options={PERIODS} value={period} onChange={(v) => update({ period: v })} />
        <div className="rounded-2xl bg-zinc-900 p-4">
          {points.length < 2 ? (
            <p className="py-12 text-center text-sm text-zinc-500">
              {points.length === 0 ? 'Keine Einheiten in diesem Zeitraum.' : 'Ab zwei Einheiten erscheint hier der Verlauf.'}
            </p>
          ) : (
            <TrendLine data={points} formatX={formatShortDate} tooltipX={formatDate} formatValue={format} integer={!weighted} />
          )}
          {metric === 'e1rm' && <p className="mt-2 text-xs text-zinc-500">Geschätztes 1RM nach Epley: Gewicht × (1 + Wdh. / 30).</p>}
        </div>
      </section>

      <section className="mt-5">
        <h3 className="mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">Rekorde</h3>
        <dl className="grid grid-cols-3 gap-2">
          {weighted && <RecordTile label="Gewicht" record={records.maxWeight} format={(v) => `${formatWeight(v)} kg`} />}
          {weighted && <RecordTile label="1RM (geschätzt)" record={records.maxE1rm} format={(v) => `${formatWeight(Math.round(v * 10) / 10)} kg`} />}
          {weighted && <RecordTile label="Volumen" record={records.maxVolume} format={(v) => `${formatNumber(v)} kg`} />}
          {!weighted && <RecordTile label="Wdh. in einem Satz" record={bodyweightReps} format={(v) => String(v)} />}
        </dl>
        {weighted && records.repsAtWeight.length > 0 && (
          <details className="mt-2 rounded-2xl bg-zinc-900">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Beste Wiederholungen pro Gewicht</summary>
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-zinc-400">
                  <th className="px-4 py-2 font-medium">Gewicht</th>
                  <th className="px-4 py-2 font-medium">Wdh.</th>
                  <th className="px-4 py-2 text-right font-medium">Datum</th>
                </tr>
              </thead>
              <tbody>
                {records.repsAtWeight.map((r) => (
                  <tr key={r.weight} className="border-t border-zinc-800">
                    <td className="px-4 py-2">{r.weight ? `${formatWeight(r.weight)} kg` : 'Körpergewicht'}</td>
                    <td className="px-4 py-2">{r.reps}</td>
                    <td className="px-4 py-2 text-right text-zinc-400">{formatShortDate(r.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </section>

      <section className="mt-5">
        <h3 className="mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">
          Verlauf · {sessions.length === 1 ? '1 Einheit' : `${sessions.length} Einheiten`}
        </h3>
        <ul className="space-y-2">
          {[...sessions].reverse().map((s) => (
            <li key={s.workoutId}>
              <Link to={`/history/${s.workoutId}`} className="block rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800">
                <p className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-semibold">{s.workoutName}</span>
                  <span className="shrink-0 text-zinc-400">{formatDate(s.date)}</span>
                </p>
                <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm tabular-nums">
                  {s.sets.map((set, i) => (
                    <li key={set.id}>
                      <span className={`mr-1 font-bold ${SET_BADGE_STYLE[set.type]}`}>{setBadge(s.sets, i)}</span>
                      {set.weight ? `${formatWeight(set.weight)} × ${set.reps ?? 0}` : `${set.reps ?? 0} Wdh.`}
                    </li>
                  ))}
                </ul>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function RecordTile({ label, record, format }: { label: string; record?: RecordValue; format: (v: number) => string }) {
  return (
    <div className="rounded-2xl bg-zinc-900 p-3">
      <dt className="text-xs leading-tight text-zinc-400">{label}</dt>
      <dd className="mt-1 text-lg leading-tight font-bold tabular-nums">{record ? format(record.value) : '–'}</dd>
      {record && <dd className="text-xs text-zinc-500">{formatShortDate(record.date)}</dd>}
    </div>
  );
}
