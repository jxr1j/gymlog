import { describe, expect, it, vi } from 'vitest';
import { emptyDraft, isValidBarcode, lookupBarcode, mapOffProduct, parseServing } from './openFoodFacts';

const full = {
  code: '7613035676497',
  status: 1,
  status_verbose: 'product found',
  product: {
    product_name: 'Haferflocken fein',
    brands: 'Migros Bio, Migros',
    serving_size: '40 g',
    nutriments: {
      'energy-kcal_100g': 372,
      'energy-kj_100g': 1557,
      proteins_100g: 13.5,
      carbohydrates_100g: 58.7,
      fat_100g: 7,
    },
  },
};

describe('isValidBarcode', () => {
  it('accepts EAN-13, EAN-8 and UPC-A with a correct check digit', () => {
    expect(isValidBarcode('4006381333931')).toBe(true);
    expect(isValidBarcode('7613035676497')).toBe(true);
    expect(isValidBarcode('96385074')).toBe(true);
    expect(isValidBarcode('036000291452')).toBe(true);
  });
  it('rejects wrong check digits, lengths and non-digits', () => {
    expect(isValidBarcode('4006381333932')).toBe(false);
    expect(isValidBarcode('96385075')).toBe(false);
    expect(isValidBarcode('123')).toBe(false);
    expect(isValidBarcode('40063813339a1')).toBe(false);
    expect(isValidBarcode('')).toBe(false);
  });
});

describe('parseServing', () => {
  it('reads plain gram sizes', () => {
    expect(parseServing('30 g')).toEqual({ label: 'Portion', grams: 30 });
    expect(parseServing('30g')).toEqual({ label: 'Portion', grams: 30 });
    expect(parseServing('12,5 g')).toEqual({ label: 'Portion', grams: 12.5 });
  });
  it('uses the text before the brackets as label', () => {
    expect(parseServing('1 Riegel (45 g)')).toEqual({ label: 'Riegel', grams: 45 });
    expect(parseServing('1 scoop (30g)')).toEqual({ label: 'scoop', grams: 30 });
    expect(parseServing('2 Scheiben (50 g)')).toEqual({ label: '2 Scheiben', grams: 50 });
    expect(parseServing('40 g (40 g)')).toEqual({ label: 'Portion', grams: 40 });
  });
  it('ignores sizes that are not in grams or unreadable', () => {
    expect(parseServing('250 ml')).toBeUndefined();
    expect(parseServing('1 Becher')).toBeUndefined();
    expect(parseServing('')).toBeUndefined();
    expect(parseServing(undefined)).toBeUndefined();
    expect(parseServing(42)).toBeUndefined();
    expect(parseServing('0 g')).toBeUndefined();
  });
});

describe('mapOffProduct', () => {
  it('maps a complete product', () => {
    const r = mapOffProduct('7613035676497', full);
    expect(r.kind).toBe('found');
    if (r.kind !== 'found') return;
    expect(r.missing).toEqual([]);
    expect(r.draft).toMatchObject({
      name: 'Haferflocken fein',
      brand: 'Migros Bio',
      barcode: '7613035676497',
      per100: { kcal: 372, protein: 13.5, carbs: 58.7, fat: 7 },
      portions: [{ label: 'Portion', grams: 40 }],
    });
    expect(r.draft.notice).toMatch(/Open Food Facts/);
  });

  it('accepts numbers given as strings and rounds', () => {
    const r = mapOffProduct('1', {
      status: 1,
      product: { product_name: '  Whey   Protein ', nutriments: { 'energy-kcal_100g': '380.4', proteins_100g: '75,26', carbohydrates_100g: 6.04, fat_100g: '5' } },
    });
    expect(r.kind === 'found' && r.draft).toMatchObject({ name: 'Whey Protein', per100: { kcal: 380, protein: 75.3, carbs: 6, fat: 5 } });
  });

  it('falls back to kJ when kcal is missing', () => {
    const kj = mapOffProduct('1', { status: 1, product: { product_name: 'X', nutriments: { 'energy-kj_100g': 1557, proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } } });
    expect(kj.kind === 'found' && kj.draft.per100?.kcal).toBe(372);
    const energy = mapOffProduct('1', { status: 1, product: { product_name: 'X', nutriments: { energy_100g: 418.4, proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } } });
    expect(energy.kind === 'found' && energy.draft.per100?.kcal).toBe(100);
  });

  it('lists missing fields and keeps the ones present', () => {
    const r = mapOffProduct('4006381333931', { status: 1, product: { brands: 'Stabilo', nutriments: { proteins_100g: 0, fat_100g: null, carbohydrates_100g: -3 } } });
    expect(r.kind).toBe('found');
    if (r.kind !== 'found') return;
    expect(r.missing).toEqual(['Name', 'Kalorien', 'Kohlenhydrate', 'Fett']);
    expect(r.draft.per100).toEqual({ protein: 0 });
    expect(r.draft.name).toBeUndefined();
    expect(r.draft.brand).toBe('Stabilo');
    expect(r.draft.barcode).toBe('4006381333931');
    expect(r.draft.portions).toEqual([]);
    expect(r.draft.notice).toBe('Bei Open Food Facts fehlt: Name, Kalorien, Kohlenhydrate, Fett. Bitte von der Verpackung ergänzen.');
  });

  it('handles a product without nutriments at all', () => {
    const r = mapOffProduct('1', { status: 1, product: { product_name_de: 'Apfel' } });
    expect(r.kind === 'found' && r.draft.name).toBe('Apfel');
    expect(r.kind === 'found' && r.missing).toEqual(['Kalorien', 'Protein', 'Kohlenhydrate', 'Fett']);
  });

  it('reports unknown products', () => {
    expect(mapOffProduct('1', { status: 0, status_verbose: 'product not found' }).kind).toBe('notFound');
    expect(mapOffProduct('1', {}).kind).toBe('notFound');
    expect(mapOffProduct('1', null).kind).toBe('notFound');
    expect(mapOffProduct('1', 'garbage').kind).toBe('notFound');
  });
});

describe('emptyDraft', () => {
  it('keeps the barcode and explains why', () => {
    expect(emptyDraft('123', 'notFound')).toMatchObject({ barcode: '123', per100: {}, portions: [] });
    expect(emptyDraft('123', 'offline').notice).toMatch(/Internetverbindung/);
  });
});

describe('lookupBarcode', () => {
  const response = (status: number, body: unknown) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

  it('sends only the barcode and maps the result', async () => {
    const fetchFn = vi.fn(async () => response(200, full));
    const r = await lookupBarcode('7613035676497', { fetchFn, online: true });
    expect(r.kind).toBe('found');
    const url = String((fetchFn.mock.calls[0] as unknown[])[0]);
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/7613035676497\.json\?fields=/);
  });

  it('maps 404 to not found', async () => {
    const r = await lookupBarcode('1', { fetchFn: async () => response(404, { status: 0 }), online: true });
    expect(r.kind).toBe('notFound');
  });

  it('reports offline without calling the network', async () => {
    const fetchFn = vi.fn();
    expect((await lookupBarcode('1', { fetchFn, online: false })).kind).toBe('offline');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('maps a failed connection to offline and server errors to error', async () => {
    const offline = await lookupBarcode('1', { fetchFn: async () => Promise.reject(new TypeError('Failed to fetch')), online: true });
    expect(offline.kind).toBe('offline');
    const err = await lookupBarcode('1', { fetchFn: async () => response(503, {}), online: true });
    expect(err).toEqual({ kind: 'error', message: 'Open Food Facts antwortet nicht (Fehler 503).' });
    const bad = await lookupBarcode('1', {
      fetchFn: async () => ({ ok: true, status: 200, json: async () => Promise.reject(new SyntaxError('x')) }) as unknown as Response,
      online: true,
    });
    expect(bad.kind).toBe('error');
  });

  it('times out', async () => {
    const fetchFn = (_: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    const r = await lookupBarcode('1', { fetchFn: fetchFn as typeof fetch, timeoutMs: 10, online: true });
    expect(r).toEqual({ kind: 'error', message: 'Open Food Facts antwortet nicht (Zeitüberschreitung).' });
  });
});
