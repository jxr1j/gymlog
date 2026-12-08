import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { Page } from '../../components/Page';
import { isEquipment } from '../../domain/equipment';
import { isMuscleGroup } from '../../domain/muscles';
import { ExerciseFilterBar, ExerciseResults } from './ExerciseBrowser';
import type { ExerciseQuery } from './search';
import { exercisePath, useExercises } from './useExercises';

export function ExerciseListPage() {
  const navigate = useNavigate();
  const exercises = useExercises();
  const [params, setParams] = useSearchParams();

  const query = useMemo<ExerciseQuery>(() => {
    const m = params.get('m');
    const e = params.get('e');
    return { text: params.get('q') ?? '', muscle: isMuscleGroup(m) ? m : undefined, equipment: isEquipment(e) ? e : undefined };
  }, [params]);

  const setQuery = (q: ExerciseQuery) => {
    const next = new URLSearchParams();
    if (q.text) next.set('q', q.text);
    if (q.muscle) next.set('m', q.muscle);
    if (q.equipment) next.set('e', q.equipment);
    setParams(next, { replace: true });
  };

  const newPath = `/exercises/new${query.text.trim() ? `?name=${encodeURIComponent(query.text.trim())}` : ''}`;

  return (
    <Page title="Übungen" sticky={<ExerciseFilterBar query={query} onChange={setQuery} />}>
      <ExerciseResults
        exercises={exercises}
        query={query}
        onSelect={(ex) => navigate(exercisePath(ex.id))}
        emptyAction={
          <Button variant="secondary" className="mx-auto mt-4" onClick={() => navigate(newPath)}>
            <Plus size={20} /> Eigene Übung anlegen
          </Button>
        }
      />
      <button
        type="button"
        onClick={() => navigate(newPath)}
        aria-label="Eigene Übung anlegen"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-accent text-white shadow-lg shadow-black/40 active:bg-accent-strong"
      >
        <Plus size={28} />
      </button>
    </Page>
  );
}
