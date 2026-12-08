import { Trophy } from 'lucide-react';
import type { Exercise, Workout } from '../../db/types';
import { countableSetCount, workoutVolume, type PrFlags } from '../../lib/calc';
import { formatDuration, formatNumber, formatWeight } from '../../lib/format';
import { prLabel } from './setLabels';

export function WorkoutStatsGrid({ workout, prCount }: { workout: Workout; prCount: number }) {
  const stats = [
    { label: 'Dauer', value: formatDuration((workout.endedAt ?? workout.startedAt) - workout.startedAt) },
    { label: 'Volumen', value: `${formatNumber(workoutVolume(workout))} kg` },
    { label: 'Sätze', value: String(countableSetCount(workout)) },
    { label: 'Rekorde', value: String(prCount) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-2">
      {stats.map((s) => (
        <div key={s.label} className="rounded-2xl bg-zinc-900 p-4">
          <dt className="text-sm text-zinc-400">{s.label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** List of record sets grouped by exercise. */
export function PrList({ workout, prs, exercises }: { workout: Workout; prs: Map<string, PrFlags>; exercises: Map<string, Exercise> }) {
  const rows = workout.exercises.flatMap((we) =>
    we.sets.filter((s) => prs.has(s.id)).map((s) => ({ we, s, flags: prs.get(s.id)! })),
  );
  if (rows.length === 0) return null;
  return (
    <section className="rounded-2xl bg-amber-400/10 p-4">
      <h3 className="flex items-center gap-2 font-semibold text-amber-200">
        <Trophy size={18} /> Neue Rekorde
      </h3>
      <ul className="mt-2 space-y-2">
        {rows.map(({ we, s, flags }) => (
          <li key={s.id}>
            <p className="font-medium">{exercises.get(we.exerciseId)?.name ?? 'Übung'}</p>
            <p className="text-sm text-zinc-300">
              {s.weight ? `${formatWeight(s.weight)} kg` : 'Körpergewicht'} × {s.reps} · {prLabel(flags)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
