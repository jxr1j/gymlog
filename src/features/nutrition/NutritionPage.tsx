import { ChevronLeft, ChevronRight, MoreHorizontal, Plus, Scale, Target, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { IconButton, Page } from '../../components/Page';
import { ProgressBar } from '../../components/ProgressBar';
import { SwipeRow } from '../../components/SwipeRow';
import { Toggle } from '../../components/Toggle';
import { db } from '../../db/db';
import type { FoodEntry, MealType } from '../../db/types';
import { addDays, dayKey, dayStart, isDayKey } from '../../lib/days';
import { formatDate, formatNumber } from '../../lib/format';
import { mealForTime, MEALS } from '../../lib/nutrition';
import { WeightSheet } from '../body/WeightSheet';
import { useWeights } from '../body/weightStore';
import { AmountSheet } from './AmountSheet';
import { dayTotals, deleteEntries, entryNutrients, setDayComplete, toggleFavorite, updateEntry, updateQuickEntry } from './foodStore';
import { MealMenuSheet } from './MealMenuSheet';
import { QuickEntrySheet } from './QuickEntrySheet';
import { amountText, grams, kcal } from './nutritionFormat';
import { useDayEntries, useDayLog, useFoods } from './useNutritionData';
import { useTargets } from './useTargets';

export function dayLabel(date: string, today = dayKey()): string {
  if (date === today) return 'Heute';
  if (date === addDays(today, -1)) return 'Gestern';
  return formatDate(dayStart(date));
}

export function addPath(date: string, meal: MealType) {
  return `/nutrition/add?date=${date}&meal=${meal}`;
}

export default function NutritionPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = dayKey();
  const d = params.get('date');
  const date = isDayKey(d) && d <= today ? d : today;
  const setDate = (next: string) => setParams(next === today ? {} : { date: next }, { replace: true });

  const entries = useDayEntries(date);
  const log = useDayLog(date);
  const foods = useFoods();
  const weights = useWeights();
  const state = useTargets();
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [menu, setMenu] = useState<MealType | null>(null);
  const [weightOpen, setWeightOpen] = useState(false);

  const totals = dayTotals(entries ?? []);
  const targets = state.status === 'ready' ? state.targets : undefined;
  const weightToday = weights?.find((w) => w.date === date);
  const editFood = editing?.foodId ? foods?.find((f) => f.id === editing.foodId) : undefined;

  const dateNav = (
    <div className="flex items-center justify-between px-2 pb-2">
      <IconButton label="Vorheriger Tag" onClick={() => setDate(addDays(date, -1))}>
        <ChevronLeft size={26} />
      </IconButton>
      <label className="relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl font-semibold active:bg-zinc-800">
        {dayLabel(date, today)}
        <input
          type="date"
          aria-label="Datum wählen"
          value={date}
          max={today}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="absolute inset-0 opacity-0"
        />
      </label>
      <IconButton label="Nächster Tag" onClick={() => date < today && setDate(addDays(date, 1))}>
        <ChevronRight size={26} className={date >= today ? 'opacity-30' : ''} />
      </IconButton>
    </div>
  );

  const left = targets ? targets.kcal - totals.total.kcal : undefined;

  return (
    <Page
      title="Ernährung"
      sticky={dateNav}
      actions={
        <IconButton label="Profil & Ziele" onClick={() => navigate('/settings/nutrition')}>
          <Target size={24} />
        </IconButton>
      }
    >
      <section className="rounded-2xl bg-zinc-900 p-4">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-sm text-zinc-400">Kalorien</p>
            <p className="text-3xl font-bold tabular-nums">
              {kcal(totals.total.kcal)}
              {targets && <span className="text-lg font-medium text-zinc-500"> / {kcal(targets.kcal)}</span>}
            </p>
          </div>
          {left !== undefined && (
            <p className={`text-right tabular-nums ${left < 0 ? 'text-amber-200' : 'text-zinc-300'}`}>
              <span className="block text-xl font-semibold">{kcal(Math.abs(left))}</span>
              <span className="text-sm">{left < 0 ? 'kcal zu viel' : 'kcal übrig'}</span>
            </p>
          )}
        </div>
        <div className="mt-2">
          <ProgressBar label="Kalorien" value={totals.total.kcal} target={targets?.kcal} unit="kcal" size="lg" showText={false} />
        </div>
        <div className="mt-4">
          <ProgressBar label="Protein" value={totals.total.protein} target={targets?.protein} unit="g" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <ProgressBar label="Kohlenhydrate" value={totals.total.carbs} target={targets?.carbs} unit="g" size="sm" />
          <ProgressBar label="Fett" value={totals.total.fat} target={targets?.fat} unit="g" size="sm" />
        </div>
        {!targets && state.status === 'missing' && (
          <Link to="/settings/nutrition" className="mt-3 block text-sm text-blue-300">
            Profil und Gewicht erfassen, um Ziele zu sehen →
          </Link>
        )}
      </section>

      <button type="button" onClick={() => setWeightOpen(true)} className="mt-2 flex min-h-12 w-full items-center gap-3 rounded-2xl bg-zinc-900 px-4 text-left active:bg-zinc-800">
        <Scale size={20} className="text-zinc-400" aria-hidden />
        <span className="flex-1 text-zinc-300">Gewicht {date === today ? 'heute' : 'an diesem Tag'}</span>
        <span className="font-semibold tabular-nums">{weightToday ? `${formatNumber(weightToday.kg, 2)} kg` : <span className="text-blue-300">Eintragen</span>}</span>
      </button>

      <div className="mt-4 space-y-3">
        {MEALS.map((m) => {
          const list = (entries ?? []).filter((e) => e.meal === m.id);
          const sub = totals.byMeal[m.id];
          return (
            <section key={m.id} className="overflow-hidden rounded-2xl bg-zinc-900" aria-label={m.label}>
              <div className="flex items-center gap-1 pl-4">
                <div className="min-w-0 flex-1 py-2">
                  <h2 className="font-semibold">{m.label}</h2>
                  <p className="text-sm text-zinc-400 tabular-nums">
                    {list.length ? `${kcal(sub.kcal)} kcal · ${grams(sub.protein)} g Protein` : 'Noch nichts erfasst'}
                  </p>
                </div>
                <IconButton label={`${m.label}: weitere Optionen`} onClick={() => setMenu(m.id)}>
                  <MoreHorizontal size={22} />
                </IconButton>
                <IconButton label={`Zu ${m.label} hinzufügen`} onClick={() => navigate(addPath(date, m.id))}>
                  <Plus size={24} className="text-accent" />
                </IconButton>
              </div>
              {list.length > 0 && (
                <ul className="divide-y divide-zinc-800 border-t border-zinc-800">
                  {list.map((e) => {
                    const n = entryNutrients(e);
                    return (
                      <li key={e.id}>
                        <SwipeRow onTap={() => setEditing(e)} onDelete={() => deleteEntries(db, [e.id])}>
                          <span className="flex min-h-14 items-center gap-3 px-4 py-2">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{e.name}</span>
                              {e.quick ? (
                                <span className="flex items-center gap-1 text-sm text-zinc-500">
                                  <Zap size={13} className="shrink-0 text-amber-300" aria-hidden /> Schnelleintrag
                                </span>
                              ) : (
                                <span className="block truncate text-sm text-zinc-500">
                                  {amountText(e)}
                                  {e.brand ? ` · ${e.brand}` : ''}
                                </span>
                              )}
                            </span>
                            <span className="text-right tabular-nums">
                              <span className="block font-semibold">{kcal(n.kcal)}</span>
                              <span className="block text-xs text-zinc-500">{grams(n.protein)} g P</span>
                            </span>
                          </span>
                        </SwipeRow>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <section className="mt-4 flex items-center gap-3 rounded-2xl bg-zinc-900 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-zinc-200">Tag vollständig erfasst</span>
          <span className="block text-xs text-zinc-500">Nur vollständige Tage fliessen in den lernenden Kalorienbedarf ein.</span>
        </span>
        <Toggle label="Tag vollständig erfasst" checked={!!log?.complete} onChange={(v) => setDayComplete(db, date, v)} />
      </section>

      <button
        type="button"
        onClick={() => navigate(addPath(date, mealForTime(new Date())))}
        aria-label="Essen hinzufügen"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-accent text-white shadow-lg shadow-black/40 active:bg-accent-strong"
      >
        <Plus size={28} />
      </button>

      {editing?.quick && (
        <QuickEntrySheet
          key={editing.id}
          mode="edit"
          initial={{ name: editing.name, nutrients: editing.per100 }}
          meal={editing.meal}
          onClose={() => setEditing(null)}
          onDelete={() => {
            void deleteEntries(db, [editing.id]);
            setEditing(null);
          }}
          onSubmit={(values, meal) => {
            void updateQuickEntry(db, editing.id, values, meal);
            setEditing(null);
          }}
        />
      )}
      {editing && !editing.quick && (
        <AmountSheet
          key={editing.id}
          mode="edit"
          item={{ name: editing.name, brand: editing.brand, per100: editing.per100, portions: editFood?.portions ?? [] }}
          initial={editing}
          meal={editing.meal}
          favorite={editFood?.favorite}
          onToggleFavorite={editFood ? () => toggleFavorite(db, editFood.id) : undefined}
          onClose={() => setEditing(null)}
          onDelete={() => {
            void deleteEntries(db, [editing.id]);
            setEditing(null);
          }}
          onSubmit={(amount, meal) => {
            void updateEntry(db, editing.id, { grams: amount.grams, portion: amount.portion, meal });
            setEditing(null);
          }}
        />
      )}
      {menu && <MealMenuSheet date={date} meal={menu} entries={(entries ?? []).filter((e) => e.meal === menu)} onClose={() => setMenu(null)} />}
      {weights && <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} weights={weights} initialDate={date} />}
    </Page>
  );
}
