import { useMemo } from 'react';
import type { WeightEntry } from '../../db/types';
import { dayKey } from '../../lib/days';
import { computeTargets, type Targets } from '../../lib/nutrition';
import { currentWeight } from '../../lib/weight';
import { useWeights } from '../body/weightStore';
import { isCompleteProfile, useGoals, useProfile } from './profileStore';

export type TargetsState =
  | { status: 'loading' }
  | { status: 'missing'; profile: boolean; weight: boolean }
  | { status: 'ready'; targets: Targets; weightIsTrend: boolean };

/** Daily targets from profile, goals and the current (trend) weight; updates live. */
export function useTargets(adaptiveNeed?: number | null, today = dayKey()): TargetsState {
  const profile = useProfile();
  const goals = useGoals();
  const weights = useWeights();
  return useMemo(() => targetsFrom(profile, goals, weights, today, adaptiveNeed), [profile, goals, weights, today, adaptiveNeed]);
}

function targetsFrom(
  profile: ReturnType<typeof useProfile>,
  goals: ReturnType<typeof useGoals>,
  weights: WeightEntry[] | undefined,
  today: string,
  adaptiveNeed?: number | null,
): TargetsState {
  if (!profile || !goals || !weights) return { status: 'loading' };
  const weight = currentWeight(weights, today);
  if (!isCompleteProfile(profile) || !weight) return { status: 'missing', profile: !isCompleteProfile(profile), weight: !weight };
  return {
    status: 'ready',
    targets: computeTargets({ profile, weightKg: weight.kg, today, goals, adaptiveNeed }),
    weightIsTrend: weight.isTrend,
  };
}
