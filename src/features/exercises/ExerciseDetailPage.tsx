import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useBack } from '../../hooks/useBack';
import { Button } from '../../components/Button';
import { IconButton, Page } from '../../components/Page';
import { ConfirmSheet } from '../../components/Sheet';
import { db } from '../../db/db';
import { EQUIPMENT_LABELS } from '../../domain/equipment';
import { MUSCLE_LABELS, type MuscleGroup } from '../../domain/muscles';
import { ExerciseStats } from './ExerciseStats';
import { exercisePath, exerciseUsage } from './useExercises';

export default function ExerciseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const goBack = useBack('/exercises');
  const exercise = useLiveQuery(async () => (await db.exercises.get(id)) ?? null, [id]);
  const usage = useLiveQuery(() => exerciseUsage(id), [id]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (exercise === undefined) return <Page title="" back>{null}</Page>;
  if (exercise === null) {
    return (
      <Page title="Übung" back>
        <p className="py-8 text-center text-zinc-400">Übung nicht gefunden.</p>
      </Page>
    );
  }

  const remove = async () => {
    await db.exercises.delete(exercise.id);
    goBack();
  };

  return (
    <Page
      title=""
      back
      actions={
        <IconButton label="Bearbeiten" onClick={() => navigate(`${exercisePath(exercise.id)}/edit`)}>
          <Pencil size={22} />
        </IconButton>
      }
    >
      <h2 className="text-2xl leading-tight font-bold">{exercise.name}</h2>
      <p className="mt-1 text-zinc-400">
        {EQUIPMENT_LABELS[exercise.equipment]}
        {exercise.custom && ' · Eigene Übung'}
        {exercise.edited && ' · Angepasst'}
      </p>

      <section className="mt-5 space-y-4 rounded-2xl bg-zinc-900 p-4">
        <MuscleList title="Primär" muscles={exercise.primary} strong />
        <MuscleList title="Sekundär" muscles={exercise.secondary} />
      </section>

      {exercise.note && (
        <section className="mt-3 rounded-2xl bg-zinc-900 p-4">
          <h3 className="text-sm font-medium text-zinc-400">Notiz</h3>
          <p className="mt-1 whitespace-pre-wrap">{exercise.note}</p>
        </section>
      )}

      <ExerciseStats exerciseId={exercise.id} />

      {exercise.custom && (
        <div className="mt-8">
          <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)} disabled={usage === undefined || usage > 0}>
            <Trash2 size={20} /> Übung löschen
          </Button>
          {usage !== undefined && usage > 0 && (
            <p className="mt-2 text-center text-sm text-zinc-500">Wird in Routinen oder Workouts verwendet und kann nicht gelöscht werden.</p>
          )}
        </div>
      )}
      <ConfirmSheet
        open={confirmDelete}
        title="Übung löschen?"
        message={`„${exercise.name}“ wird endgültig gelöscht.`}
        confirmLabel="Löschen"
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </Page>
  );
}

function MuscleList({ title, muscles, strong }: { title: string; muscles: MuscleGroup[]; strong?: boolean }) {
  return (
    <div>
      <h3 className="text-sm font-medium text-zinc-400">{title}</h3>
      {muscles.length === 0 ? (
        <p className="mt-1 text-zinc-500">–</p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {muscles.map((m) => (
            <li key={m} className={`rounded-full px-3 py-1 text-sm ${strong ? 'bg-accent/15 text-blue-300' : 'bg-zinc-800 text-zinc-300'}`}>
              {MUSCLE_LABELS[m]}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
