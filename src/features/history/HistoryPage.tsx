import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Page } from '../../components/Page';
import { Segmented } from '../../components/Segmented';
import type { Workout } from '../../db/types';
import { countableSetCount, prCountsByWorkout, workoutVolume } from '../../lib/calc';
import { formatDuration, formatMonth, formatNumber, formatShortDate, formatTime, plural } from '../../lib/format';
import { useDoneWorkouts } from '../progress/progressData';

type View = 'list' | 'calendar';
const VIEWS: { id: View; label: string }[] = [
  { id: 'list', label: 'Liste' },
  { id: 'calendar', label: 'Kalender' },
];

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function monthKey(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function dayKey(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export default function HistoryPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'calendar' ? 'calendar' : 'list';
  const done = useDoneWorkouts();
  const workouts = useMemo(() => (done ? [...done].reverse() : undefined), [done]); // newest first
  const prCounts = useMemo(() => prCountsByWorkout(done ?? []), [done]);

  const toggle = (
    <div className="px-4 pb-3">
      <Segmented label="Ansicht" options={VIEWS} value={view} onChange={(v) => setParams({ view: v }, { replace: true })} />
    </div>
  );

  if (!workouts) return <Page title="Verlauf">{null}</Page>;

  return (
    <Page title="Verlauf" sticky={toggle}>
      {workouts.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-zinc-900 p-6 text-center">
          <p className="font-semibold">Noch keine Workouts</p>
          <p className="mt-1 text-sm text-zinc-400">Abgeschlossene Workouts erscheinen hier.</p>
        </div>
      ) : view === 'list' ? (
        <GroupedList workouts={workouts} prCounts={prCounts} />
      ) : (
        <CalendarView workouts={workouts} prCounts={prCounts} />
      )}
    </Page>
  );
}

function GroupedList({ workouts, prCounts }: { workouts: Workout[]; prCounts: Map<string, number> }) {
  const groups = useMemo(() => {
    const map = new Map<number, Workout[]>();
    for (const w of workouts) {
      const k = monthKey(w.startedAt);
      map.set(k, [...(map.get(k) ?? []), w]);
    }
    return [...map.entries()];
  }, [workouts]);
  return (
    <div className="space-y-5">
      {groups.map(([month, list]) => (
        <section key={month}>
          <h2 className="mb-2 flex items-baseline justify-between text-sm font-semibold tracking-wide text-zinc-400 uppercase">
            <span>{formatMonth(month)}</span>
            <span className="font-normal normal-case">{list.length === 1 ? '1 Workout' : `${list.length} Workouts`}</span>
          </h2>
          <WorkoutList workouts={list} prCounts={prCounts} />
        </section>
      ))}
    </div>
  );
}

function WorkoutList({ workouts, prCounts }: { workouts: Workout[]; prCounts: Map<string, number> }) {
  return (
    <ul className="space-y-2">
      {workouts.map((w) => (
        <li key={w.id}>
          <WorkoutRow workout={w} prCount={prCounts.get(w.id) ?? 0} />
        </li>
      ))}
    </ul>
  );
}

function WorkoutRow({ workout: w, prCount }: { workout: Workout; prCount: number }) {
  const d = new Date(w.startedAt);
  return (
    <Link to={`/history/${w.id}`} className="flex items-center gap-3 rounded-2xl bg-zinc-900 p-3 active:bg-zinc-800">
      <div className="flex w-12 shrink-0 flex-col items-center rounded-xl bg-zinc-800 py-1.5">
        <span className="text-xs text-zinc-400">{WEEKDAYS[(d.getDay() + 6) % 7]}</span>
        <span className="text-lg leading-tight font-bold tabular-nums">{d.getDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 font-semibold">
          <span className="truncate">{w.name}</span>
          {prCount > 0 && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400/15 px-1.5 text-xs font-semibold text-amber-200">
              <Trophy size={12} aria-hidden /> {prCount}
              <span className="sr-only">Rekorde</span>
            </span>
          )}
        </p>
        <p className="text-sm text-zinc-400 tabular-nums">
          {formatTime(w.startedAt)} · {formatDuration((w.endedAt ?? w.startedAt) - w.startedAt)} · {formatNumber(workoutVolume(w))} kg ·{' '}
          {plural(countableSetCount(w), 'Satz', 'Sätze')}
        </p>
      </div>
      <ChevronRight size={20} className="shrink-0 text-zinc-600" />
    </Link>
  );
}

function CalendarView({ workouts, prCounts }: { workouts: Workout[]; prCounts: Map<string, number> }) {
  const [month, setMonth] = useState(() => monthKey(workouts[0]?.startedAt ?? Date.now()));
  const [selected, setSelected] = useState<number | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<number, Workout[]>();
    for (const w of workouts) {
      const k = dayKey(w.startedAt);
      map.set(k, [...(map.get(k) ?? []), w]);
    }
    return map;
  }, [workouts]);

  const first = new Date(month);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1).getTime()),
  ];
  const today = dayKey(Date.now());
  const shift = (delta: number) => {
    setMonth(new Date(first.getFullYear(), first.getMonth() + delta, 1).getTime());
    setSelected(null);
  };
  const monthWorkouts = workouts.filter((w) => monthKey(w.startedAt) === month);
  const shown = selected !== null ? (byDay.get(selected) ?? []) : monthWorkouts;
  const trainingDays = new Set(monthWorkouts.map((w) => dayKey(w.startedAt))).size;

  return (
    <div>
      <section className="rounded-2xl bg-zinc-900 p-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => shift(-1)} aria-label="Vorheriger Monat" className="flex size-12 items-center justify-center rounded-full active:bg-zinc-800">
            <ChevronLeft size={24} />
          </button>
          <div className="text-center">
            <p className="font-semibold">{formatMonth(month)}</p>
            <p className="text-xs text-zinc-400">{trainingDays === 1 ? '1 Trainingstag' : `${trainingDays} Trainingstage`}</p>
          </div>
          <button type="button" onClick={() => shift(1)} aria-label="Nächster Monat" className="flex size-12 items-center justify-center rounded-full active:bg-zinc-800">
            <ChevronRight size={24} />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center" role="grid">
          {WEEKDAYS.map((d) => (
            <div key={d} className="pb-1 text-xs font-medium text-zinc-500">
              {d}
            </div>
          ))}
          {cells.map((day, i) => {
            if (day === null) return <div key={`e${i}`} />;
            const count = byDay.get(day)?.length ?? 0;
            const isSelected = selected === day;
            return (
              <button
                key={day}
                type="button"
                disabled={count === 0}
                onClick={() => setSelected(isSelected ? null : day)}
                aria-pressed={isSelected}
                aria-label={`${formatShortDate(day)}${count ? `, ${count} Workout${count > 1 ? 's' : ''}` : ''}`}
                className={`relative flex aspect-square items-center justify-center rounded-full text-sm tabular-nums ${
                  count
                    ? isSelected
                      ? 'bg-zinc-100 font-bold text-zinc-950'
                      : 'bg-accent font-bold text-white active:opacity-80'
                    : day === today
                      ? 'text-zinc-100 ring-1 ring-zinc-600'
                      : 'text-zinc-500'
                }`}
              >
                {new Date(day).getDate()}
                {count > 1 && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-amber-300" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>
      <h2 className="mt-5 mb-2 text-sm font-semibold tracking-wide text-zinc-400 uppercase">
        {selected !== null ? formatShortDate(selected) : formatMonth(month)}
      </h2>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">Keine Workouts in diesem Monat.</p>
      ) : (
        <WorkoutList workouts={shown} prCounts={prCounts} />
      )}
    </div>
  );
}
