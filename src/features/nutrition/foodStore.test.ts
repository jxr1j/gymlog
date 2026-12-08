import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GymDB } from '../../db/db';
import type { Food, FoodEntry } from '../../db/types';
import {
  addEntry,
  addQuickEntry,
  addTemplate,
  copyMeal,
  dayTotals,
  defaultAmount,
  deleteFood,
  entriesOf,
  newFood,
  normalizePortionLabel,
  normalizeQuickEntry,
  quickFields,
  saveFood,
  saveTemplateFromMeal,
  searchFoods,
  updateEntry,
  updateQuickEntry,
  usageStats,
} from './foodStore';
import { makeAmount } from '../../lib/nutrition';

const oats: Food = newFood({ id: 'oats', name: 'Haferflocken', brand: 'Migros', per100: { kcal: 370, protein: 13, carbs: 59, fat: 7 } });
const whey: Food = newFood({
  id: 'whey',
  name: 'Whey Protein',
  per100: { kcal: 380, protein: 80, carbs: 6, fat: 5 },
  portions: [{ id: 'p', label: 'Scoop', grams: 30 }],
});
const milk: Food = newFood({ id: 'milk', name: 'Milch 2,7 %', per100: { kcal: 60, protein: 3.4, carbs: 4.8, fat: 2.7 } });

function entry(id: string, foodId: string, date: string, createdAt: number, grams = 100): FoodEntry {
  return { id, foodId, date, meal: 'breakfast', name: foodId, per100: { kcal: 100, protein: 10, carbs: 10, fat: 1 }, grams, createdAt };
}

let db: GymDB;
let n = 0;
beforeEach(async () => {
  db = new GymDB(`food-${n++}`);
  await Promise.all([saveFood(db, oats), saveFood(db, whey), saveFood(db, milk)]);
});
afterEach(async () => {
  await db.delete();
});

describe('pure helpers', () => {
  it('sums a day per meal and in total', () => {
    const t = dayTotals([
      { ...entry('a', 'x', '2026-12-08', 1, 80), meal: 'breakfast' },
      { ...entry('b', 'x', '2026-12-08', 2, 200), meal: 'dinner' },
    ]);
    expect(t.byMeal.breakfast.kcal).toBeCloseTo(80, 6);
    expect(t.byMeal.dinner.protein).toBeCloseTo(20, 6);
    expect(t.byMeal.lunch.kcal).toBe(0);
    expect(t.total.kcal).toBeCloseTo(280, 6);
  });

  it('cleans portion labels', () => {
    expect(normalizePortionLabel(' 1 Scoop ')).toBe('Scoop');
    expect(normalizePortionLabel('1x Riegel')).toBe('Riegel');
    expect(normalizePortionLabel('100 g')).toBe('100 g');
    expect(normalizePortionLabel('1 x Riegel')).toBe('Riegel');
    expect(normalizePortionLabel('Stück')).toBe('Stück');
  });

  it('finds foods by word starts in name and brand, ignoring accents', () => {
    const foods = [oats, whey, milk, newFood({ name: 'Bircher Müesli' })];
    expect(searchFoods(foods, 'hafer').map((f) => f.id)).toEqual(['oats']);
    expect(searchFoods(foods, 'migros hafer').map((f) => f.id)).toEqual(['oats']);
    expect(searchFoods(foods, 'muesli')).toHaveLength(1);
    expect(searchFoods(foods, 'protein')).toHaveLength(1);
    expect(searchFoods(foods, 'otein')).toHaveLength(0);
    expect(searchFoods(foods, '  ')).toHaveLength(4);
  });

  it('derives recent and frequent foods and the last amount', () => {
    const entries = [
      entry('1', 'oats', '2026-12-01', 1, 80),
      entry('2', 'milk', '2026-12-02', 2),
      entry('3', 'oats', '2026-12-03', 3, 90),
      entry('4', 'whey', '2026-12-04', 4),
      entry('5', 'milk', '2026-12-05', 5),
      entry('6', 'egg', '2026-12-06', 6),
    ];
    const u = usageStats(entries, '2026-12-08', { recent: 2, frequent: 5, days: 90 });
    expect(u.recent).toEqual(['egg', 'milk']);
    expect(u.frequent).toEqual(['oats']); // used twice, not already recent
    expect(u.lastAmount.get('oats')).toEqual({ grams: 90, portion: undefined });
  });

  it('proposes the last amount, else a portion, else 100 g', () => {
    expect(defaultAmount(oats)).toEqual({ grams: 100 });
    expect(defaultAmount(whey)).toEqual({ grams: 30, portion: { label: 'Scoop', grams: 30, count: 1 } });
    expect(defaultAmount(whey, makeAmount(2, whey.portions[0]))).toEqual({ grams: 60, portion: { label: 'Scoop', grams: 30, count: 2 } });
    expect(defaultAmount(oats, { grams: 75 })).toEqual({ grams: 75 });
  });
});

describe('entries, copies and templates', () => {
  it('stores a snapshot so later food edits do not change history', async () => {
    const e = await addEntry(db, '2026-12-08', 'breakfast', oats, { grams: 80 }, 10);
    await saveFood(db, { ...oats, per100: { ...oats.per100, kcal: 999 } });
    expect((await db.foodEntries.get(e.id))?.per100.kcal).toBe(370);
  });

  it('edits amount and meal, and can drop a portion', async () => {
    const e = await addEntry(db, '2026-12-08', 'breakfast', whey, makeAmount(2, whey.portions[0]), 10);
    await updateEntry(db, e.id, { grams: 45, portion: undefined, meal: 'snack' });
    const after = await db.foodEntries.get(e.id);
    expect(after).toMatchObject({ grams: 45, meal: 'snack' });
    expect(after?.portion).toBeUndefined();
  });

  it('repeats a meal from yesterday as new entries', async () => {
    await addEntry(db, '2026-12-07', 'breakfast', oats, { grams: 80 }, 1);
    await addEntry(db, '2026-12-07', 'breakfast', milk, { grams: 200 }, 2);
    await addEntry(db, '2026-12-07', 'dinner', whey, { grams: 30 }, 3);
    const count = await copyMeal(db, { date: '2026-12-07', meal: 'breakfast' }, { date: '2026-12-08', meal: 'breakfast' }, 100);
    expect(count).toBe(2);
    const today = await entriesOf(db, '2026-12-08');
    expect(today.map((e) => [e.foodId, e.grams, e.meal])).toEqual([
      ['oats', 80, 'breakfast'],
      ['milk', 200, 'breakfast'],
    ]);
    expect(await db.foodEntries.count()).toBe(5);
  });

  it('saves a meal as template and enters it with one call', async () => {
    await addEntry(db, '2026-12-07', 'breakfast', oats, { grams: 80 }, 1);
    await addEntry(db, '2026-12-07', 'breakfast', whey, makeAmount(1, whey.portions[0]), 2);
    const t = await saveTemplateFromMeal(db, ' Haferflocken-Frühstück ', '2026-12-07', 'breakfast');
    expect(t.name).toBe('Haferflocken-Frühstück');
    expect(t.items).toHaveLength(2);
    expect(await addTemplate(db, t, '2026-12-08', 'lunch', 50)).toBe(2);
    const added = await entriesOf(db, '2026-12-08', 'lunch');
    expect(added.map((e) => e.grams)).toEqual([80, 30]);
    // amounts stay adjustable per entry
    await updateEntry(db, added[0].id, { grams: 60 });
    expect((await db.foodEntries.get(added[0].id))?.grams).toBe(60);
    expect((await db.mealTemplates.get(t.id))?.items[0].grams).toBe(80);
  });

  it('deleting a food keeps past entries and removes it from templates', async () => {
    await addEntry(db, '2026-12-07', 'breakfast', oats, { grams: 80 }, 1);
    await addEntry(db, '2026-12-07', 'breakfast', milk, { grams: 200 }, 2);
    const t = await saveTemplateFromMeal(db, 'Frühstück', '2026-12-07', 'breakfast');
    await deleteFood(db, 'milk');
    expect(await db.foodEntries.count()).toBe(2);
    expect((await db.mealTemplates.get(t.id))?.items.map((i) => i.foodId)).toEqual(['oats']);
    expect(await addTemplate(db, { ...t, items: [...t.items, { foodId: 'gone', grams: 1 }] }, '2026-12-08', 'breakfast')).toBe(1);
  });
});

describe('quick entries', () => {
  const values = (kcal: number, protein = 0, carbs = 0, fat = 0, name = '') => ({ name, nutrients: { kcal, protein, carbs, fat } });

  it('stores the totals as 100 g, defaults the name and rounds', () => {
    expect(quickFields(values(849.6, 35.04, Number.NaN, -3))).toEqual({
      name: 'Schnelleintrag',
      per100: { kcal: 850, protein: 35, carbs: 0, fat: 0 },
      grams: 100,
      quick: true,
    });
    expect(quickFields(values(300, 0, 0, 0, '  Geburtstags   kuchen ')).name).toBe('Geburtstags kuchen');
  });

  it('counts fully in day and meal totals', async () => {
    await addEntry(db, '2026-12-08', 'lunch', oats, { grams: 50 }, 1);
    await addQuickEntry(db, '2026-12-08', 'lunch', values(850, 35, 90, 38, 'Restaurant'), 2);
    await addQuickEntry(db, '2026-12-08', 'snack', values(420, 5, 50, 22, 'Kuchen'), 3);
    const t = dayTotals(await entriesOf(db, '2026-12-08'));
    expect(t.byMeal.lunch.kcal).toBeCloseTo(185 + 850, 6);
    expect(t.byMeal.lunch.protein).toBeCloseTo(6.5 + 35, 6);
    expect(t.byMeal.snack).toEqual({ kcal: 420, protein: 5, carbs: 50, fat: 22 });
    expect(t.total.kcal).toBeCloseTo(1455, 6);
    expect(t.total.fat).toBeCloseTo(3.5 + 38 + 22, 6);
  });

  it('edits values, name and meal; ignores normal entries', async () => {
    const q = await addQuickEntry(db, '2026-12-08', 'lunch', values(850, 35, 0, 0, 'Restaurant'), 2);
    await updateQuickEntry(db, q.id, values(900, 40, 80, 35, ''), 'dinner');
    expect(await db.foodEntries.get(q.id)).toMatchObject({
      name: 'Schnelleintrag',
      meal: 'dinner',
      grams: 100,
      quick: true,
      per100: { kcal: 900, protein: 40, carbs: 80, fat: 35 },
      createdAt: 2,
    });
    const normal = await addEntry(db, '2026-12-08', 'breakfast', oats, { grams: 80 }, 3);
    await updateQuickEntry(db, normal.id, values(1), 'snack');
    expect(await db.foodEntries.get(normal.id)).toEqual(normal);
  });

  it('never shows up under recent or frequent foods', async () => {
    const quick: FoodEntry = { ...entry('q', 'oats', '2026-12-07', 9), foodId: undefined, quick: true };
    // even a (corrupt) quick entry with a foodId does not count
    const weird: FoodEntry = { ...entry('w', 'whey', '2026-12-07', 10), quick: true };
    const u = usageStats([entry('1', 'oats', '2026-12-01', 1), entry('2', 'oats', '2026-12-02', 2), quick, weird], '2026-12-08');
    expect(u.recent).toEqual(['oats']);
    expect(u.counts.get('oats')).toBe(2);
    expect(u.counts.has('whey')).toBe(false);
    expect(u.lastAmount.size).toBe(1);
  });

  it('is repeated from yesterday and copied from another day', async () => {
    await addEntry(db, '2026-12-06', 'lunch', oats, { grams: 80 }, 1);
    await addQuickEntry(db, '2026-12-06', 'lunch', values(850, 35, 90, 38, 'Restaurant'), 2);
    await addQuickEntry(db, '2026-12-07', 'snack', values(420, 5, 50, 22, 'Kuchen'), 3);

    expect(await copyMeal(db, { date: '2026-12-07', meal: 'snack' }, { date: '2026-12-08', meal: 'snack' }, 100)).toBe(1);
    expect(await copyMeal(db, { date: '2026-12-06', meal: 'lunch' }, { date: '2026-12-08', meal: 'dinner' }, 200)).toBe(2);

    const today = await entriesOf(db, '2026-12-08');
    expect(today.map((e) => [e.name, e.meal, e.quick ?? false, e.grams])).toEqual([
      ['Kuchen', 'snack', true, 100],
      ['Haferflocken', 'dinner', false, 80],
      ['Restaurant', 'dinner', true, 100],
    ]);
    expect(dayTotals(today).byMeal.dinner.kcal).toBeCloseTo(296 + 850, 6);
    // copies are independent entries
    const originals = await entriesOf(db, '2026-12-06');
    expect(new Set(today.map((e) => e.id)).size).toBe(3);
    expect(today.some((e) => originals.some((o) => o.id === e.id))).toBe(false);
  });

  it('is left out when a meal is saved as template', async () => {
    await addEntry(db, '2026-12-07', 'lunch', oats, { grams: 80 }, 1);
    await addQuickEntry(db, '2026-12-07', 'lunch', values(850), 2);
    const t = await saveTemplateFromMeal(db, 'Mittag', '2026-12-07', 'lunch');
    expect(t.items).toEqual([{ foodId: 'oats', grams: 80, portion: undefined }]);
  });

  it('normalizes stored quick entries', () => {
    const odd: FoodEntry = {
      ...entry('q', 'oats', '2026-12-07', 1, 250),
      brand: 'X',
      portion: { label: 'Stück', grams: 125, count: 2 },
      name: ' ',
      quick: true,
    };
    const n = normalizeQuickEntry(odd);
    expect(n).toEqual({
      id: 'q',
      date: '2026-12-07',
      meal: 'breakfast',
      name: 'Schnelleintrag',
      per100: { kcal: 250, protein: 25, carbs: 25, fat: 2.5 },
      grams: 100,
      quick: true,
      createdAt: 1,
    });
    const plain = normalizeQuickEntry({ ...entry('p', 'oats', '2026-12-07', 1), quick: false as never });
    expect('quick' in plain).toBe(false);
  });
});
