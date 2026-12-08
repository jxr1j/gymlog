import { describe, expect, it } from 'vitest';
import { DEFAULT_GOALS, type NutritionGoals, type Profile } from '../db/types';
import { addDays, dayKey, dayStart, daysBetween, isDayKey } from './days';
import { ageOn, bmr, computeTargets, formulaNeed, makeAmount, mealForTime, nutrientsFor, sumNutrients } from './nutrition';

const male: Profile = { heightCm: 180, birthDate: '1996-06-01', sex: 'male', activity: 'moderate' };
const goals = (patch: Partial<NutritionGoals> = {}): NutritionGoals => ({ ...DEFAULT_GOALS, ...patch, overrides: { ...patch.overrides } });
const TODAY = '2026-12-08';

describe('days', () => {
  it('formats and shifts local days', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30'); // across DST in Europe
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(dayKey(dayStart('2026-10-25'))).toBe('2026-10-25');
    expect(isDayKey('2026-12-08')).toBe(true);
    expect(isDayKey('8.12.2026')).toBe(false);
  });
});

describe('BMR and daily need', () => {
  it('computes age in full years', () => {
    expect(ageOn('1996-12-08', TODAY)).toBe(30);
    expect(ageOn('1996-12-09', TODAY)).toBe(29);
    expect(ageOn('1996-06-01', TODAY)).toBe(30);
  });

  it('uses Mifflin-St Jeor for men and women', () => {
    expect(bmr('male', 80, 180, 30)).toBe(1780);
    expect(bmr('female', 60, 165, 25)).toBeCloseTo(1345.25, 6);
  });

  it('multiplies the BMR with the activity factor', () => {
    const f = formulaNeed(male, 80, TODAY);
    expect(f.bmr).toBe(1780);
    expect(f.need).toBeCloseTo(1780 * 1.55, 6);
    expect(formulaNeed({ ...male, activity: 'sedentary' }, 80, TODAY).need).toBeCloseTo(2136, 6);
    expect(formulaNeed({ ...male, activity: 'extreme' }, 80, TODAY).need).toBeCloseTo(3382, 6);
  });
});

describe('targets and macros', () => {
  it('derives protein from body weight, fat from calories and carbs from the rest', () => {
    const t = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals() });
    expect(t.kcal).toBe(2759);
    expect(t.protein).toBe(160);
    expect(t.fat).toBe(77); // 2759 × 25 % / 9 = 76,6
    expect(t.carbs).toBe(357); // (2759 − 640 − 689,75) / 4
    expect(t.clampedToBmr).toBe(false);
    expect(t.needSource).toBe('formula');
  });

  it('applies the goal offset', () => {
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ goal: 'bulk' }) }).kcal).toBe(3059);
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ goal: 'cut' }) }).kcal).toBe(2259);
    const custom = goals({ goal: 'cut', deltas: { bulk: 300, maintain: 0, cut: -700 } });
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: custom }).kcal).toBe(2059);
  });

  it('never goes below the BMR, also not for manual targets', () => {
    const deep = goals({ goal: 'cut', deltas: { bulk: 300, maintain: 0, cut: -1500 } });
    const t = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: deep });
    expect(t.kcal).toBe(1780);
    expect(t.clampedToBmr).toBe(true);
    const manual = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ overrides: { kcal: 1500 } }) });
    expect(manual.kcal).toBe(1780);
    expect(manual.clampedToBmr).toBe(true);
  });

  it('respects manual targets and keeps carbs at zero or above', () => {
    const t = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ overrides: { kcal: 2500, protein: 180, fat: 70 } }) });
    expect([t.kcal, t.protein, t.fat, t.carbs]).toEqual([2500, 180, 70, Math.round((2500 - 720 - 630) / 4)]);
    const tooMuch = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ overrides: { protein: 600 } }) });
    expect(tooMuch.carbs).toBe(0);
    expect(tooMuch.carbsClamped).toBe(true);
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ overrides: { carbs: 300 } }) }).carbs).toBe(300);
  });

  it('follows protein and fat settings', () => {
    const t = computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals({ proteinPerKg: 1.6, fatPercent: 35 }) });
    expect(t.protein).toBe(128);
    expect(t.fat).toBe(Math.round((2759 * 0.35) / 9));
  });

  it('uses the adaptive need only when chosen and available', () => {
    const adaptive = goals({ needSource: 'adaptive' });
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: adaptive, adaptiveNeed: 3000 })).toMatchObject({ kcal: 3000, needSource: 'adaptive', formulaNeed: 2759 });
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: adaptive, adaptiveNeed: null })).toMatchObject({ kcal: 2759, needSource: 'formula' });
    expect(computeTargets({ profile: male, weightKg: 80, today: TODAY, goals: goals(), adaptiveNeed: 3000 }).kcal).toBe(2759);
  });

  it('updates with the weight', () => {
    expect(computeTargets({ profile: male, weightKg: 85, today: TODAY, goals: goals() })).toMatchObject({ bmr: 1830, protein: 170 });
  });
});

describe('amounts', () => {
  const scoop = { id: 'p1', label: '1 Scoop', grams: 30 };
  it('converts portions to grams and keeps the portion', () => {
    expect(makeAmount(2, scoop)).toEqual({ grams: 60, portion: { label: '1 Scoop', grams: 30, count: 2 } });
    expect(makeAmount(0.5, scoop).grams).toBe(15);
    expect(makeAmount(125)).toEqual({ grams: 125 });
  });

  it('scales values per 100 g and sums them', () => {
    const oats = { kcal: 370, protein: 13, carbs: 59, fat: 7 };
    const n = nutrientsFor(oats, 80);
    expect([n.kcal, n.protein, n.carbs, n.fat].map((v) => Math.round(v * 100) / 100)).toEqual([296, 10.4, 47.2, 5.6]);
    const total = sumNutrients([nutrientsFor(oats, 100), nutrientsFor(oats, 50)]);
    expect(total.kcal).toBeCloseTo(555, 6);
    expect(total.protein).toBeCloseTo(19.5, 6);
  });
});

describe('meal by time of day', () => {
  const at = (h: number, m = 0) => mealForTime(new Date(2026, 11, 8, h, m));
  it('suggests breakfast, lunch, dinner or snacks', () => {
    expect([at(7), at(10, 29), at(10, 30), at(14, 29), at(15), at(17, 30), at(21, 59), at(22), at(2)]).toEqual([
      'breakfast',
      'breakfast',
      'lunch',
      'lunch',
      'snack',
      'dinner',
      'dinner',
      'snack',
      'snack',
    ]);
  });
});
