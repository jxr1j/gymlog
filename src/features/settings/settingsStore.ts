import { useLiveQuery } from 'dexie-react-hooks';
import { db, getKv, setKv, type GymDB } from '../../db/db';
import { DEFAULT_SETTINGS, type Settings } from '../../db/types';

export async function getSettings(database: GymDB): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await getKv<Partial<Settings>>(database, 'settings')) };
}

export async function updateSettings(database: GymDB, patch: Partial<Settings>): Promise<void> {
  await database.transaction('rw', database.kv, async () => {
    await setKv(database, 'settings', { ...(await getSettings(database)), ...patch });
  });
}

/** Current settings; defaults while loading. */
export function useSettings(): Settings {
  return useLiveQuery(() => getSettings(db)) ?? DEFAULT_SETTINGS;
}
