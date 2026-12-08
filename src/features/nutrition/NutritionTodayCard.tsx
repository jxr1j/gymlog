import { ChevronRight, Utensils } from 'lucide-react';
import { Link } from 'react-router';
import { ProgressBar } from '../../components/ProgressBar';
import { dayKey } from '../../lib/days';
import { dayTotals } from './foodStore';
import { useDayEntries } from './useNutritionData';
import { useTargets } from './useTargets';

/** Today's calories and protein compared with the targets, for the start screen. */
export function NutritionTodayCard() {
  const today = dayKey();
  const entries = useDayEntries(today);
  const state = useTargets();
  if (!entries || state.status === 'loading') return null;
  const totals = dayTotals(entries).total;
  const t = state.status === 'ready' ? state.targets : undefined;
  return (
    <Link to="/nutrition" className="mt-3 block rounded-2xl bg-zinc-900 p-4 active:bg-zinc-800" aria-label="Ernährung heute öffnen">
      <div className="mb-2 flex items-center gap-2">
        <Utensils size={18} className="text-zinc-400" aria-hidden />
        <span className="flex-1 text-sm font-medium tracking-wide text-zinc-400 uppercase">Ernährung heute</span>
        <ChevronRight size={18} className="text-zinc-600" aria-hidden />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <ProgressBar label="kcal" value={totals.kcal} target={t?.kcal} unit="" size="sm" />
        <ProgressBar label="Protein" value={totals.protein} target={t?.protein} unit="g" size="sm" />
      </div>
      {!t && <p className="mt-2 text-xs text-zinc-500">Profil und Gewicht erfassen, um Ziele zu sehen.</p>}
    </Link>
  );
}
