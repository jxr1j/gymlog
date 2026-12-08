import { useLiveQuery } from 'dexie-react-hooks';
import { BookmarkPlus, CalendarDays, Copy, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Segmented } from '../../components/Segmented';
import { Sheet, SheetOption } from '../../components/Sheet';
import { db } from '../../db/db';
import type { FoodEntry, MealType } from '../../db/types';
import { addDays, dayKey } from '../../lib/days';
import { plural } from '../../lib/format';
import { MEAL_LABELS, MEALS } from '../../lib/nutrition';
import { copyMeal, deleteEntries, entriesOf, saveTemplateFromMeal } from './foodStore';

type View = 'menu' | 'copy' | 'template' | 'clear';

/** Meal actions: repeat yesterday, copy from another day, save as template, clear. */
export function MealMenuSheet({ date, meal, entries, onClose }: { date: string; meal: MealType; entries: FoodEntry[]; onClose: () => void }) {
  const [view, setView] = useState<View>('menu');
  const [source, setSource] = useState({ date: addDays(date, -1), meal });
  const [name, setName] = useState('');
  const yesterday = addDays(date, -1);
  const yesterdayCount = useLiveQuery(async () => (await entriesOf(db, yesterday, meal)).length, [yesterday, meal]);
  const sourceCount = useLiveQuery(async () => (await entriesOf(db, source.date, source.meal)).length, [source.date, source.meal]);
  const label = MEAL_LABELS[meal];
  // templates hold foods only; quick entries are one-off estimates and are left out
  const foodCount = entries.filter((e) => e.foodId && !e.quick).length;
  const quickCount = entries.filter((e) => e.quick).length;

  const copy = async (from: { date: string; meal: MealType }) => {
    await copyMeal(db, from, { date, meal });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={label}>
      {view === 'menu' && (
        <>
          <SheetOption onClick={() => void copy({ date: yesterday, meal })}>
            <Copy size={20} className="mr-3 text-zinc-400" />
            <span className="flex-1">Von gestern wiederholen</span>
            <span className="text-sm text-zinc-500">{yesterdayCount ? plural(yesterdayCount, 'Eintrag', 'Einträge') : 'leer'}</span>
          </SheetOption>
          <SheetOption onClick={() => setView('copy')}>
            <CalendarDays size={20} className="mr-3 text-zinc-400" /> Von anderem Tag kopieren …
          </SheetOption>
          {foodCount > 0 && (
            <SheetOption onClick={() => setView('template')}>
              <BookmarkPlus size={20} className="mr-3 text-zinc-400" /> Als Standardmahlzeit speichern
            </SheetOption>
          )}
          {foodCount === 0 && quickCount > 0 && (
            <div className="flex min-h-12 items-center px-3 text-zinc-500">
              <BookmarkPlus size={20} className="mr-3 shrink-0" aria-hidden />
              <span>
                Als Standardmahlzeit speichern
                <span className="block text-xs">Geht nicht mit nur Schnelleinträgen</span>
              </span>
            </div>
          )}
          {entries.length > 0 && (
            <SheetOption onClick={() => setView('clear')}>
              <Trash2 size={20} className="mr-3 text-red-400" /> <span className="text-red-400">Mahlzeit leeren</span>
            </SheetOption>
          )}
        </>
      )}

      {view === 'copy' && (
        <div className="space-y-3 px-2">
          <label className="block">
            <span className="text-sm text-zinc-400">Von Tag</span>
            <input
              type="date"
              value={source.date}
              max={dayKey()}
              onChange={(e) => e.target.value && setSource({ ...source, date: e.target.value })}
              className="mt-1 h-12 w-full rounded-xl bg-zinc-800 px-3 text-zinc-100 outline-none focus:ring-2 focus:ring-accent"
            />
          </label>
          <Segmented label="Von Mahlzeit" options={MEALS.map((m) => ({ id: m.id, label: m.short }))} value={source.meal} onChange={(m) => setSource({ ...source, meal: m })} />
          <Button className="w-full" disabled={!sourceCount} onClick={() => void copy(source)}>
            {sourceCount ? `${plural(sourceCount, 'Eintrag', 'Einträge')} zu ${label} kopieren` : 'Dort ist nichts erfasst'}
          </Button>
        </div>
      )}

      {view === 'template' && (
        <form
          className="space-y-3 px-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await saveTemplateFromMeal(db, name, date, meal);
            onClose();
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name, z. B. Haferflocken-Frühstück"
            aria-label="Name der Standardmahlzeit"
            className="h-12 w-full rounded-xl bg-zinc-800 px-3 outline-none focus:ring-2 focus:ring-accent"
          />
          <p className="text-sm text-zinc-400">{plural(foodCount, 'Lebensmittel wird', 'Lebensmittel werden')} mit den aktuellen Mengen gespeichert.</p>
          {quickCount > 0 && (
            <p className="flex gap-2 text-sm text-amber-200">
              <Zap size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {quickCount === 1 ? 'Der Schnelleintrag wird' : `Die ${quickCount} Schnelleinträge werden`} nicht übernommen: Standardmahlzeiten bestehen nur aus
                Lebensmitteln. Was du öfter isst, legst du am besten als Lebensmittel an.
              </span>
            </p>
          )}
          <Button type="submit" className="w-full" disabled={!name.trim()}>
            Speichern
          </Button>
        </form>
      )}

      {view === 'clear' && (
        <div className="space-y-2 px-2">
          <p className="pb-2 text-zinc-400">Alle {plural(entries.length, 'Eintrag', 'Einträge')} von {label} an diesem Tag löschen?</p>
          <button
            type="button"
            onClick={async () => {
              await deleteEntries(db, entries.map((e) => e.id));
              onClose();
            }}
            className="min-h-12 w-full rounded-xl bg-red-600 font-semibold text-white active:bg-red-700"
          >
            Löschen
          </button>
          <Button variant="secondary" className="w-full" onClick={() => setView('menu')}>
            Abbrechen
          </Button>
        </div>
      )}
    </Sheet>
  );
}
