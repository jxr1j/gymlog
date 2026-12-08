import { ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useNow } from '../../hooks/useNow';
import { formatDuration } from '../../lib/format';
import { useActiveWorkout } from './useActiveWorkout';

/** Shown on other screens while a workout runs. */
export function ActiveWorkoutBar() {
  const navigate = useNavigate();
  const active = useActiveWorkout();
  const now = useNow(1000, !!active);
  if (!active) return null;
  return (
    <button
      type="button"
      onClick={() => navigate('/workout')}
      className="flex min-h-14 w-full items-center gap-3 border-t border-emerald-500/30 bg-emerald-950/60 px-4 text-left active:bg-emerald-900/60"
    >
      <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-emerald-400" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{active.name}</span>
        <span className="block text-sm text-emerald-200/80 tabular-nums">Läuft · {formatDuration(now - active.startedAt)}</span>
      </span>
      <span className="flex items-center text-sm font-semibold text-emerald-300">
        Fortsetzen <ChevronRight size={18} />
      </span>
    </button>
  );
}
