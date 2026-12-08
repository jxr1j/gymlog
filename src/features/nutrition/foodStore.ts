import { newId, type GymDB } from '../../db/db';
import type { Amount, DayKey, Food, FoodEntry, MealTemplate, MealType, Nutrients, Portion } from '../../db/types';
import { addDays, daysBetween } from '../../lib/days';
import { nutrientsFor, sumNutrients, ZERO } from '../../lib/nutrition';
import { normalize } from '../exercises/search';

// ---------- Pure helpers ----------

export function entryNutrients(e: Pick<FoodEntry, 'per100' | 'grams'>): Nutrients {
  return nutrientsFor(e.per100, e.grams);
}

export interface DayTotals {
  total: Nutrients;
  byMeal: Record<MealType, Nutrients>;
}

export function dayTotals(entries: FoodEntry[]): DayTotals {
  const byMeal: Record<MealType, Nutrients> = { breakfast: ZERO, lunch: ZERO, dinner: ZERO, snack: ZERO };
  for (const e of entries) byMeal[e.meal] = sumNutrients([byMeal[e.meal], entryNutrients(e)]);
  return { total: sumNutrients(Object.values(byMeal)), byMeal };
}

/** "1 Scoop" → "Scoop": the count is shown separately. */
export function normalizePortionLabel(label: string): string {
  return label.trim().replace(/^1\s*[x×]?\s+/i, '').replace(/\s+/g, ' ');
}

/** Recently and frequently used foods, derived from the entries (quick entries never count). */
export function usageStats(entries: FoodEntry[], today: DayKey, opts = { recent: 6, frequent: 8, days: 90 }) {
  const sorted = [...entries].filter((e) => e.foodId && !e.quick).sort((a, b) => b.createdAt - a.createdAt);
  const recent: string[] = [];
  for (const e of sorted) {
    if (!recent.includes(e.foodId!)) recent.push(e.foodId!);
    if (recent.length >= opts.recent) break;
  }
  const counts = new Map<string, number>();
  for (const e of sorted) {
    if (daysBetween(e.date, today) > opts.days) continue;
    counts.set(e.foodId!, (counts.get(e.foodId!) ?? 0) + 1);
  }
  const frequent = [...counts.entries()]
    .filter(([id, n]) => n >= 2 && !recent.includes(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, opts.frequent)
    .map(([id]) => id);
  const lastAmount = new Map<string, Amount>();
  for (const e of sorted) if (!lastAmount.has(e.foodId!)) lastAmount.set(e.foodId!, { grams: e.grams, portion: e.portion });
  return { recent, frequent, lastAmount, counts };
}

/** Every query word must start a word of name or brand. */
export function searchFoods(foods: Food[], query: string): Food[] {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.length === 0) return foods;
  return foods.filter((f) => {
    const hay = normalize(`${f.name} ${f.brand ?? ''}`).split(' ');
    return words.every((w) => hay.some((h) => h.startsWith(w)));
  });
}

/** Default amount when adding a food: last amount used, else one portion, else 100 g. */
export function defaultAmount(food: Food, last?: Amount): Amount {
  if (last) {
    if (!last.portion) return { grams: last.grams };
    const p = food.portions.find((x) => x.label === last.portion!.label);
    if (p) return { grams: last.portion.count * p.grams, portion: { label: p.label, grams: p.grams, count: last.portion.count } };
    return { grams: last.grams };
  }
  const p = food.portions[0];
  return p ? { grams: p.grams, portion: { label: p.label, grams: p.grams, count: 1 } } : { grams: 100 };
}

function snapshot(food: Food): Pick<FoodEntry, 'foodId' | 'name' | 'brand' | 'per100'> {
  return { foodId: food.id, name: food.name, brand: food.brand, per100: { ...food.per100 } };
}

// ---------- Foods ----------

export async function saveFood(database: GymDB, food: Food): Promise<void> {
  await database.foods.put({ ...food, portions: food.portions.map((p) => ({ ...p, label: normalizePortionLabel(p.label) })) });
}

export async function deleteFood(database: GymDB, id: string): Promise<void> {
  await database.transaction('rw', database.foods, database.mealTemplates, async () => {
    await database.foods.delete(id);
    // templates lose the item; past entries keep their snapshot
    await database.mealTemplates.toCollection().modify((t) => {
      t.items = t.items.filter((i) => i.foodId !== id);
    });
  });
}

export async function toggleFavorite(database: GymDB, id: string): Promise<void> {
  const f = await database.foods.get(id);
  if (f) await database.foods.update(id, { favorite: !f.favorite });
}

export async function findFoodByBarcode(database: GymDB, barcode: string): Promise<Food | undefined> {
  return database.foods.where('barcode').equals(barcode).first();
}

export function newFood(partial: Partial<Food> = {}): Food {
  return {
    id: newId(),
    name: '',
    per100: { ...ZERO },
    portions: [],
    favorite: false,
    createdAt: Date.now(),
    ...partial,
  };
}

export function newPortion(label = '', grams = 0): Portion {
  return { id: newId(), label, grams };
}

// ---------- Entries ----------

export async function addEntry(database: GymDB, date: DayKey, meal: MealType, food: Food, amount: Amount, now = Date.now()): Promise<FoodEntry> {
  const entry: FoodEntry = { id: newId(), date, meal, ...snapshot(food), grams: amount.grams, portion: amount.portion, createdAt: now };
  await database.foodEntries.add(entry);
  return entry;
}

export async function updateEntry(database: GymDB, id: string, patch: Partial<Pick<FoodEntry, 'meal' | 'grams' | 'portion'>>): Promise<void> {
  const current = await database.foodEntries.get(id);
  if (!current) return;
  const next: FoodEntry = { ...current, ...patch };
  if ('portion' in patch && !patch.portion) delete next.portion;
  await database.foodEntries.put(next);
}

// ---------- Quick entries ----------

export const QUICK_NAME = 'Schnelleintrag';

export interface QuickValues {
  /** empty → "Schnelleintrag" */
  name: string;
  /** totals of the entry; missing macros are 0 */
  nutrients: Nutrients;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Fields of a quick entry: the totals stored as per100 of exactly 100 g. */
export function quickFields(values: QuickValues): Pick<FoodEntry, 'name' | 'per100' | 'grams' | 'quick'> {
  const n = values.nutrients;
  const clean = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);
  return {
    name: values.name.trim().replace(/\s+/g, ' ') || QUICK_NAME,
    per100: { kcal: Math.round(clean(n.kcal)), protein: round1(clean(n.protein)), carbs: round1(clean(n.carbs)), fat: round1(clean(n.fat)) },
    grams: 100,
    quick: true,
  };
}

export async function addQuickEntry(database: GymDB, date: DayKey, meal: MealType, values: QuickValues, now = Date.now()): Promise<FoodEntry> {
  const entry: FoodEntry = { id: newId(), date, meal, ...quickFields(values), createdAt: now };
  await database.foodEntries.add(entry);
  return entry;
}

export async function updateQuickEntry(database: GymDB, id: string, values: QuickValues, meal: MealType): Promise<void> {
  const current = await database.foodEntries.get(id);
  if (!current?.quick) return;
  await database.foodEntries.put({ ...current, ...quickFields(values), meal });
}

/**
 * Brings a stored quick entry into the canonical form (grams 100, no food, no portion).
 * Used on import so hand-edited or future backups stay consistent.
 */
export function normalizeQuickEntry(e: FoodEntry): FoodEntry {
  if (!e.quick) {
    const { quick: _drop, ...rest } = e;
    return rest;
  }
  const { foodId: _f, portion: _p, brand: _b, ...rest } = e;
  return { ...rest, ...quickFields({ name: e.name, nutrients: nutrientsFor(e.per100, e.grams) }) };
}

export async function deleteEntries(database: GymDB, ids: string[]): Promise<void> {
  await database.foodEntries.bulkDelete(ids);
}

export async function entriesOf(database: GymDB, date: DayKey, meal?: MealType): Promise<FoodEntry[]> {
  const list = await database.foodEntries.where('date').equals(date).sortBy('createdAt');
  return meal ? list.filter((e) => e.meal === meal) : list;
}

/** Copies the entries of one meal to another day/meal (e.g. "Mahlzeit von gestern wiederholen"). */
export async function copyMeal(database: GymDB, from: { date: DayKey; meal: MealType }, to: { date: DayKey; meal: MealType }, now = Date.now()): Promise<number> {
  const source = await entriesOf(database, from.date, from.meal);
  const copies = source.map((e, i) => ({ ...e, id: newId(), date: to.date, meal: to.meal, createdAt: now + i }));
  await database.foodEntries.bulkAdd(copies);
  return copies.length;
}

export const yesterday = (date: DayKey) => addDays(date, -1);

// ---------- Meal templates ----------

/**
 * Saves the foods of a meal as template. Quick entries are left out: a template is a
 * set of foods whose values are maintained in one place, a quick entry a one-off estimate.
 */
export async function saveTemplateFromMeal(database: GymDB, name: string, date: DayKey, meal: MealType, now = Date.now()): Promise<MealTemplate> {
  const entries = (await entriesOf(database, date, meal)).filter((e) => e.foodId && !e.quick);
  const template: MealTemplate = {
    id: newId(),
    name: name.trim(),
    items: entries.map((e) => ({ foodId: e.foodId!, grams: e.grams, portion: e.portion })),
    createdAt: now,
  };
  await database.mealTemplates.add(template);
  return template;
}

/** Enters all items of a template; items whose food was deleted are skipped. */
export async function addTemplate(database: GymDB, template: MealTemplate, date: DayKey, meal: MealType, now = Date.now()): Promise<number> {
  const foods = await database.foods.bulkGet(template.items.map((i) => i.foodId));
  const entries: FoodEntry[] = [];
  template.items.forEach((item, i) => {
    const food = foods[i];
    if (!food) return;
    entries.push({ id: newId(), date, meal, ...snapshot(food), grams: item.grams, portion: item.portion, createdAt: now + i });
  });
  await database.foodEntries.bulkAdd(entries);
  return entries.length;
}

export function templateNutrients(template: MealTemplate, foods: Map<string, Food>): Nutrients {
  return sumNutrients(template.items.flatMap((i) => (foods.has(i.foodId) ? [nutrientsFor(foods.get(i.foodId)!.per100, i.grams)] : [])));
}

// ---------- Days ----------

export async function setDayComplete(database: GymDB, date: DayKey, complete: boolean): Promise<void> {
  await database.days.put({ date, complete });
}


// ---------- Hand-over from the food form back to the add page ----------

let pendingPick: string | null = null;

/** The add page opens the amount sheet for this food when it shows up again. */
export function setPendingPick(foodId: string | null): void {
  pendingPick = foodId;
}

export function takePendingPick(): string | null {
  const id = pendingPick;
  pendingPick = null;
  return id;
}
