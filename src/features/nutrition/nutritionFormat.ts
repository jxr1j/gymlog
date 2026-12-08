import type { Amount } from '../../db/types';
import { formatNumber } from '../../lib/format';

export const kcal = (n: number) => formatNumber(Math.round(n));
/** grams: whole numbers, one decimal below 10 g */
export const grams = (n: number) => formatNumber(n < 10 ? Math.round(n * 10) / 10 : Math.round(n), 1);

/** "80 g" or "2 Scoop (60 g)" */
export function amountText(a: Amount): string {
  if (!a.portion) return `${grams(a.grams)} g`;
  return `${formatNumber(a.portion.count, 2)} ${a.portion.label} (${grams(a.grams)} g)`;
}
