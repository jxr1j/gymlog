import { useLiveQuery } from 'dexie-react-hooks';
import { useParams } from 'react-router';
import { Page } from '../../components/Page';
import { db } from '../../db/db';
import { WorkoutEditor } from '../workout/WorkoutEditor';

export function HistoryEditPage() {
  const { id = '' } = useParams();
  const workout = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id]);
  if (workout === undefined) return null;
  if (workout === null || workout.status !== 'done') {
    return (
      <Page title="Workout" back>
        <p className="py-8 text-center text-zinc-400">Workout nicht gefunden.</p>
      </Page>
    );
  }
  return <WorkoutEditor key={workout.id} initial={workout} mode="edit" />;
}
