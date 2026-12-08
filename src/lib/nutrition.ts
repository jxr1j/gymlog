import type { ActivityLevel, Amount, GoalType, MealType, Nutrients, NutritionGoals, Portion, Profile, Sex } from '../db/types';
import { daysBetween } from './days';

export const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 } as const;

export const ACTIVITY_LEVELS: { id: ActivityLevel; label: string; factor: number; hint: string }[] = [
  { id: 'sedentary', label: 'Sitzend', factor: 1.2, hint: 'Bürojob, kaum Bewegung im Alltag' },
  { id: 'light', label: 'Leicht aktiv', factor: 1.375, hint: 'Viel gehen oder 1–3 Trainings pro Woche' },
  { id: 'moderate', label: 'Mässig aktiv', factor: 1.55, hint: '3–5 Trainings pro Woche' },
  { id: 'very', label: 'Sehr aktiv', factor: 1.725, hint: '6–7 harte Trainings pro Woche' },
  { id: 'extreme', label: 'Extrem aktiv', factor: 1.9, hint: 'Körperliche Arbeit plus tägliches Training' },
];

export const activityFactor = (a: ActivityLevel) => ACTIVITY_LEVELS.find((l) => l.id === a)?.factor ?? 1.2;

export const GOAL_LABELS: Record<GoalType, string> = { bulk: 'Aufbau', maintain: 'Halten', cut: 'Definieren' };

export const MEALS: { id: MealType; label: string; short: string }[] = [
  { id: 'breakfast', label: 'Frühstück', short: 'Frühst.' },
  { id: 'lunch', label: 'Mittag', short: 'Mittag' },
  { id: 'dinner', label: 'Abend', short: 'Abend' },
  { id: 'snack', label: 'Snacks', short: 'Snacks' },
];
export const MEAL_LABELS = Object.fromEntries(MEALS.map((m) => [m.id, m.label])) as Record<MealType, string>;

/** Age in full years on a given day. */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Basal metabolic rate (Mifflin-St Jeor), kcal per day. */
export function bmr(sex: Sex, kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);
}

/** Total daily energy expenditure from the formula: BMR × activity factor. */
export function formulaNeed(profile: Profile, kg: number, today: string): { bmr: number; need: number } {
  const b = bmr(profile.sex, kg, profile.heightCm, ageOn(profile.birthDate, today));
  return { bmr: b, need: b * activityFactor(profile.activity) };
}

export interface Targets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  bmr: number;
  /** daily need the target is based on */
  need: number;
  formulaNeed: number;
  needSource: 'formula' | 'adaptive';
  weightKg: number;
  /** the target was raised to the BMR */
  clampedToBmr: boolean;
  /** protein and fat already exceed the calories: carbs set to 0 */
  carbsClamped: boolean;
}

/**
 * Daily targets. The calorie target never drops below the BMR (also for manual values);
 * protein = g/kg × weight, fat = share of calories, carbs = the rest.
 */
export function computeTargets(args: {
  profile: Profile;
  weightKg: number;
  today: string;
  goals: NutritionGoals;
  adaptiveNeed?: number | null;
}): Targets {
  const { profile, weightKg, today, goals } = args;
  const f = formulaNeed(profile, weightKg, today);
  const useAdaptive = goals.needSource === 'adaptive' && typeof args.adaptiveNeed === 'number';
  const need = useAdaptive ? args.adaptiveNeed! : f.need;
  const wanted = goals.overrides.kcal ?? need + (goals.deltas[goals.goal] ?? 0);
  const kcal = Math.max(wanted, f.bmr);
  const protein = goals.overrides.protein ?? goals.proteinPerKg * weightKg;
  const fat = goals.overrides.fat ?? (kcal * goals.fatPercent) / 100 / KCAL_PER_G.fat;
  const carbsRest = (kcal - protein * KCAL_PER_G.protein - fat * KCAL_PER_G.fat) / KCAL_PER_G.carbs;
  const carbs = goals.overrides.carbs ?? Math.max(0, carbsRest);
  return {
    kcal: Math.round(kcal),
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fat: Math.round(fat),
    bmr: Math.round(f.bmr),
    need: Math.round(need),
    formulaNeed: Math.round(f.need),
    needSource: useAdaptive ? 'adaptive' : 'formula',
    weightKg,
    clampedToBmr: wanted < f.bmr,
    carbsClamped: goals.overrides.carbs === undefined && carbsRest < 0,
  };
}

// ---------- Amounts ----------

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Amount from a number of grams or portions. */
export function makeAmount(value: number, portion?: Portion): Amount {
  if (!portion) return { grams: value };
  return { grams: value * portion.grams, portion: { label: portion.label, grams: portion.grams, count: value } };
}

export function nutrientsFor(per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  return { kcal: per100.kcal * f, protein: per100.protein * f, carbs: per100.carbs * f, fat: per100.fat * f };
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  return list.reduce((s, n) => ({ kcal: s.kcal + n.kcal, protein: s.protein + n.protein, carbs: s.carbs + n.carbs, fat: s.fat + n.fat }), ZERO);
}

/** Meal suggested for the time of day. */
export function mealForTime(date: Date): MealType {
  const m = date.getHours() * 60 + date.getMinutes();
  if (m >= 4 * 60 && m < 10 * 60 + 30) return 'breakfast';
  if (m >= 10 * 60 + 30 && m < 14 * 60 + 30) return 'lunch';
  if (m >= 17 * 60 + 30 && m < 22 * 60) return 'dinner';
  return 'snack';
}

/** Age check for the profile form. */
export function plausibleBirthDate(birth: string, today: string): boolean {
  const days = daysBetween(birth, today);
  return days >= 13 * 365 && days <= 100 * 366;
}
