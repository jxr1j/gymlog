import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Page } from '../../components/Page';
import { Sheet, SheetOption } from '../../components/Sheet';
import { SortableList } from '../../components/SortableList';
import { db } from '../../db/db';
import type { SplitConfig } from '../../db/types';
import { addToSplit, nextRoutineId, removeFromSplit, reorderSplit, setNext } from './rotation';
import { saveSplit } from './splitStore';
import { useSplit } from './useSplit';

export function SplitEditorPage() {
  const split = useSplit();
  const routines = useLiveQuery(() => db.routines.orderBy('name').toArray());
  const [adding, setAdding] = useState(false);

  if (!split || !routines) return <Page title="Split" back>{null}</Page>;
  const byId = new Map(routines.map((r) => [r.id, r]));
  const next = nextRoutineId(split);
  const save = (s: SplitConfig) => void saveSplit(db, s);
  const available = routines.filter((r) => !split.routineIds.includes(r.id));
  const items = split.routineIds.map((id) => ({ id }));

  return (
    <Page title="Split" back>
      <p className="pt-1 text-zinc-400">
        Die Routinen werden der Reihe nach rotiert. Tippe auf eine Routine, um sie als nächstes Workout festzulegen.
      </p>

      <div className="mt-4">
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-zinc-400">Noch keine Routinen im Split.</p>
        ) : (
          <SortableList items={items} onReorder={(list) => save(reorderSplit(split, list.map((i) => i.id)))}>
            {(item, index, handle) => {
              const isNext = item.id === next;
              return (
                <div className={`flex items-center rounded-2xl bg-zinc-900 pr-1 ${isNext ? 'ring-2 ring-accent' : ''}`}>
                  {handle}
                  <button type="button" onClick={() => save(setNext(split, item.id))} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-sm font-semibold text-zinc-300">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{byId.get(item.id)?.name}</span>
                    {isNext && <span className="shrink-0 rounded-full bg-accent/20 px-2 py-0.5 text-xs font-semibold text-blue-300">Nächstes</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => save(removeFromSplit(split, item.id))}
                    aria-label="Aus Split entfernen"
                    className="flex size-12 items-center justify-center text-zinc-500 active:text-zinc-200"
                  >
                    <X size={20} />
                  </button>
                </div>
              );
            }}
          </SortableList>
        )}
      </div>

      {split.routineIds.length > 1 && (
        <p className="mt-3 text-sm text-zinc-500">
          Rotation: {split.routineIds.map((id) => byId.get(id)?.name).join(' → ')} → …
        </p>
      )}

      <Button variant="secondary" className="mt-4 w-full" onClick={() => setAdding(true)} disabled={available.length === 0}>
        <Plus size={20} /> Routine hinzufügen
      </Button>
      {routines.length === 0 && <p className="mt-2 text-center text-sm text-zinc-500">Lege zuerst auf dem Training-Tab eine Routine an.</p>}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Routine hinzufügen">
        {available.map((r) => (
          <SheetOption
            key={r.id}
            onClick={() => {
              save(addToSplit(split, r.id));
              setAdding(false);
            }}
          >
            {r.name}
          </SheetOption>
        ))}
      </Sheet>
    </Page>
  );
}
