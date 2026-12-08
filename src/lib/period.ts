export type Period = '1m' | '3m' | '1y' | 'all';

export const PERIODS: { id: Period; label: string }[] = [
  { id: '1m', label: '1 M' },
  { id: '3m', label: '3 M' },
  { id: '1y', label: '1 J' },
  { id: 'all', label: 'Alles' },
];

export function isPeriod(v: unknown): v is Period {
  return v === '1m' || v === '3m' || v === '1y' || v === 'all';
}

/** Start of the period; for "all" the first workout (or now). */
export function periodStart(period: Period, now: number, firstWorkout?: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === '1m') d.setMonth(d.getMonth() - 1);
  else if (period === '3m') d.setMonth(d.getMonth() - 3);
  else if (period === '1y') d.setFullYear(d.getFullYear() - 1);
  else return Math.min(firstWorkout ?? now, now);
  return d.getTime();
}
