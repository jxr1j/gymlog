import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronLeft, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useBack } from '../../hooks/useBack';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { ConfirmSheet, Sheet } from '../../components/Sheet';
import { db, newId } from '../../db/db';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../db/types';
import { useNow } from '../../hooks/useNow';
import { useWakeLock } from '../../hooks/useWakeLock';
import { countableSetCount, workoutPrs, workoutVolume } from '../../lib/calc';
import { formatDuration, formatNumber, plural } from '../../lib/format';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { useExercises } from '../exercises/useExercises';
import { supersetStyle } from '../routines/supersetStyle';
import { linkWithNext, normalizeSupersets, supersetPosition, unlinkFromSuperset } from '../routines/supersets';
import { useSettings } from '../settings/settingsStore';
import { uniqueExerciseIds } from './createWorkout';
import { ExerciseCard } from './ExerciseCard';
import { clearRest, startRest } from './restTimer';
import { StepBar } from './StepBar';
import { addExercises, nextSet, previousSets, swapExercise } from './workoutEdit';
import { ExerciseMenuSheet, NoteSheet, RestSheet, SetSheet, TextSheet } from './WorkoutSheets';
import { NoCompletedSetsError, completedOnly, deleteWorkout, discardWorkout, finishWorkout, saveWorkout } from './workoutStore';

type Mode = 'active' | 'edit';

/** Logging screen for a running workout (`active`) and for editing a finished one (`edit`). */
export function WorkoutEditor({ initial, mode }: { initial: Workout; mode: Mode }) {
  const navigate = useNavigate();
  const goBack = useBack('/history');
  const settings = useSettings();
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);

  const [workout, setWorkout] = useState(initial);
  const ref = useRef(initial);
  const update = (fn: (w: Workout) => Workout) => {
    const changed = fn(ref.current);
    const next = { ...changed, exercises: normalizeSupersets(changed.exercises, newId) };
    next.exerciseIds = uniqueExerciseIds(next.exercises);
    ref.current = next;
    setWorkout(next);
    void saveWorkout(db, next);
  };
  const updateExercise = (ei: number, fn: (we: WorkoutExercise) => WorkoutExercise) =>
    update((w) => ({ ...w, exercises: w.exercises.map((we, i) => (i === ei ? fn(we) : we)) }));
  const updateSet = (ei: number, si: number, patch: Partial<WorkoutSet>) =>
    updateExercise(ei, (we) => ({ ...we, sets: we.sets.map((s, i) => (i === si ? { ...s, ...patch } : s)) }));

  const historyKey = workout.exerciseIds.join('|');
  const history =
    useLiveQuery(
      () => (workout.exerciseIds.length ? db.workouts.where('exerciseIds').anyOf(workout.exerciseIds).toArray() : []),
      [historyKey],
    ) ?? [];
  const prevOf = (exerciseId: string) => previousSets(history, exerciseId, workout.startedAt, workout.id);
  const prs = useMemo(() => workoutPrs(workout, history), [workout, history]);

  const now = useNow(1000, mode === 'active');
  useWakeLock(mode === 'active');

  const [picker, setPicker] = useState<{ mode: 'add' } | { mode: 'swap'; index: number } | null>(null);
  const [setMenu, setSetMenu] = useState<{ ei: number; si: number } | null>(null);
  const [exMenu, setExMenu] = useState<number | null>(null);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [restFor, setRestFor] = useState<number | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [confirm, setConfirm] = useState<'finish' | 'discard' | 'delete' | { remove: number } | null>(null);
  const [weightFocus, setWeightFocus] = useState<{ ei: number; si: number } | null>(null);

  const restSecOf = (exerciseId: string) => byId.get(exerciseId)?.restSec ?? settings.defaultRestSec;

  const toggleDone = (ei: number, si: number) => {
    const we = ref.current.exercises[ei];
    const set = we.sets[si];
    if (set.done) {
      updateSet(ei, si, { done: false, doneAt: undefined });
      return;
    }
    if (!set.reps || set.reps <= 0) {
      document.querySelector<HTMLInputElement>(`[data-field="reps-${set.id}"]`)?.focus();
      return;
    }
    // carry the weight over to the following empty sets of the same type
    updateExercise(ei, (w) => ({
      ...w,
      sets: w.sets.map((s, i) =>
        i === si
          ? { ...s, done: true, doneAt: Date.now() }
          : i > si && !s.done && s.type === set.type && s.weight === null && s.reps === null && set.weight !== null
            ? { ...s, weight: set.weight }
            : s,
      ),
    }));
    if (mode === 'active') {
      const pos = supersetPosition(ref.current.exercises, ei);
      if (pos === 'single' || pos === 'last') void startRest(db, restSecOf(we.exerciseId));
    }
  };

  const exerciseAction = (ei: number, action: Parameters<Parameters<typeof ExerciseMenuSheet>[0]['onAction']>[0]) => {
    setExMenu(null);
    const list = ref.current.exercises;
    switch (action) {
      case 'note':
        return setNoteFor(ei);
      case 'rest':
        return setRestFor(ei);
      case 'swap':
        return setPicker({ mode: 'swap', index: ei });
      case 'link':
        return update((w) => ({ ...w, exercises: linkWithNext(w.exercises, ei, newId) }));
      case 'unlink':
        return update((w) => ({ ...w, exercises: unlinkFromSuperset(w.exercises, ei, newId) }));
      case 'up':
      case 'down': {
        const to = action === 'up' ? ei - 1 : ei + 1;
        if (to < 0 || to >= list.length) return;
        const copy = [...list];
        [copy[ei], copy[to]] = [copy[to], copy[ei]];
        return update((w) => ({ ...w, exercises: copy }));
      }
      case 'remove':
        if (list[ei].sets.some((s) => s.done)) return setConfirm({ remove: ei });
        return update((w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== ei) }));
    }
  };

  const finish = async () => {
    try {
      const done = await finishWorkout(db, workout.id, Date.now());
      await clearRest(db);
      navigate(`/summary/${done.id}`, { replace: true });
    } catch (e) {
      if (e instanceof NoCompletedSetsError) setConfirm('discard');
      else throw e;
    }
  };

  const leaveEdit = async () => {
    const pruned = completedOnly(ref.current);
    if (pruned.exercises.length === 0) return setConfirm('delete');
    await saveWorkout(db, pruned);
    goBack();
  };

  const doneSets = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const openFilled = workout.exercises.reduce((n, e) => n + e.sets.filter((s) => !s.done && (s.weight !== null || s.reps !== null)).length, 0);
  const durationMs = mode === 'active' ? now - workout.startedAt : (workout.endedAt ?? workout.startedAt) - workout.startedAt;
  const menuWe = exMenu !== null ? workout.exercises[exMenu] : undefined;
  const noteWe = noteFor !== null ? workout.exercises[noteFor] : undefined;
  const restWe = restFor !== null ? workout.exercises[restFor] : undefined;
  const setMenuWe = setMenu ? workout.exercises[setMenu.ei] : undefined;

  return (
    <div className="min-h-full">
      <header className="pt-safe sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/95 backdrop-blur">
        <div className="flex h-14 items-center gap-1 px-2">
          <button
            type="button"
            onClick={() => (mode === 'active' ? navigate('/') : void leaveEdit())}
            aria-label={mode === 'active' ? 'Minimieren' : 'Zurück'}
            className="flex size-12 shrink-0 items-center justify-center rounded-full text-zinc-300 active:bg-zinc-800"
          >
            {mode === 'active' ? <ChevronDown size={28} /> : <ChevronLeft size={28} />}
          </button>
          <button type="button" onClick={() => setRenaming(true)} className="min-w-0 flex-1 text-left">
            <span className="block truncate text-lg leading-tight font-semibold">{workout.name}</span>
            <span className="block text-sm text-zinc-400 tabular-nums">
              {formatDuration(durationMs)} · {formatNumber(workoutVolume(workout))} kg · {plural(countableSetCount(workout), 'Satz', 'Sätze')}
            </span>
          </button>
          {mode === 'active' ? (
            <Button className="shrink-0" onClick={() => setConfirm('finish')}>
              Beenden
            </Button>
          ) : (
            <Button className="shrink-0" onClick={() => void leaveEdit()}>
              Fertig
            </Button>
          )}
        </div>
      </header>

      <div className="space-y-3 px-3 pt-3 pb-40">
        {mode === 'edit' && <EditTimes workout={workout} onChange={(patch) => update((w) => ({ ...w, ...patch }))} />}

        {workout.exercises.length === 0 && (
          <p className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-zinc-400">Füge deine erste Übung hinzu.</p>
        )}

        {workout.exercises.map((we, ei) => {
          const ex = byId.get(we.exerciseId);
          return (
            <ExerciseCard
              key={we.id}
              we={we}
              exercise={ex}
              prev={prevOf(we.exerciseId)}
              prs={prs}
              superset={supersetStyle(workout.exercises, ei)}
              restSec={restSecOf(we.exerciseId)}
              showRest={mode === 'active'}
              onSetChange={(si, patch) => updateSet(ei, si, patch)}
              onToggleDone={(si) => toggleDone(ei, si)}
              onSetMenu={(si) => setSetMenu({ ei, si })}
              onAddSet={() => updateExercise(ei, (x) => ({ ...x, sets: [...x.sets, nextSet(x.sets, prevOf(x.exerciseId), newId)] }))}
              onMenu={() => setExMenu(ei)}
              onNote={() => setNoteFor(ei)}
              onRest={() => setRestFor(ei)}
              onWeightFocus={(si) => setWeightFocus(si === null ? null : { ei, si })}
            />
          );
        })}

        <Button variant="secondary" className="w-full" onClick={() => setPicker({ mode: 'add' })}>
          <Plus size={20} /> Übung hinzufügen
        </Button>
        {mode === 'active' ? (
          <Button variant="ghost" className="w-full text-red-400" onClick={() => setConfirm('discard')}>
            <Trash2 size={18} /> Workout verwerfen
          </Button>
        ) : (
          <Button variant="ghost" className="w-full text-red-400" onClick={() => setConfirm('delete')}>
            <Trash2 size={18} /> Workout löschen
          </Button>
        )}
      </div>

      {weightFocus && (
        <StepBar
          step={settings.weightStep}
          onStep={(delta) => {
            const set = ref.current.exercises[weightFocus.ei]?.sets[weightFocus.si];
            if (!set) return;
            const base = set.weight ?? prevOf(ref.current.exercises[weightFocus.ei].exerciseId)?.[weightFocus.si]?.weight ?? 0;
            updateSet(weightFocus.ei, weightFocus.si, { weight: Math.max(0, Math.round((base + delta) * 1000) / 1000) });
          }}
          onDone={() => (document.activeElement as HTMLElement | null)?.blur()}
        />
      )}

      <ExercisePicker
        open={picker !== null}
        multi={picker?.mode === 'add'}
        title={picker?.mode === 'swap' ? 'Übung tauschen' : 'Übungen hinzufügen'}
        onClose={() => setPicker(null)}
        onPick={(ids) => {
          if (picker?.mode === 'swap') {
            const index = picker.index;
            updateExercise(index, (we) => swapExercise(we, ids[0], prevOf(ids[0]), newId));
          } else {
            update((w) => ({ ...w, exercises: addExercises(w.exercises, ids, prevOf, newId) }));
          }
          setPicker(null);
        }}
      />

      <SetSheet
        set={setMenu ? setMenuWe?.sets[setMenu.si] : undefined}
        title={setMenu && setMenuWe ? `Satz ${setMenu.si + 1} · ${byId.get(setMenuWe.exerciseId)?.name ?? ''}` : ''}
        onClose={() => setSetMenu(null)}
        onChange={(patch) => setMenu && updateSet(setMenu.ei, setMenu.si, patch)}
        onDelete={() => {
          if (!setMenu) return;
          updateExercise(setMenu.ei, (we) => ({ ...we, sets: we.sets.filter((_, i) => i !== setMenu.si) }));
          setSetMenu(null);
        }}
      />

      <ExerciseMenuSheet
        open={menuWe !== undefined}
        title={menuWe ? byId.get(menuWe.exerciseId)?.name : undefined}
        canMoveUp={(exMenu ?? 0) > 0}
        canMoveDown={exMenu !== null && exMenu < workout.exercises.length - 1}
        canLink={exMenu !== null && exMenu < workout.exercises.length - 1}
        inSuperset={!!menuWe?.supersetId}
        onClose={() => setExMenu(null)}
        onAction={(a) => exMenu !== null && exerciseAction(exMenu, a)}
      />

      <NoteSheet
        open={noteWe !== undefined}
        title={noteWe ? byId.get(noteWe.exerciseId)?.name : undefined}
        initial={noteWe ? (byId.get(noteWe.exerciseId)?.note ?? '') : ''}
        onClose={() => setNoteFor(null)}
        onSave={(note) => {
          if (noteWe) void db.exercises.update(noteWe.exerciseId, { note: note.trim() || undefined });
          setNoteFor(null);
        }}
      />

      <RestSheet
        open={restWe !== undefined}
        title={restWe ? byId.get(restWe.exerciseId)?.name : undefined}
        current={restWe ? restSecOf(restWe.exerciseId) : 0}
        defaultSec={settings.defaultRestSec}
        isCustom={restWe ? byId.get(restWe.exerciseId)?.restSec !== undefined : false}
        onClose={() => setRestFor(null)}
        onPick={(sec) => {
          if (restWe) void db.exercises.update(restWe.exerciseId, { restSec: sec });
          setRestFor(null);
        }}
      />

      <TextSheet
        open={renaming}
        title="Workout umbenennen"
        initial={workout.name}
        onClose={() => setRenaming(false)}
        onSave={(name) => {
          update((w) => ({ ...w, name }));
          setRenaming(false);
        }}
      />

      <Sheet open={confirm === 'finish'} onClose={() => setConfirm(null)} title="Workout beenden?">
        <div className="space-y-2 px-2">
          {doneSets === 0 ? (
            <p className="pb-2 text-zinc-400">Noch kein Satz abgehakt. Ein Workout ohne abgeschlossene Sätze kann nur verworfen werden.</p>
          ) : (
            <p className="pb-2 text-zinc-400">
              {doneSets === 1 ? '1 abgeschlossener Satz wird' : `${doneSets} abgeschlossene Sätze werden`} gespeichert.
              {openFilled > 0 && ` ${openFilled === 1 ? '1 nicht abgehakter Satz wird' : `${openFilled} nicht abgehakte Sätze werden`} verworfen.`}
            </p>
          )}
          {doneSets > 0 ? (
            <Button className="w-full" onClick={() => void finish()}>
              Beenden und speichern
            </Button>
          ) : (
            <Button variant="danger" className="w-full" onClick={() => setConfirm('discard')}>
              Workout verwerfen
            </Button>
          )}
          <Button variant="secondary" className="w-full" onClick={() => setConfirm(null)}>
            Weiter trainieren
          </Button>
        </div>
      </Sheet>

      <ConfirmSheet
        open={confirm === 'discard'}
        title="Workout verwerfen?"
        message="Alle Einträge dieses Workouts werden gelöscht. Der Split bleibt unverändert."
        confirmLabel="Verwerfen"
        onConfirm={async () => {
          await discardWorkout(db, workout.id);
          await clearRest(db);
          navigate('/', { replace: true });
        }}
        onClose={() => setConfirm(null)}
      />
      <ConfirmSheet
        open={confirm === 'delete'}
        title="Workout löschen?"
        message="Das Workout wird endgültig aus dem Verlauf gelöscht."
        confirmLabel="Löschen"
        onConfirm={async () => {
          await deleteWorkout(db, workout.id);
          navigate('/history', { replace: true });
        }}
        onClose={() => setConfirm(null)}
      />
      <ConfirmSheet
        open={typeof confirm === 'object' && confirm !== null}
        title="Übung entfernen?"
        message="Die Übung hat abgeschlossene Sätze. Sie werden mit entfernt."
        confirmLabel="Entfernen"
        onConfirm={() => {
          if (typeof confirm === 'object' && confirm) {
            const index = confirm.remove;
            update((w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== index) }));
          }
          setConfirm(null);
        }}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

function toLocalInput(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EditTimes({ workout, onChange }: { workout: Workout; onChange: (patch: Partial<Workout>) => void }) {
  const durationMin = Math.round(((workout.endedAt ?? workout.startedAt) - workout.startedAt) / 60000);
  return (
    <div className="grid grid-cols-[1fr_6rem] gap-3 rounded-2xl bg-zinc-900 p-3">
      <label className="min-w-0">
        <span className="text-xs text-zinc-400">Start</span>
        <input
          type="datetime-local"
          value={toLocalInput(workout.startedAt)}
          onChange={(e) => {
            const start = new Date(e.target.value).getTime();
            if (Number.isFinite(start)) onChange({ startedAt: start, endedAt: start + durationMin * 60000 });
          }}
          className="mt-1 h-11 w-full rounded-lg bg-zinc-800 px-2 text-zinc-100 outline-none focus:ring-2 focus:ring-accent"
        />
      </label>
      <label>
        <span className="text-xs text-zinc-400">Dauer (Min.)</span>
        <NumberField
          ariaLabel="Dauer in Minuten"
          value={durationMin}
          max={1440}
          onChange={(m) => onChange({ endedAt: workout.startedAt + (m ?? 0) * 60000 })}
          className="mt-1"
        />
      </label>
    </div>
  );
}
