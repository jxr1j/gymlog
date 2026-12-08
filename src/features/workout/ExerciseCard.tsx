import { Check, MoreVertical, Plus, StickyNote, Timer, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router';
import { NumberField } from '../../components/NumberField';
import type { Exercise, WorkoutExercise, WorkoutSet } from '../../db/types';
import type { PrFlags } from '../../lib/calc';
import { formatReps, formatSeconds, formatWeight } from '../../lib/format';
import { exercisePath } from '../exercises/useExercises';
import type { supersetStyle } from '../routines/supersetStyle';
import { SET_BADGE_STYLE, prLabel, setBadge } from './setLabels';

export interface ExerciseCardProps {
  we: WorkoutExercise;
  exercise?: Exercise;
  prev?: WorkoutSet[];
  prs: Map<string, PrFlags>;
  superset: ReturnType<typeof supersetStyle>;
  restSec: number;
  showRest: boolean;
  onSetChange: (setIndex: number, patch: Partial<WorkoutSet>) => void;
  onToggleDone: (setIndex: number) => void;
  onSetMenu: (setIndex: number) => void;
  onAddSet: () => void;
  onMenu: () => void;
  onNote: () => void;
  onRest: () => void;
  onWeightFocus: (setIndex: number | null) => void;
}

export function ExerciseCard(p: ExerciseCardProps) {
  const navigate = useNavigate();
  const { we, exercise, superset } = p;
  return (
    <section className={`rounded-2xl bg-zinc-900 ${superset ? `border-l-4 ${superset.border}` : ''}`}>
      {superset && (superset.position === 'first' || superset.position === 'single') && (
        <p className={`px-4 pt-2 text-xs font-semibold tracking-wide uppercase ${superset.text}`}>{superset.label}</p>
      )}
      <div className="flex items-start gap-1 pt-2 pr-1 pl-4">
        <button
          type="button"
          onClick={() => exercise && navigate(exercisePath(exercise.id))}
          className="min-h-11 min-w-0 flex-1 py-2 text-left text-lg leading-tight font-semibold text-blue-300"
        >
          {exercise?.name ?? 'Unbekannte Übung'}
        </button>
        <button type="button" onClick={p.onMenu} aria-label="Übungsoptionen" className="flex size-11 shrink-0 items-center justify-center text-zinc-400 active:text-zinc-100">
          <MoreVertical size={22} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 text-sm text-zinc-400">
        {we.repsMin !== undefined && (
          <span>
            Ziel {we.sets.filter((s) => s.type !== 'warmup').length} × {formatReps(we.repsMin, we.repsMax)}
          </span>
        )}
        {p.showRest && (
          <button type="button" onClick={p.onRest} className="flex min-h-8 items-center gap-1 rounded-full bg-zinc-800 px-2.5 text-zinc-300">
            <Timer size={14} /> {p.restSec > 0 ? formatSeconds(p.restSec) : 'Aus'}
          </button>
        )}
      </div>

      {exercise?.note ? (
        <button type="button" onClick={p.onNote} className="mx-4 mt-2 flex w-[calc(100%-2rem)] items-start gap-2 rounded-xl bg-amber-400/10 px-3 py-2 text-left text-sm text-amber-100">
          <StickyNote size={16} className="mt-0.5 shrink-0 text-amber-300" />
          <span className="whitespace-pre-wrap">{exercise.note}</span>
        </button>
      ) : null}

      <div className="mt-2 px-2 pb-2">
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_4.75rem_4rem_3rem] gap-2 px-1 pb-1 text-xs font-medium tracking-wide text-zinc-500 uppercase">
          <span className="text-center">Satz</span>
          <span>Vorher</span>
          <span className="text-center">kg</span>
          <span className="text-center">Wdh.</span>
          <span className="text-center" aria-hidden>
            ✓
          </span>
        </div>
        {we.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            badge={setBadge(we.sets, i)}
            prev={p.prev?.[i]}
            pr={p.prs.get(set.id)}
            placeholderReps={formatReps(we.repsMin, we.repsMax)}
            onChange={(patch) => p.onSetChange(i, patch)}
            onToggle={() => p.onToggleDone(i)}
            onBadge={() => p.onSetMenu(i)}
            onWeightFocus={(focused) => p.onWeightFocus(focused ? i : null)}
          />
        ))}
        <button
          type="button"
          onClick={p.onAddSet}
          className="mt-1 flex min-h-11 w-full items-center justify-center gap-1 rounded-xl bg-zinc-800/60 text-sm font-semibold text-zinc-300 active:bg-zinc-800"
        >
          <Plus size={18} /> Satz
        </button>
      </div>
    </section>
  );
}

function SetRow({
  set,
  badge,
  prev,
  pr,
  placeholderReps,
  onChange,
  onToggle,
  onBadge,
  onWeightFocus,
}: {
  set: WorkoutSet;
  badge: string;
  prev?: WorkoutSet;
  pr?: PrFlags;
  placeholderReps: string;
  onChange: (patch: Partial<WorkoutSet>) => void;
  onToggle: () => void;
  onBadge: () => void;
  onWeightFocus: (focused: boolean) => void;
}) {
  const prevText = prev ? `${prev.weight ? formatWeight(prev.weight) : '0'} × ${prev.reps ?? 0}` : '–';
  return (
    <div className={`rounded-xl px-1 py-1 ${set.done ? 'bg-emerald-500/10' : ''}`}>
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_4.75rem_4rem_3rem] items-center gap-2">
        <button
          type="button"
          onClick={onBadge}
          aria-label={`Satz ${badge}: Typ und RPE`}
          className={`flex h-11 flex-col items-center justify-center rounded-lg bg-zinc-800 font-bold ${SET_BADGE_STYLE[set.type]}`}
        >
          <span className="leading-none">{badge}</span>
          {set.rpe ? <span className="mt-0.5 text-[10px] leading-none font-medium text-zinc-400">@{formatWeight(set.rpe)}</span> : null}
        </button>
        <button
          type="button"
          disabled={!prev || set.done}
          onClick={() => prev && onChange({ weight: prev.weight, reps: prev.reps })}
          className="h-11 truncate text-left text-sm text-zinc-400 tabular-nums"
          aria-label={prev ? `Vorher ${prevText}, übernehmen` : 'Keine Vorher-Werte'}
        >
          {prevText}
        </button>
        <NumberField
          decimal
          ariaLabel="Gewicht in kg"
          value={set.weight}
          placeholder={prev?.weight ? formatWeight(prev.weight) : '0'}
          onChange={(weight) => onChange({ weight })}
          onFocus={() => onWeightFocus(true)}
          onBlur={() => onWeightFocus(false)}
          className={set.done ? 'bg-transparent' : ''}
        />
        <NumberField
          ariaLabel="Wiederholungen"
          dataKey={`reps-${set.id}`}
          value={set.reps}
          max={999}
          placeholder={prev?.reps ? String(prev.reps) : placeholderReps}
          onChange={(reps) => onChange({ reps })}
          className={set.done ? 'bg-transparent' : ''}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={set.done}
          aria-label={set.done ? 'Satz wieder öffnen' : 'Satz abschliessen'}
          className={`flex h-11 items-center justify-center rounded-lg ${set.done ? 'bg-emerald-500 text-white' : 'bg-zinc-800 text-zinc-400 active:bg-zinc-700'}`}
        >
          <Check size={22} strokeWidth={3} />
        </button>
      </div>
      {pr && (
        <p className="flex items-center gap-1 pt-1 pl-12 text-xs font-semibold text-amber-300">
          <Trophy size={14} /> Rekord: {prLabel(pr)}
        </p>
      )}
    </div>
  );
}
