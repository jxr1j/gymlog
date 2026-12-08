import { useLiveQuery } from 'dexie-react-hooks';
import { Link2, MoreVertical, Plus, Trash2, Unlink, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { Page } from '../../components/Page';
import { ConfirmSheet, Sheet, SheetOption } from '../../components/Sheet';
import { SortableList } from '../../components/SortableList';
import { Stepper } from '../../components/Stepper';
import { db, newId } from '../../db/db';
import type { Exercise, Routine, RoutineExercise } from '../../db/types';
import { exerciseSubtitle } from '../exercises/ExerciseBrowser';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { useExercises } from '../exercises/useExercises';
import { deleteRoutine, saveRoutine } from './routineStore';
import { supersetStyle } from './supersetStyle';
import { linkWithNext, normalizeSupersets, unlinkFromSuperset } from './supersets';

export function RoutineEditorPage() {
  const { id = '' } = useParams();
  const stored = useLiveQuery(async () => (await db.routines.get(id)) ?? null, [id]);
  if (stored === undefined) return <Page title="" back>{null}</Page>;
  if (stored === null) {
    return (
      <Page title="Routine" back>
        <p className="py-8 text-center text-zinc-400">Routine nicht gefunden.</p>
      </Page>
    );
  }
  return <RoutineEditor key={stored.id} initial={stored} />;
}

function RoutineEditor({ initial }: { initial: Routine }) {
  const navigate = useNavigate();
  const exercises = useExercises();
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises]);
  const [routine, setRoutine] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const update = (next: Routine) => {
    setRoutine(next);
    void saveRoutine(db, next);
  };
  const setItems = (items: RoutineExercise[]) => update({ ...routine, exercises: normalizeSupersets(items, newId) });
  const patchItem = (index: number, patch: Partial<RoutineExercise>) =>
    setItems(routine.exercises.map((e, i) => (i === index ? { ...e, ...patch } : e)));

  const items = routine.exercises;
  const menuItem = menuFor !== null ? items[menuFor] : undefined;

  return (
    <Page title={routine.name || 'Routine'} back>
      <label className="block pt-1">
        <span className="text-sm font-medium text-zinc-400">Name</span>
        <input
          value={routine.name}
          onChange={(e) => update({ ...routine, name: e.target.value })}
          onBlur={() => routine.name.trim() === '' && update({ ...routine, name: 'Neue Routine' })}
          placeholder="z. B. Chest/Back"
          className="mt-1 h-12 w-full rounded-xl bg-zinc-900 px-3 text-lg font-semibold outline-none focus:ring-2 focus:ring-accent"
        />
      </label>
      <p className="mt-2 text-sm text-zinc-500">Änderungen werden automatisch gespeichert.</p>

      <div className="mt-5">
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-zinc-400">Noch keine Übungen.</p>
        ) : (
          <SortableList items={items} onReorder={setItems}>
            {(item, index, handle) => (
              <RoutineExerciseCard
                item={item}
                exercise={byId.get(item.exerciseId)}
                handle={handle}
                superset={supersetStyle(items, index)}
                onChange={(patch) => patchItem(index, patch)}
                onMenu={() => setMenuFor(index)}
              />
            )}
          </SortableList>
        )}
      </div>

      <Button variant="secondary" className="mt-4 w-full" onClick={() => setPicker(true)}>
        <Plus size={20} /> Übung hinzufügen
      </Button>

      <Button variant="danger" className="mt-10 w-full" onClick={() => setConfirmDelete(true)}>
        <Trash2 size={20} /> Routine löschen
      </Button>

      <ExercisePicker
        open={picker}
        multi
        title="Übungen hinzufügen"
        onClose={() => setPicker(false)}
        onPick={(ids) => {
          setItems([...items, ...ids.map((exerciseId) => ({ id: newId(), exerciseId, sets: 3, repsMin: 8, repsMax: 12 }))]);
          setPicker(false);
        }}
      />

      <Sheet open={menuItem !== undefined} onClose={() => setMenuFor(null)} title={menuItem ? byId.get(menuItem.exerciseId)?.name : undefined}>
        {menuFor !== null && menuItem && (
          <>
            {menuFor < items.length - 1 && (
              <SheetOption
                onClick={() => {
                  setItems(linkWithNext(items, menuFor, newId));
                  setMenuFor(null);
                }}
              >
                <Link2 size={20} className="mr-3 text-zinc-400" /> Supersatz mit nächster Übung
              </SheetOption>
            )}
            {menuItem.supersetId && (
              <SheetOption
                onClick={() => {
                  setItems(unlinkFromSuperset(items, menuFor, newId));
                  setMenuFor(null);
                }}
              >
                <Unlink size={20} className="mr-3 text-zinc-400" /> Aus Supersatz lösen
              </SheetOption>
            )}
            <SheetOption
              onClick={() => {
                setItems(items.filter((_, i) => i !== menuFor));
                setMenuFor(null);
              }}
            >
              <X size={20} className="mr-3 text-red-400" /> <span className="text-red-400">Übung entfernen</span>
            </SheetOption>
          </>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmDelete}
        title="Routine löschen?"
        message={`„${routine.name}“ wird gelöscht und aus dem Split entfernt. Vergangene Workouts bleiben erhalten.`}
        confirmLabel="Löschen"
        onConfirm={async () => {
          await deleteRoutine(db, routine.id);
          navigate('/', { replace: true });
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </Page>
  );
}

function RoutineExerciseCard({
  item,
  exercise,
  handle,
  superset,
  onChange,
  onMenu,
}: {
  item: RoutineExercise;
  exercise?: Exercise;
  handle: ReactNode;
  superset: ReturnType<typeof supersetStyle>;
  onChange: (patch: Partial<RoutineExercise>) => void;
  onMenu: () => void;
}) {
  return (
    <div className={`rounded-2xl bg-zinc-900 ${superset ? `border-l-4 ${superset.border}` : ''}`}>
      {superset && (superset.position === 'first' || superset.position === 'single') && (
        <p className={`px-3 pt-2 text-xs font-semibold tracking-wide uppercase ${superset.text}`}>{superset.label}</p>
      )}
      <div className="flex items-center pr-1">
        {handle}
        <div className="min-w-0 flex-1 py-2">
          <p className="font-semibold">{exercise?.name ?? 'Unbekannte Übung'}</p>
          {exercise && <p className="truncate text-sm text-zinc-400">{exerciseSubtitle(exercise)}</p>}
        </div>
        <button type="button" onClick={onMenu} aria-label="Optionen" className="flex size-12 items-center justify-center text-zinc-400 active:text-zinc-100">
          <MoreVertical size={22} />
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-3">
        <div>
          <p className="mb-1 text-xs text-zinc-500">Sätze</p>
          <Stepper label="Sätze" value={item.sets} min={1} max={10} onChange={(sets) => onChange({ sets })} />
        </div>
        <div>
          <p className="mb-1 text-xs text-zinc-500">Wiederholungen</p>
          <div className="flex items-center gap-2">
            <NumberField
              ariaLabel="Wiederholungen von"
              className="w-14"
              value={item.repsMin}
              max={100}
              placeholder="–"
              onChange={(v) => onChange({ repsMin: v ?? undefined, ...(v === null ? { repsMax: undefined } : {}) })}
            />
            <span className="text-zinc-500">–</span>
            <NumberField
              ariaLabel="Wiederholungen bis"
              className="w-14"
              value={item.repsMax}
              max={100}
              placeholder="–"
              onChange={(v) => onChange({ repsMax: v ?? undefined })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
