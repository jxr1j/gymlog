import { describe, expect, it } from 'vitest';
import type { Exercise, Workout, WorkoutSet } from '../db/types';
import {
  countableSetCount,
  detectPrs,
  e1rm,
  bestsBefore,
  exerciseRecords,
  exerciseSessions,
  isCountable,
  muscleWeekly,
  muscleWeights,
  prCountsByWorkout,
  setVolume,
  strengthIndex,
  trend,
  weekStart,
  workoutPrs,
  workoutVolume,
} from './calc';

const DAY = 86_400_000;
// Monday 2026-11-02 08:00 local time
const MON = new Date(2026, 10, 2, 8, 0).getTime();

let n = 0;
const set = (weight: number | null, reps: number | null, partial: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: `s${++n}`,
  type: 'normal',
  weight,
  reps,
  done: true,
  ...partial,
});

function workout(id: string, startedAt: number, exercises: [string, WorkoutSet[]][]): Workout {
  return {
    id,
    name: id,
    status: 'done',
    startedAt,
    endedAt: startedAt + 3_600_000,
    exercises: exercises.map(([exerciseId, sets], i) => ({ id: `${id}-e${i}`, exerciseId, sets })),
    exerciseIds: [...new Set(exercises.map(([e]) => e))],
  };
}

const ex = (id: string, primary: Exercise['primary'], secondary: Exercise['secondary'] = []): Exercise => ({
  id,
  name: id,
  equipment: 'barbell',
  primary,
  secondary,
  custom: false,
});
const exercises = new Map(
  [ex('bench', ['chest'], ['triceps', 'frontDelts']), ex('dips', ['chest', 'triceps'], ['frontDelts']), ex('curl', ['biceps'])].map(
    (e) => [e.id, e],
  ),
);

describe('e1rm (Epley)', () => {
  it('uses weight × (1 + reps/30)', () => {
    expect(e1rm(100, 10)).toBeCloseTo(133.333, 3);
    expect(e1rm(80, 8)).toBeCloseTo(101.333, 3);
  });
  it('returns the weight itself for a single', () => {
    expect(e1rm(140, 1)).toBe(140);
  });
  it('returns 0 without weight or reps', () => {
    expect(e1rm(0, 10)).toBe(0);
    expect(e1rm(null, 10)).toBe(0);
    expect(e1rm(100, 0)).toBe(0);
    expect(e1rm(100, null)).toBe(0);
  });
});

describe('sets and volume', () => {
  it('counts only completed non-warmup sets with reps', () => {
    expect(isCountable(set(100, 5))).toBe(true);
    expect(isCountable(set(100, 5, { type: 'drop' }))).toBe(true);
    expect(isCountable(set(100, 5, { type: 'failure' }))).toBe(true);
    expect(isCountable(set(60, 10, { type: 'warmup' }))).toBe(false);
    expect(isCountable(set(100, 5, { done: false }))).toBe(false);
    expect(isCountable(set(100, 0))).toBe(false);
    expect(isCountable(set(null, 12))).toBe(true);
  });

  it('computes set volume as weight × reps, empty weight as 0', () => {
    expect(setVolume(set(80, 8))).toBe(640);
    expect(setVolume(set(null, 12))).toBe(0);
  });

  it('sums workout volume and counts sets without warmups', () => {
    const w = workout('w', MON, [
      ['bench', [set(60, 10, { type: 'warmup' }), set(100, 5), set(100, 5), set(80, 8, { done: false })]],
      ['curl', [set(20, 12)]],
    ]);
    expect(workoutVolume(w)).toBe(100 * 5 * 2 + 20 * 12);
    expect(countableSetCount(w)).toBe(3);
  });
});

describe('muscle weighting', () => {
  it('gives primary 1 and secondary 0.5, primary wins', () => {
    const w = muscleWeights({ primary: ['chest', 'triceps'], secondary: ['triceps', 'frontDelts'] });
    expect(Object.fromEntries(w)).toEqual({ chest: 1, triceps: 1, frontDelts: 0.5 });
  });
});

describe('weekStart', () => {
  it('returns Monday 00:00 local time', () => {
    const sunday = MON + 6 * DAY + 10 * 3_600_000;
    expect(weekStart(sunday)).toBe(new Date(2026, 10, 2).getTime());
    expect(weekStart(MON)).toBe(new Date(2026, 10, 2).getTime());
    expect(weekStart(MON + 7 * DAY)).toBe(new Date(2026, 10, 9).getTime());
  });
});

describe('muscleWeekly', () => {
  const ws = [
    workout('w1', MON, [['bench', [set(100, 5), set(100, 5), set(60, 10, { type: 'warmup' })]]]),
    workout('w2', MON + 2 * DAY, [['dips', [set(null, 10)]]]),
    workout('w3', MON + 7 * DAY, [['bench', [set(100, 6)]]]),
    { ...workout('active', MON + 8 * DAY, [['bench', [set(100, 6)]]]), status: 'active' as const },
  ];
  const week1 = weekStart(MON);
  const week2 = weekStart(MON + 7 * DAY);

  it('counts hard sets per muscle and week with secondary as half', () => {
    const sets = muscleWeekly(ws, exercises, 'sets');
    expect(sets.get('chest')?.get(week1)).toBe(3);
    expect(sets.get('triceps')?.get(week1)).toBe(0.5 * 2 + 1);
    expect(sets.get('frontDelts')?.get(week1)).toBe(1.5);
    expect(sets.get('chest')?.get(week2)).toBe(1);
  });

  it('weights volume the same way and ignores active workouts', () => {
    const vol = muscleWeekly(ws, exercises, 'volume');
    expect(vol.get('chest')?.get(week1)).toBe(1000);
    expect(vol.get('triceps')?.get(week1)).toBe(500);
    expect(vol.get('chest')?.get(week2)).toBe(600);
  });

  it('skips exercises that no longer exist', () => {
    const sets = muscleWeekly([workout('x', MON, [['gone', [set(10, 10)]]])], exercises, 'sets');
    expect(sets.size).toBe(0);
  });
});

describe('personal records', () => {
  const history = [
    workout('h1', MON, [['bench', [set(100, 5), set(90, 8)]]]),
    workout('h2', MON + DAY, [['bench', [set(102.5, 3)]]]),
  ];

  it('collects bests from earlier completed workouts only', () => {
    const b = bestsBefore(history, 'bench', MON + DAY);
    expect(b.hasHistory).toBe(true);
    expect(b.maxWeight).toBe(100);
    expect(b.maxE1rm).toBeCloseTo(e1rm(100, 5), 6);
    expect(b.repsAtWeight.get(100)).toBe(5);
    expect(bestsBefore(history, 'bench', MON).hasHistory).toBe(false);
  });

  it('flags heaviest weight, best e1RM and most reps at a known weight', () => {
    const b = bestsBefore(history, 'bench', MON + 2 * DAY);
    const sets = [set(105, 1), set(100, 6), set(90, 8), set(60, 10, { type: 'warmup' }), set(95, 20, { done: false })];
    const prs = detectPrs(b, sets);
    expect(prs.get(sets[0].id)).toEqual({ weight: true, e1rm: false, reps: false });
    expect(prs.get(sets[1].id)).toEqual({ weight: false, e1rm: true, reps: true });
    expect(prs.has(sets[2].id)).toBe(false);
    expect(prs.has(sets[3].id)).toBe(false);
    expect(prs.has(sets[4].id)).toBe(false);
  });

  it('compares against earlier sets of the same workout', () => {
    const b = bestsBefore(history, 'bench', MON + 2 * DAY);
    const sets = [set(110, 2), set(110, 2), set(110, 3)];
    const prs = detectPrs(b, sets);
    expect(prs.get(sets[0].id)?.weight).toBe(true);
    expect(prs.has(sets[1].id)).toBe(false);
    expect(prs.get(sets[2].id)).toEqual({ weight: false, e1rm: true, reps: true });
  });

  it('does not flag anything the first time an exercise is done', () => {
    expect(detectPrs(bestsBefore([], 'bench', MON), [set(100, 5)]).size).toBe(0);
  });

  it('counts rep records for bodyweight sets', () => {
    const h = [workout('p', MON, [['pullup', [set(null, 8)]]])];
    const sets = [set(null, 10)];
    expect(detectPrs(bestsBefore(h, 'pullup', MON + DAY), sets).get(sets[0].id)).toEqual({ weight: false, e1rm: false, reps: true });
  });

  it('computes records of a whole workout against its own history', () => {
    const w = workout('now', MON + 3 * DAY, [['bench', [set(107.5, 1)]], ['curl', [set(30, 10)]]]);
    const prs = workoutPrs(w, [...history, w]);
    expect(prs.size).toBe(1);
  });
});

describe('first session baseline', () => {
  it('flags nothing in the first session, even a heavier later set', () => {
    const first = workout('a', MON, [['bench', [set(80, 8), set(82.5, 6)]], ['bench', [set(85, 5)]]]);
    expect(workoutPrs(first, [first]).size).toBe(0);
    expect(prCountsByWorkout([first]).get('a')).toBe(0);
  });

  it('compares with earlier sets of the same session once history exists', () => {
    const ws = [workout('a', MON, [['bench', [set(80, 8)]]]), workout('b', MON + DAY, [['bench', [set(82.5, 6), set(85, 5)]]])];
    expect(workoutPrs(ws[1], ws).size).toBe(2);
    expect(prCountsByWorkout(ws).get('b')).toBe(2);
  });
});

describe('prCountsByWorkout', () => {
  it('matches workoutPrs for every workout in one chronological pass', () => {
    const ws = [
      workout('c', MON + 2 * DAY, [['bench', [set(105, 3)]], ['curl', [set(20, 12)]]]),
      workout('a', MON, [['bench', [set(100, 5)]], ['curl', [set(20, 10)]]]),
      workout('b', MON + DAY, [['bench', [set(100, 6)]]]),
    ];
    const counts = prCountsByWorkout(ws);
    for (const w of ws) expect(counts.get(w.id)).toBe(workoutPrs(w, ws).size);
    expect([counts.get('a'), counts.get('b'), counts.get('c')]).toEqual([0, 1, 2]);
  });
});

describe('exercise sessions and records', () => {
  const ws = [
    workout('a', MON, [['bench', [set(60, 10, { type: 'warmup' }), set(100, 5), set(90, 8)]]]),
    workout('b', MON + 3 * DAY, [['bench', [set(105, 3)]], ['bench', [set(80, 10)]]]),
    workout('c', MON + 5 * DAY, [['curl', [set(20, 10)]]]),
  ];

  it('summarises each workout containing the exercise in chronological order', () => {
    const s = exerciseSessions(ws, 'bench');
    expect(s.map((x) => x.workoutId)).toEqual(['b', 'a'].reverse());
    expect(s[0]).toMatchObject({ bestWeight: 100, volume: 500 + 720, setCount: 2 });
    expect(s[0].bestE1rm).toBeCloseTo(e1rm(100, 5), 6);
    expect(s[1]).toMatchObject({ bestWeight: 105, volume: 315 + 800, setCount: 2 });
  });

  it('lists records with their date', () => {
    const r = exerciseRecords(exerciseSessions(ws, 'bench'));
    expect(r.maxWeight).toMatchObject({ value: 105, date: MON + 3 * DAY });
    expect(r.maxE1rm).toMatchObject({ date: MON });
    expect(r.maxE1rm?.value).toBeCloseTo(e1rm(100, 5), 6);
    expect(r.maxVolume).toMatchObject({ value: 1220, date: MON });
    expect(r.repsAtWeight.map((x) => [x.weight, x.reps])).toEqual([
      [105, 3],
      [100, 5],
      [90, 8],
      [80, 10],
    ]);
  });
});

describe('strengthIndex', () => {
  it('averages e1RM relative to each exercise start over the top exercises', () => {
    const ws = [
      workout('1', MON, [['bench', [set(100, 1)]], ['dips', [set(20, 10)]]]),
      workout('2', MON + 7 * DAY, [['bench', [set(110, 1)]]]),
      workout('3', MON + 14 * DAY, [['bench', [set(120, 1)]], ['dips', [set(30, 10)]]]),
    ];
    const r = strengthIndex(ws, exercises, 'chest', MON - DAY);
    expect(r.exerciseIds).toEqual(['bench', 'dips']);
    expect(r.points.map((p) => p.week)).toEqual([weekStart(MON), weekStart(MON + 7 * DAY), weekStart(MON + 14 * DAY)]);
    expect(r.points[0].value).toBeCloseTo(100);
    expect(r.points[1].value).toBeCloseTo(110);
    expect(r.points[2].value).toBeCloseTo((120 + 150) / 2);
  });

  it('ignores bodyweight sets and sessions before the period', () => {
    const ws = [workout('1', MON, [['bench', [set(100, 1)]]]), workout('2', MON + 7 * DAY, [['dips', [set(null, 10)]]])];
    const r = strengthIndex(ws, exercises, 'chest', MON + DAY);
    expect(r.points).toEqual([]);
  });
});

describe('trend', () => {
  const W = 7 * DAY;
  const now = weekStart(MON) + 9 * W + DAY;
  const series = (values: number[]) => values.map((value, i) => ({ week: weekStart(MON) + i * W, value }));

  it('compares the last 4 completed weeks with the 4 before', () => {
    expect(trend(series([0, 10, 10, 10, 10, 10, 10, 10, 11, 0]), now)).toBe('flat');
    expect(trend(series([0, 10, 10, 10, 10, 12, 12, 12, 12, 0]), now)).toBe('up');
    expect(trend(series([0, 10, 10, 10, 10, 8, 8, 8, 8, 99]), now)).toBe('down');
  });

  it('returns null without data in one of the windows', () => {
    expect(trend(series([0, 0, 0, 0, 0, 5, 5, 5, 5, 0]).filter((p) => p.value > 0), now)).toBeNull();
    expect(trend([], now)).toBeNull();
    expect(trend(series([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), now)).toBeNull();
    expect(trend(series([0, 0, 0, 0, 0, 3, 0, 0, 0, 0]), now)).toBe('up');
  });
});
