import type { Nutrients } from '../../db/types';
import type { FoodDraft } from './FoodFormPage';
import { normalizePortionLabel } from './foodStore';

/** Only the barcode leaves the device; the response is mapped into an editable draft. */
export const OFF_URL = 'https://world.openfoodfacts.org/api/v2/product/';
const OFF_FIELDS = 'product_name,product_name_de,product_name_en,generic_name,brands,nutriments,serving_size';
const KJ_PER_KCAL = 4.184;

export const NUTRIENT_LABELS: Record<keyof Nutrients, string> = {
  kcal: 'Kalorien',
  protein: 'Protein',
  carbs: 'Kohlenhydrate',
  fat: 'Fett',
};

export type OffLookup =
  | { kind: 'found'; draft: FoodDraft; missing: string[] }
  | { kind: 'notFound' }
  | { kind: 'offline' }
  | { kind: 'error'; message: string };

/** EAN-8, UPC-A (12) or EAN-13 with a valid check digit. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  // weights 3,1,3,1… from the right (excluding the check digit)
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Numbers in OFF come as number or string ("12,5" happens); negatives and junk are dropped. */
function num(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim().replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ') : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** "30 g" → Portion 30 g, "1 Riegel (45 g)" → Riegel 45 g. Only gram sizes are usable. */
export function parseServing(text: unknown): { label: string; grams: number } | undefined {
  const s = str(text);
  if (!s) return undefined;
  const GRAMS = String.raw`(\d+(?:[.,]\d+)?)\s*(?:g|gr|gramm)\.?`;
  const inParens = s.match(new RegExp(String.raw`^(.*?)\s*\(\s*${GRAMS}\s*\)$`, 'i'));
  const plain = s.match(new RegExp(String.raw`^${GRAMS}$`, 'i'));
  const grams = num((inParens ?? plain)?.[inParens ? 2 : 1]);
  if (!grams) return undefined;
  // "2 Scheiben (50 g)" keeps its count in the label so the grams stay true to it
  const label = inParens ? normalizePortionLabel(inParens[1].trim()) : '';
  const usable = label && !/^\d+(?:[.,]\d+)?\s*(?:g|ml)?$/i.test(label);
  return { label: usable ? label : 'Portion', grams };
}

/** Map an OFF v2 product response to a food draft and the list of missing values. */
export function mapOffProduct(barcode: string, json: unknown): OffLookup {
  const body = (json ?? {}) as { status?: unknown; product?: Record<string, unknown> };
  const p = body.product;
  if (body.status === 0 || !p || typeof p !== 'object') return { kind: 'notFound' };

  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const kj = num(n['energy-kj_100g']) ?? (n['energy_unit'] === 'kcal' ? undefined : num(n['energy_100g']));
  const kcal = num(n['energy-kcal_100g']) ?? (kj !== undefined ? kj / KJ_PER_KCAL : undefined);
  const per100: Partial<Nutrients> = {};
  const raw: Record<keyof Nutrients, number | undefined> = {
    kcal: kcal !== undefined ? Math.round(kcal) : undefined,
    protein: num(n['proteins_100g']),
    carbs: num(n['carbohydrates_100g']),
    fat: num(n['fat_100g']),
  };
  for (const key of Object.keys(raw) as (keyof Nutrients)[]) {
    const v = raw[key];
    if (v !== undefined) per100[key] = key === 'kcal' ? v : round1(v);
  }

  const name = str(p.product_name) ?? str(p.product_name_de) ?? str(p.product_name_en) ?? str(p.generic_name);
  const brand = str(typeof p.brands === 'string' ? p.brands.split(',')[0] : undefined);
  const serving = parseServing(p.serving_size);

  const missing = [
    ...(name ? [] : ['Name']),
    ...(Object.keys(NUTRIENT_LABELS) as (keyof Nutrients)[]).filter((k) => per100[k] === undefined).map((k) => NUTRIENT_LABELS[k]),
  ];

  const draft: FoodDraft = {
    name,
    brand,
    barcode,
    per100,
    portions: serving ? [serving] : [],
    notice: missing.length
      ? `Bei Open Food Facts fehlt: ${missing.join(', ')}. Bitte von der Verpackung ergänzen.`
      : 'Werte von Open Food Facts. Kurz mit der Verpackung vergleichen und speichern.',
  };
  return { kind: 'found', draft, missing };
}

/** Draft for a product that could not be looked up. */
export function emptyDraft(barcode: string, reason: 'notFound' | 'offline' | 'error'): FoodDraft {
  const notice = {
    notFound: 'Dieses Produkt ist bei Open Food Facts nicht erfasst. Bitte die Werte von der Verpackung eintragen.',
    offline: 'Keine Internetverbindung. Bitte die Werte von der Verpackung eintragen.',
    error: 'Open Food Facts ist gerade nicht erreichbar. Bitte die Werte von der Verpackung eintragen.',
  }[reason];
  return { barcode, notice, per100: {}, portions: [] };
}

/** Look a barcode up at Open Food Facts. Never throws. */
export async function lookupBarcode(
  barcode: string,
  { fetchFn = fetch, timeoutMs = 10000, online = typeof navigator === 'undefined' ? true : navigator.onLine } = {},
): Promise<OffLookup> {
  if (!online) return { kind: 'offline' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${OFF_URL}${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) return { kind: 'notFound' };
    if (!res.ok) return { kind: 'error', message: `Open Food Facts antwortet nicht (Fehler ${res.status}).` };
    return mapOffProduct(barcode, await res.json());
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return { kind: 'error', message: 'Open Food Facts antwortet nicht (Zeitüberschreitung).' };
    // fetch rejects with a TypeError when there is no connection
    if (e instanceof TypeError) return { kind: 'offline' };
    return { kind: 'error', message: 'Die Antwort von Open Food Facts war unlesbar.' };
  } finally {
    clearTimeout(timer);
  }
}
