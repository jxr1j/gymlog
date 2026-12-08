import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Sheet, SheetOption } from '../../components/Sheet';
import type { Exercise } from '../../db/types';
import { EQUIPMENT, EQUIPMENT_LABELS } from '../../domain/equipment';
import { MUSCLE_GROUPS, MUSCLE_LABELS } from '../../domain/muscles';
import { filterExercises, type ExerciseQuery } from './search';

/** Search field plus muscle/equipment filter buttons. Controlled, so pages can keep the state in the URL. */
export function ExerciseFilterBar({ query, onChange }: { query: ExerciseQuery; onChange: (q: ExerciseQuery) => void }) {
  const [sheet, setSheet] = useState<'muscle' | 'equipment' | null>(null);
  return (
    <div className="space-y-2 px-4 pb-3">
      <label className="flex h-12 items-center gap-2 rounded-xl bg-zinc-900 px-3 focus-within:ring-2 focus-within:ring-accent">
        <Search size={20} className="shrink-0 text-zinc-500" aria-hidden />
        <input
          type="search"
          value={query.text}
          onChange={(e) => onChange({ ...query, text: e.target.value })}
          placeholder="Übung suchen"
          aria-label="Übung suchen"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-zinc-100 outline-none placeholder:text-zinc-500"
        />
        {query.text && (
          <button
            type="button"
            onClick={() => onChange({ ...query, text: '' })}
            aria-label="Suche leeren"
            className="-mr-2 flex size-10 items-center justify-center text-zinc-400"
          >
            <X size={20} />
          </button>
        )}
      </label>
      <div className="flex gap-2">
        <FilterButton
          label={query.muscle ? MUSCLE_LABELS[query.muscle] : 'Muskelgruppe'}
          active={!!query.muscle}
          onClick={() => setSheet('muscle')}
          onClear={() => onChange({ ...query, muscle: undefined })}
        />
        <FilterButton
          label={query.equipment ? EQUIPMENT_LABELS[query.equipment] : 'Equipment'}
          active={!!query.equipment}
          onClick={() => setSheet('equipment')}
          onClear={() => onChange({ ...query, equipment: undefined })}
        />
      </div>

      <Sheet open={sheet === 'muscle'} onClose={() => setSheet(null)} title="Muskelgruppe">
        <SheetOption selected={!query.muscle} onClick={() => (onChange({ ...query, muscle: undefined }), setSheet(null))}>
          Alle
        </SheetOption>
        {MUSCLE_GROUPS.map((m) => (
          <SheetOption key={m} selected={query.muscle === m} onClick={() => (onChange({ ...query, muscle: m }), setSheet(null))}>
            {MUSCLE_LABELS[m]}
          </SheetOption>
        ))}
      </Sheet>
      <Sheet open={sheet === 'equipment'} onClose={() => setSheet(null)} title="Equipment">
        <SheetOption selected={!query.equipment} onClick={() => (onChange({ ...query, equipment: undefined }), setSheet(null))}>
          Alle
        </SheetOption>
        {EQUIPMENT.map((e) => (
          <SheetOption key={e} selected={query.equipment === e} onClick={() => (onChange({ ...query, equipment: e }), setSheet(null))}>
            {EQUIPMENT_LABELS[e]}
          </SheetOption>
        ))}
      </Sheet>
    </div>
  );
}

function FilterButton({ label, active, onClick, onClear }: { label: string; active: boolean; onClick: () => void; onClear: () => void }) {
  return (
    <div
      className={`flex h-11 min-w-0 flex-1 items-center rounded-xl border ${
        active ? 'border-accent bg-accent/15 text-blue-300' : 'border-zinc-800 bg-zinc-900 text-zinc-300'
      }`}
    >
      <button type="button" onClick={onClick} className="flex h-full min-w-0 flex-1 items-center gap-1 pl-3 text-sm font-medium">
        <span className="truncate">{label}</span>
        {!active && <ChevronDown size={16} className="shrink-0" aria-hidden />}
      </button>
      {active && (
        <button type="button" onClick={onClear} aria-label={`${label} entfernen`} className="flex h-full w-10 shrink-0 items-center justify-center">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function exerciseSubtitle(ex: Exercise): string {
  return `${EQUIPMENT_LABELS[ex.equipment]} · ${ex.primary.map((m) => MUSCLE_LABELS[m]).join(', ')}`;
}

/** Filtered result list. `footer` renders below the results (e.g. "create custom exercise"). */
export function ExerciseResults({
  exercises,
  query,
  onSelect,
  emptyAction,
  selectedIds,
}: {
  exercises: Exercise[] | undefined;
  query: ExerciseQuery;
  onSelect: (ex: Exercise) => void;
  emptyAction?: ReactNode;
  /** shows check marks (multi-select pickers) */
  selectedIds?: string[];
}) {
  const results = useMemo(() => (exercises ? filterExercises(exercises, query) : undefined), [exercises, query]);
  if (!results) return <p className="py-8 text-center text-zinc-500">Lade Übungen …</p>;
  if (results.length === 0) {
    return (
      <div className="py-8 text-center">
        <p className="text-zinc-400">Keine Übung gefunden.</p>
        {emptyAction}
      </div>
    );
  }
  return (
    <>
      <p className="px-1 pb-1 text-sm text-zinc-500">{results.length === 1 ? '1 Übung' : `${results.length} Übungen`}</p>
      <ul className="divide-y divide-zinc-800/70">
        {results.map((ex) => {
          const selected = selectedIds?.includes(ex.id) ?? false;
          return (
            <li key={ex.id}>
              <button
                type="button"
                onClick={() => onSelect(ex)}
                aria-pressed={selectedIds ? selected : undefined}
                className={`flex min-h-16 w-full items-center gap-3 px-1 py-2 text-left active:bg-zinc-900 ${selected ? 'bg-accent/10' : ''}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 font-medium text-zinc-100">
                    <span className="min-w-0">{ex.name}</span>
                    {ex.custom && <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">Eigene</span>}
                  </span>
                  <span className="text-sm text-zinc-400">{exerciseSubtitle(ex)}</span>
                </span>
                {selectedIds && (
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-accent bg-accent text-white' : 'border-zinc-600'
                    }`}
                  >
                    {selected && <Check size={16} />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
