import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button';
import { db } from '../../db/db';
import { workoutPrs } from '../../lib/calc';
import { formatDate } from '../../lib/format';
import { useExercises } from '../exercises/useExercises';
import { PrList, WorkoutStatsGrid } from './WorkoutStats';

export function SummaryPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const workout = useLiveQuery(() => db.workouts.get(id), [id]);
  const history = useLiveQuery(
    () => (workout ? db.workouts.where('exerciseIds').anyOf(workout.exerciseIds).toArray() : []),
    [workout?.id],
  );
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  const prs = useMemo(() => (workout && history ? workoutPrs(workout, history) : new Map()), [workout, history]);

  if (!workout) return null;
  return (
    <div className="pt-safe min-h-full px-4 pb-10">
      <div className="pt-8 text-center">
        <p className="text-sm font-medium tracking-wide text-emerald-300 uppercase">Workout abgeschlossen</p>
        <h1 className="mt-1 text-3xl font-bold">{workout.name}</h1>
        <p className="mt-1 text-zinc-400">{formatDate(workout.startedAt)}</p>
      </div>
      <div className="mt-6 space-y-3">
        <WorkoutStatsGrid workout={workout} prCount={prs.size} />
        <PrList workout={workout} prs={prs} exercises={byId} />
      </div>
      <Button className="mt-6 h-14 w-full text-lg" onClick={() => navigate('/', { replace: true })}>
        Fertig
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate(`/history/${workout.id}`, { replace: true })}>
        Details ansehen
      </Button>
    </div>
  );
}
