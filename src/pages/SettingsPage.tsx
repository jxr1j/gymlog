import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Chip } from '../components/Chip';
import { Page } from '../components/Page';
import { Segmented } from '../components/Segmented';
import { ConfirmSheet, Sheet } from '../components/Sheet';
import { Toggle } from '../components/Toggle';
import { db } from '../db/db';
import { loadSeed } from '../db/init';
import { parseBackup, restoreBackup, type Backup } from '../features/backup/backup';
import { exportBackupFile, exportCsvFile, exportNutritionCsvFile } from '../features/backup/backupActions';
import { updateSettings, useSettings } from '../features/settings/settingsStore';
import { REST_OPTIONS } from '../features/workout/WorkoutSheets';
import { playAlarm, unlockAudio } from '../lib/alarm';
import { formatDate, formatSeconds, formatTime, plural } from '../lib/format';

const STEPS = [
  { id: '1', label: '1' },
  { id: '1.25', label: '1,25' },
  { id: '2.5', label: '2,5' },
  { id: '5', label: '5' },
];

const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function SettingsPage() {
  const navigate = useNavigate();
  const settings = useSettings();
  const counts = useLiveQuery(async () => ({
    exercises: await db.exercises.count(),
    custom: await db.exercises.filter((e) => e.custom).count(),
    routines: await db.routines.count(),
    workouts: await db.workouts.where('status').equals('done').count(),
    foods: await db.foods.count(),
    weights: await db.weights.count(),
  }));
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);

  const [restOpen, setRestOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Unbekannter Fehler', error: true });
    } finally {
      setBusy(false);
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    void run(async () => {
      setPending(parseBackup(await file.text()));
      return null;
    });
    if (fileInput.current) fileInput.current.value = '';
  };

  const restore = (backup: Backup) => {
    setPending(null);
    void run(async () => {
      await restoreBackup(db, backup, await loadSeed());
      const n = backup.nutrition;
      return `Sicherung wiederhergestellt: ${[
        plural(backup.workouts.length, 'Workout', 'Workouts'),
        plural(backup.routines.length, 'Routine', 'Routinen'),
        ...(n ? [plural(n.foods.length, 'Lebensmittel', 'Lebensmittel'), plural(n.weights.length, 'Gewichtseintrag', 'Gewichtseinträge')] : []),
      ].join(', ')}.`;
    });
  };

  return (
    <Page title="Einstellungen" back>
      <Section title="Training">
        <Row label="Standard-Pausenzeit" onClick={() => setRestOpen(true)}>
          <span className="text-zinc-400">{settings.defaultRestSec === 0 ? 'Aus' : formatSeconds(settings.defaultRestSec)}</span>
          <ChevronRight size={20} className="text-zinc-600" />
        </Row>
        <div className="px-4 py-3">
          <p className="mb-2 text-zinc-300">Gewichtsschritt (kg)</p>
          <Segmented
            label="Gewichtsschritt"
            options={STEPS}
            value={String(settings.weightStep)}
            onChange={(v) => updateSettings(db, { weightStep: Number(v) })}
          />
          <p className="mt-2 text-xs text-zinc-500">Für die − / + Tasten beim Eingeben des Gewichts.</p>
        </div>
      </Section>

      <Section title="Ernährung & Körper">
        <Row label="Profil & Ziele" hint="Grösse, Alter, Aktivität, Kalorien- und Makroziele" onClick={() => navigate('/settings/nutrition')}>
          <ChevronRight size={20} className="text-zinc-600" />
        </Row>
      </Section>

      <Section title="Pausen-Timer">
        <Row label="Ton am Ende">
          <Toggle label="Ton am Ende" checked={settings.sound} onChange={(v) => updateSettings(db, { sound: v })} />
        </Row>
        <Row label="Vibration" hint={canVibrate ? undefined : 'Auf diesem Gerät nicht verfügbar (z. B. iPhone).'}>
          <Toggle label="Vibration" checked={settings.vibrate} onChange={(v) => updateSettings(db, { vibrate: v })} />
        </Row>
        <Row
          label="Signal testen"
          onClick={() => {
            unlockAudio();
            playAlarm({ sound: true, vibrate: settings.vibrate });
          }}
        >
          <span className="text-blue-300">Abspielen</span>
        </Row>
      </Section>
      <p className="-mt-3 mb-5 px-1 text-xs text-zinc-500">
        Auf dem iPhone ertönt der Ton nur, solange GymLog geöffnet ist und der Stumm-Schalter aus ist.
      </p>

      <Section title="Daten">
        <ActionRow icon={<Download size={20} />} label="Sicherung exportieren (JSON)" disabled={busy} onClick={() => run(async () => {
          const r = await exportBackupFile();
          return r === 'cancelled' ? null : 'Sicherung erstellt.';
        })} />
        <ActionRow icon={<Upload size={20} />} label="Sicherung importieren" disabled={busy} onClick={() => fileInput.current?.click()} />
        <ActionRow icon={<FileSpreadsheet size={20} />} label="Training als CSV exportieren" disabled={busy} onClick={() => run(async () => {
          const r = await exportCsvFile();
          return r === 'cancelled' ? null : 'CSV erstellt.';
        })} />
        <ActionRow icon={<FileSpreadsheet size={20} />} label="Ernährung & Gewicht als CSV" disabled={busy} onClick={() => run(async () => {
          const r = await exportNutritionCsvFile();
          return r === 'cancelled' ? null : 'CSV erstellt.';
        })} />
        <p className="px-4 py-3 text-sm text-zinc-400">
          Letzte Sicherung:{' '}
          {settings.lastBackupAt ? `${formatDate(settings.lastBackupAt)}, ${formatTime(settings.lastBackupAt)}` : 'noch nie'}
        </p>
      </Section>
      <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      {message && (
        <p role="status" className={`-mt-3 mb-5 rounded-xl px-4 py-3 text-sm ${message.error ? 'bg-red-500/15 text-red-200' : 'bg-emerald-500/15 text-emerald-200'}`}>
          {message.text}
        </p>
      )}

      <Section title="Info">
        <Row label="Abgeschlossene Workouts"><span className="text-zinc-400">{counts?.workouts ?? '…'}</span></Row>
        <Row label="Routinen"><span className="text-zinc-400">{counts?.routines ?? '…'}</span></Row>
        <Row label="Übungen"><span className="text-zinc-400">{counts ? `${counts.exercises} (${counts.custom} eigene)` : '…'}</span></Row>
        <Row label="Lebensmittel"><span className="text-zinc-400">{counts?.foods ?? '…'}</span></Row>
        <Row label="Gewichtseinträge"><span className="text-zinc-400">{counts?.weights ?? '…'}</span></Row>
        <Row label="Dauerhafter Speicher">
          <span className="text-zinc-400">{persisted === null ? 'unbekannt' : persisted ? 'aktiv' : 'nicht gewährt'}</span>
        </Row>
        <Row label="Version"><span className="text-zinc-400">{__APP_VERSION__}</span></Row>
      </Section>
      {persisted === false && (
        <p className="-mt-3 mb-5 px-1 text-sm text-zinc-400">
          Tipp: Installiere GymLog auf dem Home-Bildschirm und erstelle regelmässig eine Sicherung. Der Browser kann Daten sonst nach längerer Nichtbenutzung löschen.
        </p>
      )}
      <p className="px-1 text-xs text-zinc-500">
        Übungsdaten basierend auf free-exercise-db (Public Domain / Unlicense). Alle Daten bleiben auf diesem Gerät.
      </p>

      <Sheet open={restOpen} onClose={() => setRestOpen(false)} title="Standard-Pausenzeit">
        <div className="grid grid-cols-3 gap-2 px-2">
          {REST_OPTIONS.map((sec) => (
            <Chip
              key={sec}
              selected={settings.defaultRestSec === sec}
              onClick={() => {
                void updateSettings(db, { defaultRestSec: sec });
                setRestOpen(false);
              }}
            >
              {sec === 0 ? 'Aus' : formatSeconds(sec)}
            </Chip>
          ))}
        </div>
        <p className="px-3 pt-3 text-sm text-zinc-500">Pro Übung lässt sich im Workout eine eigene Pausenzeit festlegen.</p>
      </Sheet>

      <ConfirmSheet
        open={pending !== null}
        title="Sicherung wiederherstellen?"
        message={pending ? restoreMessage(pending) : ''}
        confirmLabel="Daten ersetzen"
        onConfirm={() => pending && restore(pending)}
        onClose={() => setPending(null)}
      />
    </Page>
  );
}

/** What an import will replace; old backups leave nutrition and body weight alone. */
export function restoreMessage(b: Backup): string {
  const training = [
    plural(b.workouts.length, 'Workout', 'Workouts'),
    plural(b.routines.length, 'Routine', 'Routinen'),
    plural(b.exercises.filter((e) => e.custom).length, 'eigene Übung', 'eigene Übungen'),
  ];
  const from = `die Sicherung vom ${formatDate(b.exportedAt)}`;
  if (!b.nutrition)
    return `Die Trainingsdaten werden ersetzt durch ${from}: ${training.join(', ')}. Diese ältere Sicherung enthält keine Ernährungs- und Gewichtsdaten; deine aktuellen bleiben erhalten.`;
  const n = b.nutrition;
  const days = new Set(n.foodEntries.map((e) => e.date)).size;
  return `Alle aktuellen Daten werden ersetzt durch ${from}: ${[
    ...training,
    plural(n.foods.length, 'Lebensmittel', 'Lebensmittel'),
    plural(days, 'Ernährungstag', 'Ernährungstage'),
    plural(n.weights.length, 'Gewichtseintrag', 'Gewichtseinträge'),
  ].join(', ')}.`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h2 className="mb-2 px-1 text-sm font-semibold tracking-wide text-zinc-400 uppercase">{title}</h2>
      <div className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">{children}</div>
    </section>
  );
}

function Row({ label, hint, onClick, children }: { label: string; hint?: string; onClick?: () => void; children?: ReactNode }) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-zinc-200">{label}</span>
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
      {children}
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} active:bg-zinc-800`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

function ActionRow({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-blue-300 active:bg-zinc-800 disabled:opacity-50"
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
