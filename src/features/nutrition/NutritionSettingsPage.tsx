import { Check, ChevronRight, Info } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/Button';
import { NumberField } from '../../components/NumberField';
import { ProgressBar } from '../../components/ProgressBar';
import { Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import { Sheet } from '../../components/Sheet';
import { Stepper } from '../../components/Stepper';
import { db } from '../../db/db';
import type { GoalType, NutritionGoals } from '../../db/types';
import { dayKey, dayStart } from '../../lib/days';
import { formatDate, formatNumber, formatWeight, signedKg } from '../../lib/format';
import { ADAPTIVE, type AdaptiveResult } from '../../lib/adaptive';
import { ACTIVITY_LEVELS, ageOn, GOAL_LABELS, plausibleBirthDate, type Targets } from '../../lib/nutrition';
import { currentWeight } from '../../lib/weight';
import { WeightSheet } from '../body/WeightSheet';
import { useWeights } from '../body/weightStore';
import { updateGoals, updateProfile, useGoals, useProfile } from './profileStore';
import { useTargets } from './useTargets';

const GOALS: { id: GoalType; label: string }[] = [
  { id: 'bulk', label: 'Aufbau' },
  { id: 'maintain', label: 'Halten' },
  { id: 'cut', label: 'Definieren' },
];

type OverrideKey = keyof NutritionGoals['overrides'];
const TARGET_ROWS: { key: OverrideKey; label: string; unit: string }[] = [
  { key: 'kcal', label: 'Kalorien', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Kohlenhydrate', unit: 'g' },
  { key: 'fat', label: 'Fett', unit: 'g' },
];

const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : n < 0 ? `−${formatNumber(-n)}` : '±0');

export default function NutritionSettingsPage() {
  const today = dayKey();
  const profile = useProfile();
  const goals = useGoals();
  const weights = useWeights();
  const state = useTargets();
  const [weightOpen, setWeightOpen] = useState(false);
  const [editing, setEditing] = useState<OverrideKey | null>(null);

  if (!profile || !goals || !weights) return <Page title="Profil & Ziele" back>{null}</Page>;

  const weight = currentWeight(weights, today);
  const age = profile.birthDate ? ageOn(profile.birthDate, today) : undefined;
  const birthInvalid = !!profile.birthDate && !plausibleBirthDate(profile.birthDate, today);
  const targets = state.status === 'ready' ? state.targets : undefined;
  const delta = goals.deltas[goals.goal];

  return (
    <Page title="Profil & Ziele" back>
      <Section title="Profil">
        <Row label="Grösse">
          <div className="w-28">
            <NumberField
              ariaLabel="Grösse in cm"
              value={profile.heightCm ?? null}
              max={250}
              placeholder="cm"
              onChange={(v) => updateProfile(db, { heightCm: v && v >= 100 ? v : undefined })}
            />
          </div>
          <span className="w-6 text-zinc-400">cm</span>
        </Row>
        <Row label="Geburtsdatum" hint={birthInvalid ? 'Bitte ein gültiges Geburtsdatum wählen.' : age !== undefined ? `${age} Jahre` : undefined}>
          <input
            type="date"
            aria-label="Geburtsdatum"
            value={profile.birthDate ?? ''}
            max={today}
            onChange={(e) => updateProfile(db, { birthDate: e.target.value || undefined })}
            className="h-11 rounded-lg bg-zinc-800 px-2 text-zinc-100 outline-none focus:ring-2 focus:ring-accent"
          />
        </Row>
        <div className="px-4 py-3">
          <p className="mb-2 text-zinc-200">Geschlecht</p>
          <Segmented
            label="Geschlecht"
            options={[
              { id: 'male', label: 'Mann' },
              { id: 'female', label: 'Frau' },
            ]}
            value={profile.sex ?? ('' as 'male')}
            onChange={(sex) => updateProfile(db, { sex })}
          />
          <p className="mt-2 text-xs text-zinc-500">Die Formel für den Grundumsatz unterscheidet nur diese beiden Werte.</p>
        </div>
        <div className="px-4 py-3">
          <p className="mb-2 text-zinc-200">Aktivität im Alltag</p>
          <div role="radiogroup" aria-label="Aktivitätslevel" className="space-y-1">
            {ACTIVITY_LEVELS.map((l) => {
              const selected = profile.activity === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateProfile(db, { activity: l.id })}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${selected ? 'bg-accent/15' : 'active:bg-zinc-800'}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block font-medium ${selected ? 'text-blue-300' : 'text-zinc-200'}`}>
                      {l.label} <span className="font-normal text-zinc-500">· {formatNumber(l.factor, 3)}</span>
                    </span>
                    <span className="block text-sm text-zinc-400">{l.hint}</span>
                  </span>
                  {selected && <Check size={20} className="shrink-0 text-blue-300" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      <Section title="Körpergewicht">
        <Row
          label={weight ? `${formatWeight(Math.round(weight.kg * 10) / 10)} kg` : 'Noch kein Gewicht'}
          hint={weight ? (weight.isTrend ? 'Trend (Ø der letzten 7 Tage)' : `Letzte Messung vom ${formatDate(dayStart(weight.date))}`) : 'Wird für Bedarf und Protein gebraucht.'}
        >
          <Button variant="secondary" onClick={() => setWeightOpen(true)}>
            Eintragen
          </Button>
        </Row>
        <Link to="/progress/body" className="flex min-h-12 items-center justify-between px-4 text-blue-300 active:bg-zinc-800">
          Verlauf ansehen <ChevronRight size={20} className="text-zinc-600" />
        </Link>
      </Section>

      {targets && state.status === 'ready' && (
        <NeedSection targets={targets} adaptive={state.adaptive} goals={goals} factor={ACTIVITY_LEVELS.find((l) => l.id === profile.activity)?.factor ?? 0} />
      )}

      <Section title="Ziel">
        <div className="space-y-3 px-4 py-3">
          <Segmented label="Ziel" options={GOALS} value={goals.goal} onChange={(goal) => updateGoals(db, { goal })} />
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-200">
              {GOAL_LABELS[goals.goal]}: {signed(delta)} kcal
              <span className="block text-xs text-zinc-500">gegenüber dem Bedarf</span>
            </span>
            <Stepper
              label="Kalorien-Anpassung"
              value={delta}
              min={-1500}
              max={1500}
              step={50}
              width="w-16"
              format={signed}
              onChange={(v) => updateGoals(db, { deltas: { ...goals.deltas, [goals.goal]: v } })}
            />
          </div>
        </div>
      </Section>

      <Section title="Makros">
        <Row label="Protein" hint="g pro kg Körpergewicht">
          <Stepper
            label="Protein pro kg"
            value={goals.proteinPerKg}
            min={1.6}
            max={2.4}
            step={0.1}
            width="w-12"
            format={(v) => formatNumber(v, 1)}
            onChange={(proteinPerKg) => updateGoals(db, { proteinPerKg })}
          />
        </Row>
        <Row label="Fett" hint="Anteil der Kalorien in %">
          <Stepper
            label="Fettanteil"
            value={goals.fatPercent}
            min={20}
            max={35}
            width="w-12"
            format={(v) => `${v} %`}
            onChange={(fatPercent) => updateGoals(db, { fatPercent })}
          />
        </Row>
        <p className="px-4 py-3 text-sm text-zinc-500">Kohlenhydrate füllen die restlichen Kalorien (Protein und KH 4 kcal/g, Fett 9 kcal/g).</p>
      </Section>

      <Section title="Tagesziele">
        {!targets ? (
          <p className="px-4 py-4 text-sm text-zinc-400">
            Vervollständige {state.status === 'missing' && state.profile ? 'dein Profil' : ''}
            {state.status === 'missing' && state.profile && state.weight ? ' und ' : ''}
            {state.status === 'missing' && state.weight ? 'dein Körpergewicht' : ''}, dann werden die Ziele berechnet.
          </p>
        ) : (
          <>
            {TARGET_ROWS.map((r) => {
              const manual = goals.overrides[r.key] !== undefined;
              return (
                <Row
                  key={r.key}
                  label={r.label}
                  hint={manual ? 'manuell' : r.key === 'kcal' ? `${targets.needSource === 'adaptive' ? 'adaptiver' : 'berechneter'} Bedarf ${signed(delta)}` : 'berechnet'}
                  onClick={() => setEditing(r.key)}
                >
                  <span className="font-semibold tabular-nums">
                    {formatNumber(targets[r.key])} {r.unit}
                  </span>
                  <ChevronRight size={20} className="text-zinc-600" />
                </Row>
              );
            })}
            {targets.clampedToBmr && (
              <Notice>
                Das Kalorienziel läge unter deinem Grundumsatz und wurde auf {formatNumber(targets.bmr)} kcal begrenzt. Weniger zu essen ist auf Dauer
                nicht sinnvoll.
              </Notice>
            )}
            {targets.carbsClamped && <Notice>Protein und Fett decken bereits alle Kalorien ab. Die Kohlenhydrate sind deshalb auf 0 g gesetzt.</Notice>}
          </>
        )}
      </Section>

      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} weights={weights} />
      {targets && editing && (
        <OverrideSheet
          key={editing}
          label={TARGET_ROWS.find((r) => r.key === editing)!.label}
          unit={TARGET_ROWS.find((r) => r.key === editing)!.unit}
          current={targets[editing]}
          manual={goals.overrides[editing] !== undefined}
          onClose={() => setEditing(null)}
          onSave={(v) => {
            void updateGoals(db, { overrides: { ...goals.overrides, [editing]: v } });
            setEditing(null);
          }}
        />
      )}
    </Page>
  );
}

const NEED_SOURCES: { id: NutritionGoals['needSource']; label: string }[] = [
  { id: 'formula', label: 'Formel' },
  { id: 'adaptive', label: 'Adaptiv' },
];

/** Formula vs. adaptive need side by side; the user picks which one drives the target. */
function NeedSection({ targets, adaptive, goals, factor }: { targets: Targets; adaptive: AdaptiveResult; goals: NutritionGoals; factor: number }) {
  const ready = adaptive.status === 'ready';
  const diff = ready ? adaptive.need - targets.formulaNeed : 0;
  return (
    <Section title="Bedarf">
      <Row label="Grundumsatz" hint="Mifflin-St Jeor">
        <span className="text-zinc-300 tabular-nums">{formatNumber(targets.bmr)} kcal</span>
      </Row>
      <Row label="Formel" hint={`Grundumsatz × ${formatNumber(factor, 3)} (Aktivität)`}>
        <span className={`tabular-nums ${targets.needSource === 'formula' ? 'font-semibold' : 'text-zinc-300'}`}>{formatNumber(targets.formulaNeed)} kcal</span>
      </Row>
      <Row
        label="Adaptiv"
        hint={
          ready
            ? `aus ${adaptive.completeDays} vollständigen Tagen und ${adaptive.weighIns} Wägungen`
            : `Noch ${adaptive.daysToGo === 1 ? '1 Tag' : `${adaptive.daysToGo} Tage`} bis zur ersten Schätzung`
        }
      >
        <span className={`tabular-nums ${targets.needSource === 'adaptive' ? 'font-semibold' : 'text-zinc-300'}`}>
          {ready ? `${formatNumber(adaptive.need)} kcal` : '–'}
        </span>
      </Row>
      <div className="space-y-3 px-4 py-3">
        {ready ? (
          <p className="text-sm text-zinc-400">
            In den letzten {ADAPTIVE.windowDays} Tagen hast du im Schnitt {formatNumber(adaptive.avgIntake)} kcal gegessen, dein Trendgewicht hat sich um{' '}
            {signedKg(adaptive.weeklyChange)} kg pro Woche verändert. Ein Kilo Körpermasse entspricht etwa {formatNumber(ADAPTIVE.kcalPerKg)} kcal, also liegt dein
            tatsächlicher Bedarf bei rund {formatNumber(adaptive.need)} kcal ({diff >= 0 ? '+' : '−'}
            {formatNumber(Math.abs(diff))} kcal gegenüber der Formel). Geglättet über die letzten {ADAPTIVE.smoothDays} Tage.
          </p>
        ) : (
          <>
            <p className="text-sm text-zinc-400">
              Der adaptive Bedarf rechnet aus deinem Essen und deinem Gewichtsverlauf, wie viel du tatsächlich verbrauchst. Er braucht in den letzten{' '}
              {ADAPTIVE.windowDays} Tagen mindestens {ADAPTIVE.minCompleteDays} als vollständig markierte Tage und {ADAPTIVE.minWeighIns} Wägungen.
            </p>
            <div className="space-y-2">
              <ProgressBar label="Vollständige Tage" value={Math.min(adaptive.completeDays, ADAPTIVE.minCompleteDays)} target={ADAPTIVE.minCompleteDays} unit="" />
              <ProgressBar label="Wägungen" value={Math.min(adaptive.weighIns, ADAPTIVE.minWeighIns)} target={ADAPTIVE.minWeighIns} unit="" />
            </div>
          </>
        )}
        <p className="pt-1 text-sm text-zinc-300">Kalorienziel basiert auf</p>
        <Segmented label="Kalorienziel basiert auf" options={NEED_SOURCES} value={goals.needSource} onChange={(needSource) => updateGoals(db, { needSource })} />
        {goals.needSource === 'adaptive' && !ready && (
          <p className="text-sm text-amber-200">Bis zur ersten Schätzung wird der Formelwert verwendet.</p>
        )}
      </div>
    </Section>
  );
}

function OverrideSheet({
  label,
  unit,
  current,
  manual,
  onClose,
  onSave,
}: {
  label: string;
  unit: string;
  current: number;
  manual: boolean;
  onClose: () => void;
  onSave: (v: number | undefined) => void;
}) {
  const [value, setValue] = useState<number | null>(current);
  return (
    <Sheet open onClose={onClose} title={`${label} pro Tag`}>
      <form
        className="space-y-3 px-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value !== null && value > 0) onSave(value);
        }}
      >
        <div className="flex items-center gap-2">
          <NumberField ariaLabel={`${label} in ${unit}`} value={value} max={20000} onChange={setValue} className="h-14 text-2xl" />
          <span className="w-12 text-zinc-400">{unit}</span>
        </div>
        <Button type="submit" className="w-full" disabled={value === null || value <= 0}>
          Manuell festlegen
        </Button>
        {manual && (
          <Button variant="secondary" className="w-full" onClick={() => onSave(undefined)}>
            Wieder automatisch berechnen
          </Button>
        )}
      </form>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h2 className="mb-2 px-1 text-sm font-semibold tracking-wide text-zinc-400 uppercase">{title}</h2>
      <div className="divide-y divide-zinc-800 overflow-hidden rounded-2xl bg-zinc-900">{children}</div>
    </section>
  );
}

function Row({ label, hint, onClick, children }: { label: string; hint?: string; onClick?: () => void; children?: ReactNode }) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-zinc-200">{label}</span>
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
      {children}
    </>
  );
  const cls = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left';
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} active:bg-zinc-800`}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 px-4 py-3 text-sm text-amber-200">
      <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
