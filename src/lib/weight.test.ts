import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../db/types';
import { addDays } from './days';
import { currentWeight, rateStatus, recommendedRate, slope, trendAt, trendSeries, trendSlopePerDay, weeklyChange } from './weight';

const w = (date: string, kg: number): WeightEntry => ({ date, kg, updatedAt: 0 });
const TODAY = '2026-12-08';

/** daily entries ending today, value = f(days before today) */
function daily(days: number, f: (i: number) => number, end = TODAY): WeightEntry[] {
  return Array.from({ length: days }, (_, i) => w(addDays(end, -i), f(i))).reverse();
}

describe('7-day average', () => {
  it('averages the entries of the last 7 days including the day itself', () => {
    const e = [w('2026-12-01', 79), w('2026-12-02', 80), w('2026-12-05', 81), w('2026-12-08', 82)];
    expect(trendAt(e, '2026-12-08')).toBeCloseTo((80 + 81 + 82) / 3, 6); // 1.12. is 7 days back → outside
    expect(trendAt(e, '2026-12-07')).toBeCloseTo((79 + 80 + 81) / 3, 6);
    expect(trendAt(e, '2026-11-30')).toBeUndefined();
  });

  it('builds a daily series with gaps in the measurements', () => {
    const s = trendSeries([w('2026-12-08', 82), w('2026-12-05', 80)], TODAY);
    expect(s.map((p) => p.date)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
    expect(s.map((p) => p.kg)).toEqual([80, undefined, undefined, 82]);
    expect(s[3].trend).toBe(81);
    expect(trendSeries([], TODAY)).toEqual([]);
    expect(trendSeries([w('2026-11-01', 80)], TODAY, '2026-12-07')).toHaveLength(2);
  });

  it('uses the trend as current weight, else the last entry', () => {
    expect(currentWeight([w('2026-12-06', 80), w('2026-12-08', 81)], TODAY)).toEqual({ kg: 80.5, isTrend: true, date: TODAY });
    expect(currentWeight([w('2026-11-20', 79), w('2026-11-25', 80)], TODAY)).toEqual({ kg: 80, isTrend: false, date: '2026-11-25' });
    expect(currentWeight([], TODAY)).toBeUndefined();
    expect(currentWeight([w('2026-12-09', 90)], TODAY)).toBeUndefined(); // future entries are ignored
  });
});

describe('weekly change', () => {
  it('computes a least-squares slope', () => {
    expect(slope([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])).toBe(2);
    expect(slope([{ x: 1, y: 1 }])).toBeUndefined();
  });

  it('measures the slope of the trend line', () => {
    const gaining = daily(40, (i) => 80 - i * 0.05); // +0,05 kg per day
    expect(trendSlopePerDay(gaining, TODAY)).toBeCloseTo(0.05, 6);
    expect(weeklyChange(gaining, TODAY)).toBeCloseTo(0.35, 6);
    const noisy = daily(40, (i) => 80 + (i % 2 === 0 ? 0.4 : -0.4));
    expect(Math.abs(weeklyChange(noisy, TODAY)!)).toBeLessThan(0.1);
  });

  it('needs weigh-ins at least a week apart', () => {
    expect(weeklyChange(daily(5, () => 80), TODAY)).toBeUndefined();
    expect(weeklyChange([w('2026-12-01', 80), w('2026-12-08', 81)], TODAY)).toBeDefined();
  });

  it('compares the rate with the goal', () => {
    expect(recommendedRate('bulk', 80)).toEqual({ min: 0.2, max: 0.4 });
    expect(recommendedRate('cut', 80)).toEqual({ min: -0.8, max: -0.4 });
    expect(recommendedRate('maintain', 80)).toEqual({ min: -0.2, max: 0.2 });
    expect(rateStatus(0.3, recommendedRate('bulk', 80))).toBe('within');
    expect(rateStatus(0.6, recommendedRate('bulk', 80))).toBe('above');
    expect(rateStatus(-0.2, recommendedRate('cut', 80))).toBe('above');
  });
});
