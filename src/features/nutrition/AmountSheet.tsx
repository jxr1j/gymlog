import { Pencil, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Chip } from '../../components/Chip';
import { NumberField } from '../../components/NumberField';
import { Segmented } from '../../components/Segmented';
import { Sheet } from '../../components/Sheet';
import type { Amount, MealType, Nutrients, Portion } from '../../db/types';
import { formatNumber } from '../../lib/format';
import { makeAmount, MEALS, nutrientsFor } from '../../lib/nutrition';
import { grams, kcal } from './nutritionFormat';

export interface AmountTarget {
  name: string;
  brand?: string;
  per100: Nutrients;
  portions: Portion[];
}

/**
 * Amount in grams or portions plus meal, with a live preview of the nutrients.
 * Used to add a food and to edit an entry.
 */
export function AmountSheet({
  item,
  initial,
  meal: initialMeal,
  mode,
  favorite,
  onClose,
  onSubmit,
  onDelete,
  onToggleFavorite,
  onEditFood,
  hideMeal = false,
  submitLabel,
}: {
  item: AmountTarget;
  initial: Amount;
  meal: MealType;
  mode: 'add' | 'edit';
  favorite?: boolean;
  onClose: () => void;
  onSubmit: (amount: Amount, meal: MealType) => void;
  onDelete?: () => void;
  onToggleFavorite?: () => void;
  onEditFood?: () => void;
  /** templates have no meal */
  hideMeal?: boolean;
  submitLabel?: string;
}) {
  // the entry's portion may no longer exist on the food: keep it selectable
  const portions: Portion[] = [...item.portions];
  if (initial.portion && !portions.some((p) => p.label === initial.portion!.label)) {
    portions.push({ id: 'entry', label: initial.portion.label, grams: initial.portion.grams });
  }
  const [unit, setUnit] = useState<string>(initial.portion ? portions.find((p) => p.label === initial.portion!.label)!.id : 'g');
  const [value, setValue] = useState<number | null>(initial.portion ? initial.portion.count : initial.grams);
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const portion = portions.find((p) => p.id === unit);
  const amount = value !== null && value > 0 ? makeAmount(value, portion) : undefined;
  const n = amount ? nutrientsFor(item.per100, amount.grams) : undefined;

  const switchUnit = (id: string) => {
    if (id === unit) return;
    const next = portions.find((p) => p.id === id);
    const currentGrams = amount?.grams;
    setUnit(id);
    if (!next) setValue(currentGrams ?? 100);
    else setValue(currentGrams ? Math.max(0.25, Math.round((currentGrams / next.grams) * 4) / 4) : 1);
  };

  return (
    <Sheet open onClose={onClose} title={item.brand ? `${item.name} · ${item.brand}` : item.name}>
      <form
        className="space-y-4 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (amount) onSubmit(amount, meal);
        }}
      >
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <NumberField
              decimal
              ariaLabel={portion ? `Anzahl ${portion.label}` : 'Menge in Gramm'}
              value={value}
              max={portion ? 100 : 5000}
              onChange={setValue}
              className="h-14 text-2xl"
            />
          </div>
          <span className="w-20 truncate text-zinc-300">{portion ? portion.label : 'g'}</span>
        </div>
        {portions.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Einheit">
            <Chip selected={unit === 'g'} onClick={() => switchUnit('g')}>
              Gramm
            </Chip>
            {portions.map((p) => (
              <Chip key={p.id} selected={unit === p.id} onClick={() => switchUnit(p.id)}>
                {p.label} ({grams(p.grams)} g)
              </Chip>
            ))}
          </div>
        )}

        <dl className="grid grid-cols-4 gap-2 rounded-xl bg-zinc-800/60 p-3 text-center">
          {[
            ['kcal', n ? kcal(n.kcal) : '–'],
            ['Protein', n ? `${grams(n.protein)} g` : '–'],
            ['KH', n ? `${grams(n.carbs)} g` : '–'],
            ['Fett', n ? `${grams(n.fat)} g` : '–'],
          ].map(([label, v]) => (
            <div key={label}>
              <dt className="text-xs text-zinc-400">{label}</dt>
              <dd className="font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {portion && amount && <p className="-mt-2 text-center text-xs text-zinc-500">= {formatNumber(amount.grams, 1)} g</p>}

        {!hideMeal && <Segmented label="Mahlzeit" options={MEALS.map((m) => ({ id: m.id, label: m.short }))} value={meal} onChange={setMeal} />}

        <Button type="submit" className="h-14 w-full text-lg" disabled={!amount}>
          {submitLabel ?? (mode === 'add' ? 'Eintragen' : 'Speichern')}
        </Button>
        <div className="flex gap-2">
          {onToggleFavorite && (
            <Button variant="secondary" className="flex-1" onClick={onToggleFavorite} aria-pressed={favorite}>
              <Star size={18} className={favorite ? 'fill-amber-300 text-amber-300' : ''} /> {favorite ? 'Favorit' : 'Als Favorit'}
            </Button>
          )}
          {onEditFood && (
            <Button variant="secondary" className="flex-1" onClick={onEditFood}>
              <Pencil size={18} /> Lebensmittel
            </Button>
          )}
          {onDelete && (
            <Button variant="danger" className="flex-1" onClick={onDelete}>
              <Trash2 size={18} /> Löschen
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
