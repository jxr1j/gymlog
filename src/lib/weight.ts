import type { GoalType, WeightEntry } from '../db/types';
import { addDays, daysBetween } from './days';

export const TREND_DAYS = 7;

/** Entries sorted by date (oldest first). */
export function sortWeights(entries: WeightEntry[]): WeightEntry[] {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

/** 7-day average ending on `day` (entries from day−6 to day); undefined without entries. */
export function trendAt(sorted: WeightEntry[], day: string): number | undefined {
  const from = addDays(day, -(TREND_DAYS - 1));
  let sum = 0;
  let n = 0;
  for (const e of sorted) {
    if (e.date < from) continue;
    if (e.date > day) break;
    sum += e.kg;
    n++;
  }
  return n ? sum / n : undefined;
}

export interface TrendPoint {
  date: string;
  kg?: number;
  trend?: number;
}

/** One point per day from `from` (or the first entry) to `to`: measurement and 7-day average. */
export function trendSeries(entries: WeightEntry[], to: string, from?: string): TrendPoint[] {
  const sorted = sortWeights(entries);
  if (sorted.length === 0) return [];
  const start = from && from > sorted[0].date ? from : sorted[0].date;
  const byDate = new Map(sorted.map((e) => [e.date, e.kg]));
  const points: TrendPoint[] = [];
  for (let d = start; d <= to; d = addDays(d, 1)) points.push({ date: d, kg: byDate.get(d), trend: trendAt(sorted, d) });
  return points;
}

/** Weight used for calculations: today's 7-day average, otherwise the last entry. */
export function currentWeight(entries: WeightEntry[], today: string): { kg: number; isTrend: boolean; date: string } | undefined {
  const sorted = sortWeights(entries).filter((e) => e.date <= today);
  if (sorted.length === 0) return undefined;
  const trend = trendAt(sorted, today);
  if (trend !== undefined) return { kg: trend, isTrend: true, date: today };
  const last = sorted[sorted.length - 1];
  return { kg: last.kg, isTrend: false, date: last.date };
}

/** Least-squares slope of y over x. */
export function slope(points: { x: number; y: number }[]): number | undefined {
  if (points.length < 2) return undefined;
  const mx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const my = points.reduce((s, p) => s + p.y, 0) / points.length;
  let num = 0;
  let den = 0;
  for (const p of points) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  return den === 0 ? undefined : num / den;
}

/**
 * Change of the trend weight in kg per day over the window ending `today`:
 * slope of the daily 7-day averages. Needs at least 2 weigh-ins at least 7 days apart.
 */
export function trendSlopePerDay(entries: WeightEntry[], today: string, windowDays = 28): number | undefined {
  const from = addDays(today, -(windowDays - 1));
  const sorted = sortWeights(entries);
  const inWindow = sorted.filter((e) => e.date >= from && e.date <= today);
  if (inWindow.length < 2 || daysBetween(inWindow[0].date, inWindow[inWindow.length - 1].date) < 7) return undefined;
  const pts: { x: number; y: number }[] = [];
  for (let d = inWindow[0].date; d <= today; d = addDays(d, 1)) {
    const t = trendAt(sorted, d);
    if (t !== undefined) pts.push({ x: daysBetween(from, d), y: t });
  }
  return slope(pts);
}

/** kg per week over the last 4 weeks. */
export function weeklyChange(entries: WeightEntry[], today: string): number | undefined {
  const s = trendSlopePerDay(entries, today, 28);
  return s === undefined ? undefined : s * 7;
}

/** Recommended weekly change for a goal in kg. */
export function recommendedRate(goal: GoalType, kg: number): { min: number; max: number } {
  if (goal === 'bulk') return { min: 0.2, max: 0.4 };
  if (goal === 'cut') return { min: -0.01 * kg, max: -0.005 * kg };
  return { min: -0.2, max: 0.2 };
}

export function rateStatus(rate: number, range: { min: number; max: number }): 'below' | 'within' | 'above' {
  if (rate < range.min) return 'below';
  if (rate > range.max) return 'above';
  return 'within';
}
