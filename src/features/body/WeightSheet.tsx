import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { Sheet } from '../../components/Sheet';
import { db } from '../../db/db';
import type { WeightEntry } from '../../db/types';
import { dayKey } from '../../lib/days';
import { formatWeight } from '../../lib/format';
import { deleteWeight, saveWeight } from './weightStore';

/** Enter or correct the weight of a day (default: today). */
export function WeightSheet({
  open,
  onClose,
  weights,
  initialDate,
}: {
  open: boolean;
  onClose: () => void;
  weights: WeightEntry[];
  initialDate?: string;
}) {
  const today = dayKey();
  const [date, setDate] = useState(initialDate ?? today);
  const [kg, setKg] = useState<number | null>(null);
  const existing = weights.find((w) => w.date === date);
  const last = [...weights].reverse().find((w) => w.date <= date);

  useEffect(() => {
    if (!open) return;
    const d = initialDate ?? today;
    setDate(d);
    setKg(weights.find((w) => w.date === d)?.kg ?? null);
    // only when the sheet opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const changeDate = (d: string) => {
    if (!d || d > today) return;
    setDate(d);
    setKg(weights.find((w) => w.date === d)?.kg ?? null);
  };

  const valid = kg !== null && kg >= 20 && kg <= 400;
  const save = async () => {
    if (!valid) return;
    await saveWeight(db, date, kg);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={existing ? 'Gewicht ändern' : 'Gewicht eintragen'}>
      <form
        className="space-y-3 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="block">
          <span className="text-sm text-zinc-400">Datum</span>
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => changeDate(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl bg-zinc-800 px-3 text-zinc-100 outline-none focus:ring-2 focus:ring-accent"
          />
        </label>
        <label className="block">
          <span className="text-sm text-zinc-400">Gewicht (kg)</span>
          <div className="mt-1">
            <NumberField
              decimal
              ariaLabel="Gewicht in kg"
              value={kg}
              max={400}
              placeholder={last ? formatWeight(last.kg) : 'z. B. 78,5'}
              onChange={setKg}
              className="h-14 text-2xl"
            />
          </div>
        </label>
        <Button type="submit" className="w-full" disabled={!valid}>
          Speichern
        </Button>
        {existing && (
          <Button
            variant="ghost"
            className="w-full text-red-400"
            onClick={async () => {
              await deleteWeight(db, date);
              onClose();
            }}
          >
            <Trash2 size={18} /> Eintrag löschen
          </Button>
        )}
      </form>
    </Sheet>
  );
}
