const pad = (n: number) => String(n).padStart(2, '0');

/** 0:05, 12:34, 1:02:03 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Rest timer style: 1:30 */
export function formatSeconds(sec: number): string {
  return formatDuration(sec * 1000);
}

export function formatReps(min?: number, max?: number): string {
  if (min === undefined) return '–';
  return max !== undefined && max !== min ? `${min}–${max}` : `${min}`;
}

const numberFormats = new Map<number, Intl.NumberFormat>();

/** Swiss grouping (12’345) with a decimal comma. */
export function formatNumber(n: number, decimals = 0): string {
  let f = numberFormats.get(decimals);
  if (!f) numberFormats.set(decimals, (f = new Intl.NumberFormat('de-CH', { maximumFractionDigits: decimals })));
  return f.format(n).replace(/['’]/g, '’').replace('.', ',');
}

/** +0,28 / −0,5 / ±0 (kg, two decimals). */
export function signedKg(v: number): string {
  const r = Math.round(v * 100) / 100;
  return `${r > 0 ? '+' : r < 0 ? '−' : '±'}${formatNumber(Math.abs(r), 2)}`;
}

export function formatWeight(kg: number | null | undefined): string {
  if (kg === null || kg === undefined) return '';
  return String(Math.round(kg * 100) / 100).replace('.', ',');
}

export function formatVolume(kg: number): string {
  return `${formatNumber(Math.round(kg))} kg`;
}

/** Accepts "82,5" and "82.5"; null for empty, invalid or negative input. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!t || !/^\d*\.?\d*$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

const dateFormat = new Intl.DateTimeFormat('de-CH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormat = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat('de-CH', { hour: '2-digit', minute: '2-digit' });
const monthFormat = new Intl.DateTimeFormat('de-CH', { month: 'long', year: 'numeric' });

export const formatDate = (ts: number) => dateFormat.format(ts);
export const formatShortDate = (ts: number) => shortDateFormat.format(ts);
export const formatTime = (ts: number) => timeFormat.format(ts);
export const formatMonth = (ts: number) => monthFormat.format(ts);

/** "1 Satz", "3 Sätze", "0,5 Sätze" */
export function plural(n: number, one: string, many: string, decimals = 0): string {
  return `${formatNumber(n, decimals)} ${n === 1 ? one : many}`;
}
