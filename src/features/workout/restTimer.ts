import { useLiveQuery } from 'dexie-react-hooks';
import { db, getKv, setKv, type GymDB } from '../../db/db';
import type { RestTimerState } from '../../db/types';

const KEY = 'restTimer';

export async function startRest(database: GymDB, durationSec: number, now = Date.now()): Promise<void> {
  if (durationSec <= 0) return clearRest(database);
  await setKv<RestTimerState>(database, KEY, { endsAt: now + durationSec * 1000, durationSec });
}

export async function adjustRest(database: GymDB, deltaSec: number, now = Date.now()): Promise<void> {
  await database.transaction('rw', database.kv, async () => {
    const t = await getKv<RestTimerState>(database, KEY);
    if (!t) return;
    const endsAt = t.endsAt + deltaSec * 1000;
    if (endsAt <= now) await clearRest(database);
    else await setKv<RestTimerState>(database, KEY, { endsAt, durationSec: Math.max(1, t.durationSec + deltaSec) });
  });
}

export async function clearRest(database: GymDB): Promise<void> {
  await database.kv.delete(KEY);
}

/** null = no timer, undefined = loading */
export function useRestTimer(): RestTimerState | null | undefined {
  return useLiveQuery(async () => (await getKv<RestTimerState>(db, KEY)) ?? null);
}
