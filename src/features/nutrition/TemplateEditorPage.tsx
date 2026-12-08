import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { Button } from '../../components/Button';
import { Page } from '../../components/Page';
import { ConfirmSheet, Sheet } from '../../components/Sheet';
import { SwipeRow } from '../../components/SwipeRow';
import { db } from '../../db/db';
import type { Food, MealTemplate, MealTemplateItem } from '../../db/types';
import { useBack } from '../../hooks/useBack';
import { nutrientsFor } from '../../lib/nutrition';
import { AmountSheet } from './AmountSheet';
import { defaultAmount, searchFoods, templateNutrients } from './foodStore';
import { amountText, grams, kcal } from './nutritionFormat';
import { useFoods } from './useNutritionData';

/** Rename a template, change amounts, add or remove foods. Saves automatically. */
export default function TemplateEditorPage() {
  const { id = '' } = useParams();
  const template = useLiveQuery(async () => (await db.mealTemplates.get(id)) ?? null, [id]);
  const foods = useFoods();
  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods]);
  const back = useBack('/nutrition');
  const [editing, setEditing] = useState<number | null>(null);
  const [adding, setAdding] = useState<Food | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (template === undefined || foods === undefined) return <Page title="Standardmahlzeit" back>{null}</Page>;
  if (template === null) {
    return (
      <Page title="Standardmahlzeit" back>
        <p className="py-8 text-center text-zinc-400">Nicht gefunden.</p>
      </Page>
    );
  }

  const save = (patch: Partial<MealTemplate>) => db.mealTemplates.put({ ...template, ...patch });
  const setItems = (items: MealTemplateItem[]) => save({ items });
  const total = templateNutrients(template, byId);
  const item = editing !== null ? template.items[editing] : undefined;
  const itemFood = item ? byId.get(item.foodId) : undefined;

  return (
    <Page title="Standardmahlzeit" back>
      <label className="block">
        <span className="text-sm font-medium text-zinc-400">Name</span>
        <input
          defaultValue={template.name}
          onBlur={(e) => e.target.value.trim() && save({ name: e.target.value.trim() })}
          aria-label="Name der Standardmahlzeit"
          className="mt-1 h-12 w-full rounded-xl bg-zinc-900 px-3 text-lg font-semibold outline-none focus:ring-2 focus:ring-accent"
        />
      </label>
      <p className="mt-2 text-sm text-zinc-400 tabular-nums">
        {kcal(total.kcal)} kcal · {grams(total.protein)} g Protein · {grams(total.carbs)} g KH · {grams(total.fat)} g Fett
      </p>

      <ul className="mt-4 divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">
        {template.items.map((it, i) => {
          const f = byId.get(it.foodId);
          const n = f ? nutrientsFor(f.per100, it.grams) : undefined;
          return (
            <li key={`${it.foodId}-${i}`}>
              <SwipeRow onTap={() => f && setEditing(i)} onDelete={() => setItems(template.items.filter((_, j) => j !== i))}>
                <span className="flex min-h-14 items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{f?.name ?? 'Gelöschtes Lebensmittel'}</span>
                    <span className="block text-sm text-zinc-500">{amountText(it)}</span>
                  </span>
                  {n && <span className="font-semibold tabular-nums">{kcal(n.kcal)}</span>}
                </span>
              </SwipeRow>
            </li>
          );
        })}
      </ul>
      {template.items.length === 0 && <p className="mt-2 text-center text-sm text-zinc-500">Noch keine Lebensmittel.</p>}

      <Button variant="secondary" className="mt-3 w-full" onClick={() => setPicker(true)}>
        <Plus size={20} /> Lebensmittel hinzufügen
      </Button>
      <Button variant="danger" className="mt-8 w-full" onClick={() => setConfirmDelete(true)}>
        <Trash2 size={20} /> Standardmahlzeit löschen
      </Button>

      {item && itemFood && (
        <AmountSheet
          key={`e${editing}`}
          mode="edit"
          hideMeal
          item={itemFood}
          initial={item}
          meal="snack"
          onClose={() => setEditing(null)}
          onDelete={() => {
            void setItems(template.items.filter((_, j) => j !== editing));
            setEditing(null);
          }}
          onSubmit={(amount) => {
            void setItems(template.items.map((x, j) => (j === editing ? { foodId: x.foodId, ...amount } : x)));
            setEditing(null);
          }}
        />
      )}
      {adding && (
        <AmountSheet
          key={`a${adding.id}`}
          mode="add"
          hideMeal
          submitLabel="Hinzufügen"
          item={adding}
          initial={defaultAmount(adding)}
          meal="snack"
          onClose={() => setAdding(null)}
          onSubmit={(amount) => {
            void setItems([...template.items, { foodId: adding.id, ...amount }]);
            setAdding(null);
          }}
        />
      )}
      <FoodPickerSheet
        open={picker}
        foods={foods}
        onClose={() => setPicker(false)}
        onPick={(f) => {
          setPicker(false);
          setAdding(f);
        }}
      />
      <ConfirmSheet
        open={confirmDelete}
        title="Standardmahlzeit löschen?"
        message={`„${template.name}“ wird gelöscht. Erfasste Einträge bleiben erhalten.`}
        confirmLabel="Löschen"
        onConfirm={async () => {
          await db.mealTemplates.delete(template.id);
          setConfirmDelete(false);
          back();
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </Page>
  );
}

function FoodPickerSheet({ open, foods, onClose, onPick }: { open: boolean; foods: Food[]; onClose: () => void; onPick: (f: Food) => void }) {
  const [query, setQuery] = useState('');
  const list = searchFoods(foods, query).slice(0, 50);
  return (
    <Sheet open={open} onClose={onClose} title="Lebensmittel wählen">
      <div className="mx-2 mb-2 flex h-12 items-center gap-2 rounded-xl bg-zinc-800 px-3">
        <Search size={18} className="text-zinc-500" aria-hidden />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Suchen" aria-label="Lebensmittel suchen" className="h-full flex-1 bg-transparent outline-none" />
      </div>
      {list.map((f) => (
        <button key={f.id} type="button" onClick={() => onPick(f)} className="flex min-h-12 w-full items-center rounded-xl px-3 text-left active:bg-zinc-800">
          <span className="flex-1 truncate">{f.name}</span>
          <span className="text-sm text-zinc-500">{kcal(f.per100.kcal)} kcal/100 g</span>
        </button>
      ))}
      {list.length === 0 && <p className="px-3 py-4 text-zinc-500">Nichts gefunden.</p>}
    </Sheet>
  );
}
