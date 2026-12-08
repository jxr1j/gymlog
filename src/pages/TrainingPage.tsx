import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Play, Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { IconButton, Page } from '../components/Page';
import { Sheet, SheetOption } from '../components/Sheet';
import { db } from '../db/db';
import type { Routine } from '../db/types';
import { BackupReminder } from '../features/backup/BackupReminder';
import { useExercises } from '../features/exercises/useExercises';
import { NutritionTodayCard } from '../features/nutrition/NutritionTodayCard';
import { NewRoutineSheet } from '../features/routines/NewRoutineSheet';
import { nextRoutineId, skipNext } from '../features/split/rotation';
import { saveSplit } from '../features/split/splitStore';
import { useSplit } from '../features/split/useSplit';
import { useActiveWorkout } from '../features/workout/useActiveWorkout';
import { launchWorkout } from '../features/workout/workoutStore';
import { useNow } from '../hooks/useNow';
import { formatDuration, formatReps } from '../lib/format';

export function TrainingPage() {
  const navigate = useNavigate();
  const routines = useLiveQuery(() => db.routines.orderBy('name').toArray());
  const split = useSplit();
  const active = useActiveWorkout();
  const exercises = useExercises();
  const [choosing, setChoosing] = useState(false);
  const [creating, setCreating] = useState(false);

  const byId = new Map((routines ?? []).map((r) => [r.id, r]));
  const exerciseName = (id: string) => exercises?.find((e) => e.id === id)?.name ?? '…';
  const nextId = split ? nextRoutineId(split) : undefined;
  const next = nextId ? byId.get(nextId) : undefined;
  const loading = routines === undefined || split === undefined || active === undefined;

  const start = async (routine?: Routine) => {
    setChoosing(false);
    await launchWorkout(db, routine);
    navigate('/workout');
  };

  return (
    <Page
      title="Training"
      actions={
        <IconButton label="Einstellungen" onClick={() => navigate('/settings')}>
          <Settings size={24} />
        </IconButton>
      }
    >
      {loading ? null : active ? (
        <ActiveWorkoutCard name={active.name} startedAt={active.startedAt} onResume={() => navigate('/workout')} />
      ) : (
        <section className="mt-2 rounded-2xl bg-zinc-900 p-5">
          <p className="text-sm font-medium tracking-wide text-zinc-400 uppercase">Nächstes Workout</p>
          {next ? (
            <>
              <h2 className="mt-1 text-3xl leading-tight font-bold">{next.name}</h2>
              <p className="mt-1 text-sm text-zinc-400">
                {next.exercises.length === 1 ? '1 Übung' : `${next.exercises.length} Übungen`}
                {next.exercises.length > 0 && ` · ${next.exercises.slice(0, 3).map((e) => exerciseName(e.exerciseId)).join(', ')}`}
                {next.exercises.length > 3 && ' …'}
              </p>
              <Button className="mt-4 h-14 w-full text-lg" onClick={() => void start(next)}>
                <Play size={22} fill="currentColor" /> Workout starten
              </Button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => split && void saveSplit(db, skipNext(split))}>
                  Überspringen
                </Button>
                <Button variant="secondary" onClick={() => setChoosing(true)}>
                  Andere wählen
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-zinc-300">
                {routines.length === 0
                  ? 'Lege eine Routine an und stelle daraus deinen Split zusammen.'
                  : 'Lege deinen Split fest, dann erscheint hier dein nächstes Workout.'}
              </p>
              <div className="mt-4 grid gap-2">
                {routines.length > 0 && <Button onClick={() => navigate('/split')}>Split festlegen</Button>}
                <Button variant="secondary" onClick={() => setChoosing(true)}>
                  <Play size={18} /> Workout starten
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      <NutritionTodayCard />

      <BackupReminder />

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Split</h2>
          <button type="button" onClick={() => navigate('/split')} className="min-h-11 px-2 text-sm font-semibold text-accent">
            Bearbeiten
          </button>
        </div>
        <p className="text-zinc-400">
          {split && split.routineIds.length > 0
            ? split.routineIds.map((id) => byId.get(id)?.name).join(' → ')
            : 'Noch kein Split festgelegt.'}
        </p>
      </section>

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Routinen</h2>
          <button type="button" onClick={() => setCreating(true)} className="flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-accent">
            <Plus size={18} /> Neu
          </button>
        </div>
        {routines && routines.length === 0 && (
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setCreating(true)}>
            <Plus size={20} /> Erste Routine anlegen
          </Button>
        )}
        <ul className="mt-2 space-y-2">
          {routines?.map((r) => (
            <li key={r.id} className="flex items-center rounded-2xl bg-zinc-900">
              <button type="button" onClick={() => navigate(`/routines/${r.id}`)} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-2 text-left">
                <span className="font-semibold">{r.name}</span>
                <span className="truncate text-sm text-zinc-400">
                  {r.exercises.length === 0
                    ? 'Keine Übungen'
                    : r.exercises.map((e) => `${exerciseName(e.exerciseId)} ${e.sets}×${formatReps(e.repsMin, e.repsMax)}`).join(' · ')}
                </span>
              </button>
              {!active && (
                <button
                  type="button"
                  onClick={() => void start(r)}
                  aria-label={`${r.name} starten`}
                  className="mr-2 flex size-12 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-accent active:bg-zinc-700"
                >
                  <Play size={20} fill="currentColor" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Workout wählen">
        {routines?.map((r) => (
          <SheetOption key={r.id} selected={r.id === nextId} onClick={() => void start(r)}>
            <span className="flex-1">{r.name}</span>
            {r.id === nextId && <span className="text-xs text-blue-300">Nächstes</span>}
          </SheetOption>
        ))}
        <SheetOption onClick={() => void start(undefined)}>
          <span className="text-zinc-400">Leeres Workout</span>
        </SheetOption>
      </Sheet>
      <NewRoutineSheet open={creating} onClose={() => setCreating(false)} />
    </Page>
  );
}

function ActiveWorkoutCard({ name, startedAt, onResume }: { name: string; startedAt: number; onResume: () => void }) {
  const now = useNow(1000);
  return (
    <section className="mt-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5">
      <p className="text-sm font-medium tracking-wide text-emerald-300 uppercase">Workout läuft</p>
      <h2 className="mt-1 text-3xl leading-tight font-bold">{name}</h2>
      <p className="mt-1 text-zinc-300 tabular-nums">{formatDuration(now - startedAt)}</p>
      <Button className="mt-4 h-14 w-full text-lg" onClick={onResume}>
        Fortsetzen <ChevronRight size={22} />
      </Button>
    </section>
  );
}
