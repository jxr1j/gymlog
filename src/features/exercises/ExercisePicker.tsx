import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../components/Button';
import { ExerciseFilterBar, ExerciseResults } from './ExerciseBrowser';
import type { ExerciseQuery } from './search';
import { useExercises } from './useExercises';

/** Full-screen exercise chooser. `multi`: tick several and add them; otherwise the first tap picks. */
export function ExercisePicker({
  open,
  title,
  multi = false,
  onClose,
  onPick,
}: {
  open: boolean;
  title: string;
  multi?: boolean;
  onClose: () => void;
  onPick: (exerciseIds: string[]) => void;
}) {
  const exercises = useExercises();
  const [query, setQuery] = useState<ExerciseQuery>({ text: '' });
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setQuery({ text: '' });
      setSelected([]);
    }
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pt-safe">
        <div className="flex h-14 items-center gap-1 px-2">
          <button type="button" onClick={onClose} aria-label="Schliessen" className="flex size-12 items-center justify-center rounded-full text-zinc-300 active:bg-zinc-800">
            <X size={26} />
          </button>
          <h2 className="flex-1 truncate text-xl font-semibold">{title}</h2>
        </div>
        <ExerciseFilterBar query={query} onChange={setQuery} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <ExerciseResults
          exercises={exercises}
          query={query}
          selectedIds={multi ? selected : undefined}
          onSelect={(ex) => {
            if (!multi) onPick([ex.id]);
            else setSelected((s) => (s.includes(ex.id) ? s.filter((x) => x !== ex.id) : [...s, ex.id]));
          }}
        />
      </div>
      {multi && selected.length > 0 && (
        <div className="pb-safe border-t border-zinc-800 bg-zinc-950 px-4 pt-3">
          <Button className="mb-3 w-full" onClick={() => onPick(selected)}>
            {selected.length === 1 ? '1 Übung hinzufügen' : `${selected.length} Übungen hinzufügen`}
          </Button>
        </div>
      )}
    </div>,
    document.body,
  );
}
