import { useLiveQuery } from 'dexie-react-hooks';
import { Info, Plus, Star, Trash2, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { Page } from '../../components/Page';
import { ConfirmSheet } from '../../components/Sheet';
import { db } from '../../db/db';
import type { Food, Nutrients } from '../../db/types';
import { useBack } from '../../hooks/useBack';
import { formatNumber } from '../../lib/format';
import { KCAL_PER_G } from '../../lib/nutrition';
import { deleteFood, findFoodByBarcode, newFood, newPortion, saveFood, setPendingPick } from './foodStore';

/** Values the form starts with when coming from the barcode scanner. */
export interface FoodDraft {
  name?: string;
  brand?: string;
  barcode?: string;
  per100?: Partial<Nutrients>;
  portions?: { label: string; grams: number }[];
  /** note shown above the form, e.g. which values are missing */
  notice?: string;
}

const FIELDS: { key: keyof Nutrients; label: string; unit: string }[] = [
  { key: 'kcal', label: 'Kalorien', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Kohlenhydrate', unit: 'g' },
  { key: 'fat', label: 'Fett', unit: 'g' },
];

type Values = Record<keyof Nutrients, number | null>;

export default function FoodFormPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const draft = (location.state as { draft?: FoodDraft } | null)?.draft;
  const existing = useLiveQuery(async () => (id ? ((await db.foods.get(id)) ?? null) : null), [id]);
  const back = useBack('/nutrition');

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [values, setValues] = useState<Values>({ kcal: null, protein: null, carbs: null, fat: null });
  const [portions, setPortions] = useState<{ id: string; label: string; grams: number | null }[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || existing === undefined) return;
    if (existing) {
      setName(existing.name);
      setBrand(existing.brand ?? '');
      setBarcode(existing.barcode ?? '');
      setValues({ ...existing.per100 });
      setPortions(existing.portions.map((p) => ({ ...p })));
      setFavorite(existing.favorite);
    } else {
      setName(draft?.name ?? params.get('name') ?? '');
      setBrand(draft?.brand ?? '');
      setBarcode(draft?.barcode ?? params.get('barcode') ?? '');
      setValues({ kcal: draft?.per100?.kcal ?? null, protein: draft?.per100?.protein ?? null, carbs: draft?.per100?.carbs ?? null, fat: draft?.per100?.fat ?? null });
      setPortions((draft?.portions ?? []).map((p) => ({ ...newPortion(p.label, p.grams) })));
    }
    setLoaded(true);
  }, [existing, draft, params, loaded]);

  const duplicate = useLiveQuery(async () => (barcode.trim() ? findFoodByBarcode(db, barcode.trim()) : undefined), [barcode]);
  const barcodeTaken = !!duplicate && duplicate.id !== existing?.id;

  const missing = FIELDS.filter((f) => values[f.key] === null);
  const validPortions = portions.every((p) => (p.label.trim() && p.grams && p.grams > 0) || (!p.label.trim() && !p.grams));
  const valid = name.trim().length > 0 && missing.length === 0 && validPortions && !barcodeTaken;
  const computed = missing.length === 0 ? values.protein! * KCAL_PER_G.protein + values.carbs! * KCAL_PER_G.carbs + values.fat! * KCAL_PER_G.fat : undefined;
  const mismatch = computed !== undefined && values.kcal! > 0 && Math.abs(computed - values.kcal!) / values.kcal! > 0.2;
  const tooMuch = missing.length === 0 && values.protein! + values.carbs! + values.fat! > 100;

  if (id && existing === null) {
    return (
      <Page title="Lebensmittel" back>
        <p className="py-8 text-center text-zinc-400">Lebensmittel nicht gefunden.</p>
      </Page>
    );
  }

  const save = async () => {
    setSubmitted(true);
    if (!valid) return;
    const food: Food = {
      ...(existing ?? newFood()),
      name: name.trim().replace(/\s+/g, ' '),
      brand: brand.trim() || undefined,
      barcode: barcode.trim() || undefined,
      per100: { kcal: values.kcal!, protein: values.protein!, carbs: values.carbs!, fat: values.fat! },
      portions: portions.filter((p) => p.label.trim() && p.grams).map((p) => ({ id: p.id, label: p.label, grams: p.grams! })),
      favorite,
    };
    await saveFood(db, food);
    // created from the add page: go back there with the amount sheet open
    if (!existing && params.get('date')) setPendingPick(food.id);
    back();
  };

  return (
    <Page
      title={existing ? 'Lebensmittel bearbeiten' : 'Neues Lebensmittel'}
      back
      actions={
        <button
          type="button"
          onClick={() => setFavorite(!favorite)}
          aria-pressed={favorite}
          aria-label="Favorit"
          className="flex size-12 items-center justify-center rounded-full active:bg-zinc-800"
        >
          <Star size={22} className={favorite ? 'fill-amber-300 text-amber-300' : 'text-zinc-400'} />
        </button>
      }
    >
      <form
        className="space-y-5 pt-1"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {draft?.notice && !existing && (
          <p className="flex gap-2 rounded-xl bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
            <Info size={18} className="mt-0.5 shrink-0" aria-hidden /> {draft.notice}
          </p>
        )}
        <Field label="Name" error={submitted && !name.trim() ? 'Bitte einen Namen eingeben.' : undefined}>
          <TextInput value={name} onChange={setName} placeholder="z. B. Haferflocken" label="Name" />
        </Field>
        <Field label="Marke (optional)">
          <TextInput value={brand} onChange={setBrand} placeholder="z. B. Migros" label="Marke" />
        </Field>

        <section>
          <h2 className="mb-2 text-sm font-medium text-zinc-400">Nährwerte pro 100 g</h2>
          <div className="divide-y divide-zinc-800 rounded-2xl bg-zinc-900">
            {FIELDS.map((f) => (
              <label key={f.key} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <span className={`flex-1 ${submitted && values[f.key] === null ? 'text-red-300' : 'text-zinc-200'}`}>{f.label}</span>
                <div className="w-28">
                  <NumberField
                    decimal
                    ariaLabel={`${f.label} pro 100 g`}
                    value={values[f.key]}
                    max={f.key === 'kcal' ? 900 : 100}
                    placeholder="–"
                    className={draft && !existing && values[f.key] === null ? 'ring-1 ring-amber-300/60' : ''}
                    onChange={(v) => setValues({ ...values, [f.key]: v })}
                  />
                </div>
                <span className="w-9 text-sm text-zinc-500">{f.unit}</span>
              </label>
            ))}
          </div>
          {submitted && missing.length > 0 && <p className="mt-2 text-sm text-red-300">Bitte alle Nährwerte ausfüllen (0 ist erlaubt).</p>}
          {mismatch && (
            <p className="mt-2 text-sm text-amber-200">
              Hinweis: Aus den Makros ergeben sich etwa {formatNumber(Math.round(computed!))} kcal. Bitte die Werte prüfen.
            </p>
          )}
          {tooMuch && <p className="mt-2 text-sm text-amber-200">Hinweis: Protein, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.</p>}
        </section>

        <section>
          <h2 className="mb-2 text-sm font-medium text-zinc-400">Portionen (optional)</h2>
          {portions.length > 0 && (
            <ul className="mb-2 space-y-2">
              {portions.map((p, i) => (
                <li key={p.id} className="flex items-center gap-2">
                  <span className="text-zinc-500">1</span>
                  <input
                    value={p.label}
                    onChange={(e) => setPortions(portions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    placeholder="Scoop, Stück …"
                    aria-label={`Portion ${i + 1}: Bezeichnung`}
                    className="h-11 min-w-0 flex-1 rounded-lg bg-zinc-800 px-3 outline-none focus:ring-2 focus:ring-accent"
                  />
                  <span className="text-zinc-500">=</span>
                  <div className="w-20">
                    <NumberField decimal ariaLabel={`Portion ${i + 1}: Gramm`} value={p.grams} max={2000} placeholder="g" onChange={(g) => setPortions(portions.map((x, j) => (j === i ? { ...x, grams: g } : x)))} />
                  </div>
                  <span className="text-sm text-zinc-500">g</span>
                  <button type="button" aria-label={`Portion ${i + 1} entfernen`} onClick={() => setPortions(portions.filter((_, j) => j !== i))} className="flex size-11 items-center justify-center text-zinc-500">
                    <X size={20} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {submitted && !validPortions && <p className="mb-2 text-sm text-red-300">Jede Portion braucht eine Bezeichnung und Gramm.</p>}
          <Button variant="secondary" className="w-full" onClick={() => setPortions([...portions, { ...newPortion(), grams: null }])}>
            <Plus size={20} /> Portion hinzufügen
          </Button>
        </section>

        <Field label="Barcode (optional)" error={barcodeTaken ? `Dieser Barcode gehört schon zu „${duplicate!.name}“.` : undefined}>
          <input
            value={barcode}
            inputMode="numeric"
            onChange={(e) => setBarcode(e.target.value.replace(/\D/g, ''))}
            placeholder="EAN-13 oder EAN-8"
            aria-label="Barcode"
            className="h-12 w-full rounded-xl bg-zinc-900 px-3 tabular-nums outline-none focus:ring-2 focus:ring-accent"
          />
        </Field>

        <Button type="submit" className="h-14 w-full text-lg">
          Speichern
        </Button>
        {existing && (
          <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={20} /> Lebensmittel löschen
          </Button>
        )}
      </form>
      {existing && (
        <ConfirmSheet
          open={confirmDelete}
          title="Lebensmittel löschen?"
          message={`„${existing.name}“ wird gelöscht. Bereits erfasste Einträge bleiben erhalten.`}
          confirmLabel="Löschen"
          onConfirm={async () => {
            await deleteFood(db, existing.id);
            setConfirmDelete(false);
            back();
          }}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </Page>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium text-zinc-400">{label}</p>
      {children}
      {error && <p className="mt-1 text-sm text-red-300">{error}</p>}
    </div>
  );
}

function TextInput({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className="h-12 w-full rounded-xl bg-zinc-900 px-3 outline-none focus:ring-2 focus:ring-accent"
    />
  );
}
