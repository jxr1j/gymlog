import { useLiveQuery } from 'dexie-react-hooks';
import { HardDriveDownload } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { db, getKv, setKv } from '../../db/db';
import { useSettings } from '../settings/settingsStore';
import { BACKUP_REMIND_AFTER, exportBackupFile } from './backupActions';

const SNOOZE = 7 * 24 * 3600 * 1000;

/** Nudges towards a backup: all data lives only on this device. */
export function BackupReminder() {
  const settings = useSettings();
  const state = useLiveQuery(async () => ({
    done: await db.workouts.where('status').equals('done').count(),
    snoozedUntil: (await getKv<number>(db, 'backupSnoozedUntil')) ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  if (!state || state.done === 0 || state.snoozedUntil > now) return null;
  const last = settings.lastBackupAt;
  if (last && now - last < BACKUP_REMIND_AFTER) return null;

  const days = last ? Math.floor((now - last) / (24 * 3600 * 1000)) : null;
  const backup = async () => {
    setBusy(true);
    try {
      await exportBackupFile();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <HardDriveDownload size={20} className="text-blue-300" aria-hidden /> Daten sichern
      </h2>
      <p className="mt-1 text-sm text-zinc-400">
        Deine Trainingsdaten liegen nur auf diesem Gerät.{' '}
        {days === null ? 'Du hast noch keine Sicherung erstellt.' : `Letzte Sicherung vor ${days} Tagen.`}
      </p>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" onClick={backup} disabled={busy}>
          Jetzt sichern
        </Button>
        <Button variant="secondary" onClick={() => setKv(db, 'backupSnoozedUntil', Date.now() + SNOOZE)}>
          Später
        </Button>
      </div>
    </section>
  );
}
