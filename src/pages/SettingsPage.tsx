import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { ComingSoon } from '../components/ComingSoon';
import { Page } from '../components/Page';
import { db } from '../db/db';

export function SettingsPage() {
  const counts = useLiveQuery(async () => ({
    exercises: await db.exercises.count(),
    workouts: await db.workouts.count(),
  }));
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);

  return (
    <Page title="Einstellungen" back>
      <section className="mt-2 divide-y divide-zinc-800 rounded-2xl bg-zinc-900">
        <Row label="Übungen" value={counts ? `${counts.exercises}` : '…'} />
        <Row label="Gespeicherte Workouts" value={counts ? `${counts.workouts}` : '…'} />
        <Row
          label="Dauerhafter Speicher"
          value={persisted === null ? 'unbekannt' : persisted ? 'aktiv' : 'nicht gewährt'}
        />
        <Row label="Version" value={__APP_VERSION__} />
      </section>
      {persisted === false && (
        <p className="mt-3 px-1 text-sm text-zinc-400">
          Tipp: Installiere GymLog auf dem Home-Bildschirm. Dann löscht der Browser die Daten nicht automatisch.
        </p>
      )}
      <ComingSoon stage={5}>Pausenzeit, Gewichtsschritte, Backup und Export</ComingSoon>
    </Page>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-12 items-center justify-between px-4">
      <span className="text-zinc-300">{label}</span>
      <span className="text-zinc-400">{value}</span>
    </div>
  );
}
