import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../db/types';
import { ADAPTIVE, adaptiveNeed, estimateWindow, type DayIntake } from './adaptive';
import { addDays } from './days';

const TODAY = '2026-12-08';

/** `n` days ending today (oldest first). */
function days(n: number, end = TODAY): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
}
const intakes = (dates: string[], kcal: number | ((d: string, i: number) => number)): DayIntake[] =>
  dates.map((date, i) => ({ date, kcal: typeof kcal === 'number' ? kcal : kcal(date, i) }));
const weights = (dates: string[], kg: (i: number) => number): WeightEntry[] => dates.map((date, i) => ({ date, kg: kg(i), updatedAt: 0 }));

describe('adaptiveNeed', () => {
  it('equals the intake when the weight is stable', () => {
    const r = adaptiveNeed(intakes(days(28), 2500), weights(days(40), () => 80), TODAY);
    expect(r).toMatchObject({ status: 'ready', need: 2500, rawNeed: 2500, avgIntake: 2500, completeDays: 28, weighIns: 28, smoothedOver: 7 });
    expect(r.status === 'ready' && r.weeklyChange).toBeCloseTo(0, 6);
  });

  it('subtracts what was stored as body mass (7700 kcal per kg)', () => {
    // +0.05 kg per day = +0.35 kg per week → 385 kcal per day go into storage
    const r = adaptiveNeed(intakes(days(28), 3000), weights(days(40), (i) => 78 + 0.05 * i), TODAY);
    expect(r.status).toBe('ready');
    if (r.status !== 'ready') return;
    expect(r.rawNeed).toBe(2615);
    expect(r.need).toBe(2620);
    expect(r.weeklyChange).toBeCloseTo(0.35, 6);
  });

  it('adds back what was lost while cutting', () => {
    const r = adaptiveNeed(intakes(days(28), 2000), weights(days(40), (i) => 90 - 0.1 * i), TODAY);
    expect(r.status === 'ready' && r.rawNeed).toBe(2770);
  });

  it('counts only the days passed in (complete days) and ignores the future', () => {
    const r = adaptiveNeed(
      [...intakes(days(20), 2400), { date: addDays(TODAY, 1), kcal: 9000 }],
      [...weights(days(30), () => 75), { date: addDays(TODAY, 2), kg: 120, updatedAt: 0 }],
      TODAY,
    );
    expect(r).toMatchObject({ status: 'ready', rawNeed: 2400, completeDays: 20, weighIns: 28 });
  });

  it('ignores complete days outside the 28-day window', () => {
    const old = intakes(days(20, addDays(TODAY, -28)), 5000);
    const r = adaptiveNeed([...old, ...intakes(days(14), 2200)], weights(days(28), () => 70), TODAY);
    expect(r).toMatchObject({ status: 'ready', avgIntake: 2200, completeDays: 14 });
  });

  describe('minimum data', () => {
    it('needs 14 complete days', () => {
      const r = adaptiveNeed(intakes(days(13), 2500), weights(days(28), () => 80), TODAY);
      expect(r).toEqual({ status: 'collecting', completeDays: 13, weighIns: 28, missingDays: 1, missingWeighIns: 0, daysToGo: 1 });
    });

    it('needs 10 weigh-ins in the window', () => {
      const w = weights(days(28).filter((_, i) => i % 3 === 0), () => 80); // 10 weigh-ins
      expect(adaptiveNeed(intakes(days(28), 2500), w, TODAY).status).toBe('ready');
      const fewer = w.slice(1); // 9
      expect(adaptiveNeed(intakes(days(28), 2500), fewer, TODAY)).toMatchObject({ status: 'collecting', missingWeighIns: 1, missingDays: 0 });
    });

    it('accepts exactly 14 complete days and 10 weigh-ins', () => {
      const r = adaptiveNeed(intakes(days(14), 2500), weights(days(10), () => 80), TODAY);
      expect(r.status).toBe('ready');
    });

    it('reports the days still to go', () => {
      const r = adaptiveNeed(intakes(days(8), 2500), weights(days(4), () => 80), TODAY);
      expect(r).toMatchObject({ status: 'collecting', completeDays: 8, weighIns: 4, missingDays: 6, missingWeighIns: 6, daysToGo: 6 });
      const none = adaptiveNeed([], [], TODAY);
      expect(none).toMatchObject({ status: 'collecting', missingDays: ADAPTIVE.minCompleteDays, missingWeighIns: ADAPTIVE.minWeighIns, daysToGo: 14 });
    });
  });

  describe('smoothing', () => {
    it('is the mean of the estimates of the last 7 days', () => {
      const ins = intakes(days(34), (_, i) => 2000 + 10 * i);
      const ws = weights(days(50), () => 80);
      const r = adaptiveNeed(ins, ws, TODAY);
      const sorted = [...ws];
      const expected = Array.from({ length: 7 }, (_, i) => estimateWindow(ins, sorted, addDays(TODAY, -i)).need!).reduce((s, x) => s + x, 0) / 7;
      expect(r.status === 'ready' && r.need).toBe(Math.round(expected / 10) * 10);
    });

    it('damps a single unusual day', () => {
      const base = intakes(days(34), 2500);
      const spike = base.map((d) => (d.date === TODAY ? { ...d, kcal: 6000 } : d));
      const ws = weights(days(50), () => 80);
      const before = adaptiveNeed(base, ws, TODAY);
      const after = adaptiveNeed(spike, ws, TODAY);
      if (before.status !== 'ready' || after.status !== 'ready') throw new Error('expected ready');
      expect(after.rawNeed - before.rawNeed).toBe(125); // 3500 / 28
      expect(after.need - before.need).toBeLessThanOrEqual(20); // ≈ 125 / 7
    });

    it('uses only the days that already had enough data', () => {
      // enough data only from today on → one estimate
      const r = adaptiveNeed(intakes(days(14), 2500), weights(days(28), () => 80), TODAY);
      expect(r.status === 'ready' && r.smoothedOver).toBe(1);
    });
  });
});
