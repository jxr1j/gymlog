import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { SplitConfig } from '../../db/types';
import { cleanSplit } from './rotation';
import { getSplit } from './splitStore';

/** The split without routines that were deleted; undefined while loading. */
export function useSplit(): SplitConfig | undefined {
  return useLiveQuery(async () => {
    const split = await getSplit(db);
    const ids = new Set((await db.routines.toCollection().primaryKeys()) as string[]);
    return cleanSplit(split, ids);
  });
}
