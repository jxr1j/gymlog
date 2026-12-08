import type { DayKey, WeightEntry } from '../db/types';
import { addDays } from './days';
import { sortWeights, trendSlopePerDay } from './weight';

/**
 * Adaptive energy need: what you ate minus what your body stored.
 * need ≈ average intake − (trend-weight change per day × 7700 kcal/kg)
 */
export const ADAPTIVE = {
  windowDays: 28,
  minCompleteDays: 14,
  minWeighIns: 10,
  kcalPerKg: 7700,
  /** the shown value is the mean of the estimates of the last 7 days */
  smoothDays: 7,
} as const;

/** Total kcal of a day that was marked as completely logged. */
export interface DayIntake {
  date: DayKey;
  kcal: number;
}

export interface WindowEstimate {
  completeDays: number;
  weighIns: number;
  avgIntake?: number;
  /** trend-weight change in kg per day */
  slopePerDay?: number;
  /** only set when the window has enough data */
  need?: number;
}

/** Estimate for the 28-day window ending on `end`. `weights` must be sorted. */
export function estimateWindow(intakes: DayIntake[], weights: WeightEntry[], end: DayKey): WindowEstimate {
  const from = addDays(end, -(ADAPTIVE.windowDays - 1));
  const days = intakes.filter((d) => d.date >= from && d.date <= end);
  const visible = weights.filter((w) => w.date <= end);
  const weighIns = visible.filter((w) => w.date >= from).length;
  const avgIntake = days.length ? days.reduce((s, d) => s + d.kcal, 0) / days.length : undefined;
  const slopePerDay = trendSlopePerDay(visible, end, ADAPTIVE.windowDays);
  const enough = days.length >= ADAPTIVE.minCompleteDays && weighIns >= ADAPTIVE.minWeighIns && slopePerDay !== undefined;
  return {
    completeDays: days.length,
    weighIns,
    avgIntake,
    slopePerDay,
    need: enough ? avgIntake! - slopePerDay! * ADAPTIVE.kcalPerKg : undefined,
  };
}

export type AdaptiveResult =
  | {
      status: 'ready';
      /** smoothed, rounded to 10 kcal */
      need: number;
      /** today's unsmoothed estimate */
      rawNeed: number;
      avgIntake: number;
      weeklyChange: number;
      completeDays: number;
      weighIns: number;
      /** how many daily estimates went into the mean */
      smoothedOver: number;
    }
  | {
      status: 'collecting';
      completeDays: number;
      weighIns: number;
      missingDays: number;
      missingWeighIns: number;
      /** at one logged day and one weigh-in per day */
      daysToGo: number;
    };

/** Adaptive need for `today` from complete days and weigh-ins. */
export function adaptiveNeed(intakes: DayIntake[], weights: WeightEntry[], today: DayKey): AdaptiveResult {
  const sorted = sortWeights(weights).filter((w) => w.date <= today);
  const now = estimateWindow(intakes, sorted, today);
  if (now.need === undefined) {
    const missingDays = Math.max(0, ADAPTIVE.minCompleteDays - now.completeDays);
    const missingWeighIns = Math.max(0, ADAPTIVE.minWeighIns - now.weighIns);
    return {
      status: 'collecting',
      completeDays: now.completeDays,
      weighIns: now.weighIns,
      missingDays,
      missingWeighIns,
      daysToGo: Math.max(1, missingDays, missingWeighIns),
    };
  }
  const estimates: number[] = [];
  for (let i = 0; i < ADAPTIVE.smoothDays; i++) {
    const e = i === 0 ? now : estimateWindow(intakes, sorted, addDays(today, -i));
    if (e.need !== undefined) estimates.push(e.need);
  }
  const mean = estimates.reduce((s, x) => s + x, 0) / estimates.length;
  return {
    status: 'ready',
    need: Math.round(mean / 10) * 10,
    rawNeed: Math.round(now.need),
    avgIntake: Math.round(now.avgIntake!),
    weeklyChange: now.slopePerDay! * 7,
    completeDays: now.completeDays,
    weighIns: now.weighIns,
    smoothedOver: estimates.length,
  };
}
