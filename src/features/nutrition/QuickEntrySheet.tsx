import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { Segmented } from '../../components/Segmented';
import { Sheet } from '../../components/Sheet';
import type { MealType, Nutrients } from '../../db/types';
import { KCAL_PER_G, MEALS } from '../../lib/nutrition';
import { QUICK_NAME, type QuickValues } from './foodStore';
import { kcal as fmtKcal } from './nutritionFormat';

const MACROS: { key: Exclude<keyof Nutrients, 'kcal'>; label: string }[] = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'KH' },
  { key: 'fat', label: 'Fett' },
];

type Values = Record<keyof Nutrients, number | null>;

/**
 * Quick entry without a food (restaurant, birthday cake): name, kcal and optional
 * macros. Used to add and to edit; the meal works like for normal entries.
 */
export function QuickEntrySheet({
  mode,
  initial,
  suggestedName = '',
  meal: initialMeal,
  onClose,
  onSubmit,
  onDelete,
}: {
  mode: 'add' | 'edit';
  /** values of the entry being edited */
  initial?: QuickValues;
  /** name to start with when adding, e.g. the search text */
  suggestedName?: string;
  meal: MealType;
  onClose: () => void;
  onSubmit: (values: QuickValues, meal: MealType) => void;
  onDelete?: () => void;
}) {
  const start = initial?.nutrients;
  const [name, setName] = useState(initial ? (initial.name === QUICK_NAME ? '' : initial.name) : suggestedName);
  const [values, setValues] = useState<Values>({
    kcal: start?.kcal ?? null,
    // empty instead of 0, so the placeholder shows they are optional
    protein: start?.protein || null,
    carbs: start?.carbs || null,
    fat: start?.fat || null,
  });
  const [meal, setMeal] = useState<MealType>(initialMeal);

  const valid = values.kcal !== null;
  const fromMacros = (values.protein ?? 0) * KCAL_PER_G.protein + (values.carbs ?? 0) * KCAL_PER_G.carbs + (values.fat ?? 0) * KCAL_PER_G.fat;
  const macrosTooHigh = valid && fromMacros > values.kcal! * 1.2 + 20;

  return (
    <Sheet open onClose={onClose} title={mode === 'add' ? 'Schnelleintrag' : 'Schnelleintrag bearbeiten'}>
      <form
        className="space-y-4 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          onSubmit(
            { name, nutrients: { kcal: values.kcal!, protein: values.protein ?? 0, carbs: values.carbs ?? 0, fat: values.fat ?? 0 } },
            meal,
          );
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`${QUICK_NAME} (z. B. Restaurant)`}
          aria-label="Bezeichnung"
          maxLength={60}
          className="h-12 w-full rounded-xl bg-zinc-800 px-3 text-zinc-100 outline-none placeholder:text-zinc-500 focus:ring-2 focus:ring-accent"
        />
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <NumberField
              ariaLabel="Kalorien in kcal"
              value={values.kcal}
              max={10000}
              placeholder="kcal"
              onChange={(kcal) => setValues({ ...values, kcal })}
              className="h-14 text-2xl"
            />
          </div>
          <span className="w-12 text-zinc-300">kcal</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {MACROS.map((m) => (
            <label key={m.key} className="block text-center">
              <span className="mb-1 block text-xs text-zinc-400">{m.label} (g)</span>
              <NumberField
                decimal
                ariaLabel={`${m.label} in Gramm`}
                value={values[m.key]}
                max={1000}
                placeholder="0"
                onChange={(v) => setValues({ ...values, [m.key]: v })}
              />
            </label>
          ))}
        </div>
        {macrosTooHigh ? (
          <p className="text-sm text-amber-200">Die Makros ergeben {fmtKcal(fromMacros)} kcal, mehr als eingetragen. Bitte kurz prüfen.</p>
        ) : (
          <p className="text-xs text-zinc-500">Nur kcal sind Pflicht. Leere Makros zählen als 0 g.</p>
        )}

        <Segmented label="Mahlzeit" options={MEALS.map((m) => ({ id: m.id, label: m.short }))} value={meal} onChange={setMeal} />

        <Button type="submit" className="h-14 w-full text-lg" disabled={!valid}>
          {mode === 'add' ? 'Eintragen' : 'Speichern'}
        </Button>
        {onDelete && (
          <Button variant="danger" className="w-full" onClick={onDelete}>
            <Trash2 size={18} /> Löschen
          </Button>
        )}
      </form>
    </Sheet>
  );
}
