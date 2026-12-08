import { useLiveQuery } from 'dexie-react-hooks';
import { db, getKv, setKv, type GymDB } from '../../db/db';
import { DEFAULT_GOALS, type NutritionGoals, type Profile } from '../../db/types';

export type ProfileDraft = Partial<Profile>;

export function isCompleteProfile(p: ProfileDraft | undefined): p is Profile {
  return !!p && !!p.heightCm && !!p.birthDate && !!p.sex && !!p.activity;
}

export async function getProfile(database: GymDB): Promise<ProfileDraft> {
  return (await getKv<ProfileDraft>(database, 'profile')) ?? {};
}

export async function updateProfile(database: GymDB, patch: ProfileDraft): Promise<void> {
  await database.transaction('rw', database.kv, async () => {
    await setKv(database, 'profile', { ...(await getProfile(database)), ...patch });
  });
}

export async function getGoals(database: GymDB): Promise<NutritionGoals> {
  const stored = await getKv<Partial<NutritionGoals>>(database, 'nutritionGoals');
  return {
    ...DEFAULT_GOALS,
    ...stored,
    deltas: { ...DEFAULT_GOALS.deltas, ...stored?.deltas },
    overrides: { ...stored?.overrides },
  };
}

export async function updateGoals(database: GymDB, patch: Partial<NutritionGoals>): Promise<void> {
  await database.transaction('rw', database.kv, async () => {
    const current = await getGoals(database);
    await setKv(database, 'nutritionGoals', { ...current, ...patch });
  });
}

/** undefined while loading */
export function useProfile(): ProfileDraft | undefined {
  return useLiveQuery(() => getProfile(db));
}

export function useGoals(): NutritionGoals | undefined {
  return useLiveQuery(() => getGoals(db));
}
