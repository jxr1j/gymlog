import { Settings } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ComingSoon } from '../components/ComingSoon';
import { IconButton, Page } from '../components/Page';

export function TrainingPage() {
  const navigate = useNavigate();
  return (
    <Page
      title="Training"
      actions={
        <IconButton label="Einstellungen" onClick={() => navigate('/settings')}>
          <Settings size={24} />
        </IconButton>
      }
    >
      <section className="mt-2 rounded-2xl bg-zinc-900 p-5">
        <p className="text-sm font-medium tracking-wide text-zinc-400 uppercase">Nächstes Workout</p>
        <p className="mt-1 text-2xl font-bold text-zinc-500">–</p>
      </section>
      <ComingSoon stage={2}>Routinen, Split-Rotation und Workout starten</ComingSoon>
    </Page>
  );
}
