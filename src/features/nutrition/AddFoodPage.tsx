import { ChevronRight, Layers, Plus, ScanBarcode, Search, Star, X, Zap } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { IconButton, Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import { db } from '../../db/db';
import type { Food, MealTemplate, MealType } from '../../db/types';
import { dayKey, isDayKey } from '../../lib/days';
import { plural } from '../../lib/format';
import { mealForTime, MEALS } from '../../lib/nutrition';
import { useBack } from '../../hooks/useBack';
import { AmountSheet } from './AmountSheet';
import { QuickEntrySheet } from './QuickEntrySheet';
import { addEntry, addQuickEntry, addTemplate, defaultAmount, searchFoods, takePendingPick, templateNutrients, toggleFavorite } from './foodStore';
import { amountText, kcal } from './nutritionFormat';
import { useFoods, useTemplates, useUsage } from './useNutritionData';

const isMeal = (v: unknown): v is MealType => MEALS.some((m) => m.id === v);

/** Search and pick a food: recent, frequent, favourites, templates, all. Known food → 3 taps. */
export default function AddFoodPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const today = dayKey();
  const d = params.get('date');
  const date = isDayKey(d) ? d : today;
  const m = params.get('meal');
  const [meal, setMeal] = useState<MealType>(isMeal(m) ? m : mealForTime(new Date()));
  const back = useBack(`/nutrition?date=${date}`);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Food | null>(null);
  /** open quick entry sheet, with a suggested name */
  const [quick, setQuick] = useState<string | null>(null);

  const foods = useFoods();
  const templates = useTemplates();
  const usage = useUsage(today);
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods]);

  // coming back from creating a food: open the amount sheet for it
  useEffect(() => {
    if (!foods) return;
    const id = takePendingPick();
    const f = id ? byId.get(id) : undefined;
    if (f) setPicked(f);
  }, [foods, byId]);

  const results = useMemo(() => (foods && query.trim() ? searchFoods(foods, query) : []), [foods, query]);
  const lookup = (ids: string[] | undefined) => (ids ?? []).flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const recent = lookup(usage?.recent);
  const frequent = lookup(usage?.frequent);
  const favorites = (foods ?? []).filter((f) => f.favorite);
  const newFoodPath = `/nutrition/foods/new?date=${date}&meal=${meal}${query.trim() ? `&name=${encodeURIComponent(query.trim())}` : ''}`;
  const scan = () => navigate(`/nutrition/scan?date=${date}&meal=${meal}`);

  const addFromTemplate = async (t: MealTemplate) => {
    await addTemplate(db, t, date, meal);
    back();
  };

  const header = (
    <div className="space-y-2 px-4 pb-3">
      <div className="flex h-12 items-center gap-2 rounded-xl bg-zinc-900 px-3 focus-within:ring-2 focus-within:ring-accent">
        <Search size={20} className="shrink-0 text-zinc-500" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Lebensmittel suchen"
          aria-label="Lebensmittel suchen"
          className="h-full min-w-0 flex-1 bg-transparent text-zinc-100 outline-none placeholder:text-zinc-500"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Suche leeren" className="flex size-10 items-center justify-center text-zinc-400">
            <X size={20} />
          </button>
        )}
      </div>
      <Segmented label="Mahlzeit" options={MEALS.map((x) => ({ id: x.id, label: x.short }))} value={meal} onChange={setMeal} />
    </div>
  );

  const row = (f: Food) => (
    <FoodRow key={f.id} food={f} hint={usage?.lastAmount.get(f.id) ? `zuletzt ${amountText(usage.lastAmount.get(f.id)!)}` : undefined} onPick={() => setPicked(f)} />
  );

  return (
    <Page
      title="Hinzufügen"
      back
      sticky={header}
      actions={
        <IconButton label="Barcode scannen" onClick={scan}>
          <ScanBarcode size={24} />
        </IconButton>
      }
    >
      {foods === undefined ? null : query.trim() ? (
        <>
          <List>{results.map(row)}</List>
          {results.length === 0 && <p className="py-6 text-center text-zinc-400">Kein Lebensmittel gefunden.</p>}
          <Button variant="secondary" className="mt-3 w-full" onClick={() => navigate(newFoodPath)}>
            <Plus size={20} /> „{query.trim()}“ neu anlegen
          </Button>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setQuick(query.trim())}>
            <Zap size={20} /> Als Schnelleintrag erfassen
          </Button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <ActionTile icon={<ScanBarcode size={22} />} label="Scannen" onClick={scan} />
            <ActionTile icon={<Plus size={22} />} label="Neu anlegen" onClick={() => navigate(newFoodPath)} />
            <ActionTile icon={<Zap size={22} />} label="Schnelleintrag" onClick={() => setQuick('')} />
          </div>

          {templates && templates.length > 0 && (
            <Group title="Standardmahlzeiten">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center">
                  <button type="button" onClick={() => void addFromTemplate(t)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left active:bg-zinc-800">
                    <Layers size={20} className="shrink-0 text-blue-300" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.name}</span>
                      <span className="block text-sm text-zinc-500">
                        {plural(t.items.length, 'Lebensmittel', 'Lebensmittel')} · {kcal(templateNutrients(t, byId).kcal)} kcal
                      </span>
                    </span>
                    <Plus size={20} className="text-accent" aria-hidden />
                  </button>
                  <Link to={`/nutrition/templates/${t.id}`} aria-label={`${t.name} bearbeiten`} className="flex size-12 items-center justify-center text-zinc-500">
                    <ChevronRight size={20} />
                  </Link>
                </li>
              ))}
            </Group>
          )}
          {recent.length > 0 && <Group title="Zuletzt verwendet">{recent.map(row)}</Group>}
          {frequent.length > 0 && <Group title="Häufig verwendet">{frequent.map(row)}</Group>}
          {favorites.length > 0 && <Group title="Favoriten">{favorites.map(row)}</Group>}
          {foods.length > 0 ? (
            <Group title={`Alle Lebensmittel (${foods.length})`}>{foods.map(row)}</Group>
          ) : (
            <div className="mt-6 rounded-2xl bg-zinc-900 p-5 text-center text-sm text-zinc-400">
              Noch keine Lebensmittel. Scanne einen Barcode oder lege deine häufigsten Lebensmittel einmal mit den Werten pro 100 g an. Danach sind sie mit wenigen Taps erfasst.
            </div>
          )}
        </>
      )}

      {quick !== null && (
        <QuickEntrySheet
          mode="add"
          suggestedName={quick}
          meal={meal}
          onClose={() => setQuick(null)}
          onSubmit={async (values, chosenMeal) => {
            await addQuickEntry(db, date, chosenMeal, values);
            setQuick(null);
            back();
          }}
        />
      )}

      {picked && (
        <AmountSheet
          key={picked.id}
          mode="add"
          item={picked}
          initial={defaultAmount(picked, usage?.lastAmount.get(picked.id))}
          meal={meal}
          favorite={byId.get(picked.id)?.favorite ?? picked.favorite}
          onToggleFavorite={() => toggleFavorite(db, picked.id)}
          onEditFood={() => navigate(`/nutrition/foods/${picked.id}`)}
          onClose={() => setPicked(null)}
          onSubmit={async (amount, chosenMeal) => {
            await addEntry(db, date, chosenMeal, byId.get(picked.id) ?? picked, amount);
            setPicked(null);
            back();
          }}
        />
      )}
    </Page>
  );
}

function ActionTile({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-zinc-800 px-1 py-2 text-sm font-semibold text-zinc-100 active:bg-zinc-700"
    >
      <span className="text-accent" aria-hidden>
        {icon}
      </span>
      <span className="max-w-full hyphens-auto">{label}</span>
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 px-1 text-sm font-semibold tracking-wide text-zinc-400 uppercase">{title}</h2>
      <List>{children}</List>
    </section>
  );
}

function List({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">{children}</ul>;
}

function FoodRow({ food, hint, onPick }: { food: Food; hint?: string; onPick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onPick} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-zinc-800">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium">{food.name}</span>
            {food.favorite && <Star size={14} className="shrink-0 fill-amber-300 text-amber-300" aria-label="Favorit" />}
          </span>
          <span className="block truncate text-sm text-zinc-500">
            {[food.brand, `${kcal(food.per100.kcal)} kcal/100 g`, hint].filter(Boolean).join(' · ')}
          </span>
        </span>
        <Plus size={20} className="shrink-0 text-accent" aria-hidden />
      </button>
    </li>
  );
}
