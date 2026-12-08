import { Check, ChevronDown, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/Button';
import { WeightChart } from '../../components/charts';
import { Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import type { GoalType } from '../../db/types';
import { dayKey, dayStart } from '../../lib/days';
import { formatDate, formatNumber, formatShortDate } from '../../lib/format';
import { GOAL_LABELS } from '../../lib/nutrition';
import { isPeriod, PERIODS, periodStart, type Period } from '../../lib/period';
import { currentWeight, rateStatus, recommendedRate, trendSeries, weeklyChange } from '../../lib/weight';
import { useGoals } from '../nutrition/profileStore';
import { ProgressSwitch } from '../progress/ProgressSwitch';
import { WeightSheet } from './WeightSheet';
import { useWeights } from './weightStore';

const kg1 = (v: number) => formatNumber(Math.round(v * 10) / 10, 1);
const signedKg = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${formatNumber(Math.abs(Math.round(v * 100) / 100), 2)}`;

function statusText(goal: GoalType, status: 'below' | 'within' | 'above'): string {
  if (status === 'within') return 'Im empfohlenen Bereich';
  if (goal === 'maintain') return status === 'above' ? 'Gewicht steigt' : 'Gewicht sinkt';
  if (goal === 'bulk') return status === 'above' ? 'Schneller als empfohlen' : 'Langsamer als empfohlen';
  return status === 'below' ? 'Schneller als empfohlen' : 'Langsamer als empfohlen';
}

export default function BodyPage() {
  const weights = useWeights();
  const goals = useGoals();
  const [params, setParams] = useSearchParams();
  const p = params.get('period');
  const period: Period = isPeriod(p) ? p : '3m';
  const [sheet, setSheet] = useState<{ date?: string } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const today = dayKey();

  const chart = useMemo(() => {
    if (!weights || weights.length === 0) return [];
    const from = dayKey(periodStart(period, dayStart(today), dayStart(weights[0].date)));
    return trendSeries(weights, today, from).map((pt) => ({ x: dayStart(pt.date), kg: pt.kg, trend: pt.trend }));
  }, [weights, period, today]);

  const filters = (
    <div className="space-y-2 px-4 pb-3">
      <ProgressSwitch value="body" />
      <Segmented label="Zeitraum" options={PERIODS} value={period} onChange={(v) => setParams({ period: v }, { replace: true })} />
    </div>
  );

  if (!weights || !goals) return <Page title="Fortschritt" sticky={filters}>{null}</Page>;

  const current = currentWeight(weights, today);
  const todayEntry = weights.find((w) => w.date === today);
  const rate = weeklyChange(weights, today);
  const range = current ? recommendedRate(goals.goal, current.kg) : undefined;
  const status = rate !== undefined && range ? rateStatus(rate, range) : undefined;
  const [lo, hi] = range ? (goals.goal === 'cut' ? [range.max, range.min] : [range.min, range.max]) : [0, 0];
  const list = [...weights].reverse();

  return (
    <Page title="Fortschritt" sticky={filters}>
      <section className="rounded-2xl bg-zinc-900 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-zinc-400">{current?.isTrend ? 'Trendgewicht (Ø 7 Tage)' : 'Letzte Messung'}</p>
            <p className="text-3xl font-bold tabular-nums">{current ? `${kg1(current.kg)} kg` : '–'}</p>
            <p className="text-sm text-zinc-500">
              {todayEntry ? `Heute gemessen: ${kg1(todayEntry.kg)} kg` : current && !current.isTrend ? formatDate(dayStart(current.date)) : 'Heute noch nicht gewogen'}
            </p>
          </div>
          <Button onClick={() => setSheet({})} aria-label="Gewicht eintragen">
            {todayEntry ? <Pencil size={18} /> : <Plus size={20} />} {todayEntry ? 'Ändern' : 'Eintragen'}
          </Button>
        </div>
        <div className="mt-4 border-t border-zinc-800 pt-3">
          {rate === undefined ? (
            <p className="text-sm text-zinc-400">Die Veränderung pro Woche erscheint ab zwei Messungen, die mindestens 7 Tage auseinander liegen.</p>
          ) : (
            <>
              <p className="text-lg font-semibold tabular-nums">{signedKg(rate)} kg/Woche</p>
              <p className="text-sm text-zinc-400">
                {GOAL_LABELS[goals.goal]}: empfohlen {signedKg(lo)} bis {signedKg(hi)} kg/Woche
              </p>
              {status && (
                <p className={`mt-1 flex items-center gap-1.5 text-sm ${status === 'within' ? 'text-emerald-300' : 'text-amber-200'}`}>
                  {status === 'within' && <Check size={16} aria-hidden />}
                  {statusText(goals.goal, status)}
                </p>
              )}
            </>
          )}
        </div>
      </section>

      <section className="mt-4 rounded-2xl bg-zinc-900 p-4">
        {chart.filter((c) => c.kg !== undefined).length < 2 ? (
          <p className="py-12 text-center text-sm text-zinc-500">
            {weights.length === 0 ? 'Trage dein Gewicht ein, um den Verlauf zu sehen.' : 'Ab zwei Messungen im Zeitraum erscheint hier der Verlauf.'}
          </p>
        ) : (
          <WeightChart data={chart} formatX={formatShortDate} tooltipX={formatDate} />
        )}
        <p className="mt-3 text-xs text-zinc-500">Tagesgewicht schwankt durch Wasser und Essen. Massgebend ist der 7-Tage-Durchschnitt.</p>
      </section>

      {list.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 px-1 text-sm font-semibold tracking-wide text-zinc-400 uppercase">Messungen</h2>
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">
            {(showAll ? list : list.slice(0, 10)).map((w, i) => {
              const prev = list[i + 1];
              const diff = prev ? w.kg - prev.kg : undefined;
              return (
                <li key={w.date}>
                  <button type="button" onClick={() => setSheet({ date: w.date })} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-zinc-800">
                    <span className="flex-1 text-zinc-300">{formatDate(dayStart(w.date))}</span>
                    {diff !== undefined && <span className="text-sm text-zinc-500 tabular-nums">{signedKg(diff)}</span>}
                    <span className="w-20 text-right font-semibold tabular-nums">{formatNumber(w.kg, 2)} kg</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!showAll && list.length > 10 && (
            <Button variant="ghost" className="mt-1 w-full" onClick={() => setShowAll(true)}>
              <ChevronDown size={18} /> Alle {list.length} Messungen
            </Button>
          )}
        </section>
      )}

      <WeightSheet open={sheet !== null} onClose={() => setSheet(null)} weights={weights} initialDate={sheet?.date} />
    </Page>
  );
}
