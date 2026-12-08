import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../../components/Button';
import { Page } from '../../components/Page';
import type { Workout } from '../../db/types';
import { useActiveWorkout } from './useActiveWorkout';
import { WorkoutEditor } from './WorkoutEditor';

export function WorkoutPage() {
  const navigate = useNavigate();
  const active = useActiveWorkout();
  // Keep showing the editor while it finishes/discards and navigates away.
  const [held, setHeld] = useState<Workout | null>(null);
  useEffect(() => {
    if (active && active.id !== held?.id) setHeld(active);
  }, [active, held?.id]);

  const shown = held ?? active;
  if (shown === undefined) return null;
  if (shown === null) {
    return (
      <Page title="Workout" back>
        <p className="py-8 text-center text-zinc-400">Gerade läuft kein Workout.</p>
        <Button className="w-full" onClick={() => navigate('/')}>
          Zum Training
        </Button>
      </Page>
    );
  }
  return <WorkoutEditor key={shown.id} initial={shown} mode="active" />;
}
