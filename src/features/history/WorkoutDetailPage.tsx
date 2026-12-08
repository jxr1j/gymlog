import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { IconButton, Page } from '../../components/Page';
import { ConfirmSheet } from '../../components/Sheet';
import { db } from '../../db/db';
import { workoutPrs } from '../../lib/calc';
import { formatDate, formatTime, formatWeight } from '../../lib/format';
import { exercisePath, useExercises } from '../exercises/useExercises';
import { supersetStyle } from '../routines/supersetStyle';
import { SET_BADGE_STYLE, setBadge } from '../workout/setLabels';
import { PrList, WorkoutStatsGrid } from '../workout/WorkoutStats';
import { deleteWorkout } from '../workout/workoutStore';

export default function WorkoutDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const workout = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id]);
  const history = useLiveQuery(
    () => (workout ? db.workouts.where('exerciseIds').anyOf(workout.exerciseIds).toArray() : []),
    [workout],
  );
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  const prs = useMemo(() => (workout && history ? workoutPrs(workout, history) : new Map()), [workout, history]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (workout === undefined) return <Page title="" back>{null}</Page>;
  if (workout === null || workout.status !== 'done') {
    return (
      <Page title="Workout" back>
        <p className="py-8 text-center text-zinc-400">Workout nicht gefunden.</p>
      </Page>
    );
  }

  const remove = async () => {
    await deleteWorkout(db, workout.id);
    navigate('/history', { replace: true });
  };

  return (
    <Page
      title=""
      back
      actions={
        <>
          <IconButton label="Bearbeiten" onClick={() => navigate(`/history/${workout.id}/edit`)}>
            <Pencil size={22} />
          </IconButton>
          <IconButton label="Löschen" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={22} />
          </IconButton>
        </>
      }
    >
      <h2 className="text-2xl leading-tight font-bold">{workout.name}</h2>
      <p className="mt-1 text-zinc-400">
        {formatDate(workout.startedAt)} · {formatTime(workout.startedAt)}
        {workout.endedAt && `–${formatTime(workout.endedAt)}`}
      </p>

      <div className="mt-4 space-y-3">
        <WorkoutStatsGrid workout={workout} prCount={prs.size} />
        <PrList workout={workout} prs={prs} exercises={byId} />
      </div>

      <ul className="mt-5 space-y-3">
        {workout.exercises.map((we, i) => {
          const ex = byId.get(we.exerciseId);
          const ss = supersetStyle(workout.exercises, i);
          return (
            <li key={we.id} className={`rounded-2xl bg-zinc-900 p-4 ${ss ? `border-l-4 ${ss.border}` : ''}`}>
              {ss && <p className={`text-xs font-semibold ${ss.text}`}>{ss.label}</p>}
              <Link to={exercisePath(we.exerciseId)} className="font-semibold text-blue-300">
                {ex?.name ?? 'Unbekannte Übung'}
              </Link>
              <table className="mt-2 w-full text-sm tabular-nums">
                <thead className="sr-only">
                  <tr>
                    <th>Satz</th>
                    <th>Gewicht und Wiederholungen</th>
                    <th>RPE</th>
                    <th>Rekord</th>
                  </tr>
                </thead>
                <tbody>
                  {we.sets.map((s, si) => (
                    <tr key={s.id} className="h-8">
                      <td className={`w-8 font-bold ${SET_BADGE_STYLE[s.type]}`}>{setBadge(we.sets, si)}</td>
                      <td>
                        {s.weight ? `${formatWeight(s.weight)} kg` : 'Körpergewicht'} × {s.reps ?? 0}
                      </td>
                      <td className="text-zinc-500">{s.rpe ? `RPE ${formatWeight(s.rpe)}` : ''}</td>
                      <td className="w-6 text-right">
                        {prs.has(s.id) && <Trophy size={16} className="inline text-amber-300" aria-label="Rekord" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          );
        })}
      </ul>

      <ConfirmSheet
        open={confirmDelete}
        title="Workout löschen?"
        message={`„${workout.name}“ vom ${formatDate(workout.startedAt)} wird endgültig gelöscht.`}
        confirmLabel="Löschen"
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </Page>
  );
}
