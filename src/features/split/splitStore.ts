import { getKv, setKv, type GymDB } from '../../db/db';
import type { SplitConfig } from '../../db/types';
import { EMPTY_SPLIT } from './rotation';

export async function getSplit(database: GymDB): Promise<SplitConfig> {
  return (await getKv<SplitConfig>(database, 'split')) ?? EMPTY_SPLIT;
}

export async function saveSplit(database: GymDB, split: SplitConfig): Promise<void> {
  await setKv(database, 'split', split);
}
