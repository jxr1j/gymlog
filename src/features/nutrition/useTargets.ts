import { useMemo } from 'react';
import type { WeightEntry } from '../../db/types';
import type { AdaptiveResult } from '../../lib/adaptive';
import { dayKey } from '../../lib/days';
import { computeTargets, type Targets } from '../../lib/nutrition';
import { currentWeight } from '../../lib/weight';
import { useWeights } from '../body/weightStore';
import { isCompleteProfile, useGoals, useProfile } from './profileStore';
import { useAdaptive } from './useAdaptive';

export type TargetsState =
  | { status: 'loading' }
  | { status: 'missing'; profile: boolean; weight: boolean; adaptive: AdaptiveResult }
  | { status: 'ready'; targets: Targets; weightIsTrend: boolean; adaptive: AdaptiveResult };

/**
 * Daily targets from profile, goals and the current (trend) weight; updates live.
 * With "adaptiv" chosen, the adaptive need is used as soon as there is enough data.
 */
export function useTargets(today = dayKey()): TargetsState {
  const profile = useProfile();
  const goals = useGoals();
  const weights = useWeights();
  const adaptive = useAdaptive(weights, today);
  return useMemo(() => targetsFrom(profile, goals, weights, today, adaptive), [profile, goals, weights, today, adaptive]);
}

function targetsFrom(
  profile: ReturnType<typeof useProfile>,
  goals: ReturnType<typeof useGoals>,
  weights: WeightEntry[] | undefined,
  today: string,
  adaptive: AdaptiveResult | undefined,
): TargetsState {
  if (!profile || !goals || !weights || !adaptive) return { status: 'loading' };
  const weight = currentWeight(weights, today);
  if (!isCompleteProfile(profile) || !weight) return { status: 'missing', profile: !isCompleteProfile(profile), weight: !weight, adaptive };
  const adaptiveNeed = adaptive.status === 'ready' ? adaptive.need : null;
  return {
    status: 'ready',
    targets: computeTargets({ profile, weightKg: weight.kg, today, goals, adaptiveNeed }),
    weightIsTrend: weight.isTrend,
    adaptive,
  };
}
