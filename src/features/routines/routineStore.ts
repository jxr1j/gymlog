import { newId, type GymDB } from '../../db/db';
import type { Routine } from '../../db/types';
import { removeFromSplit } from '../split/rotation';
import { getSplit, saveSplit } from '../split/splitStore';

export async function createRoutine(database: GymDB, name: string): Promise<Routine> {
  const routine: Routine = { id: newId(), name: name.trim() || 'Neue Routine', exercises: [], updatedAt: Date.now() };
  await database.routines.add(routine);
  return routine;
}

export async function saveRoutine(database: GymDB, routine: Routine): Promise<void> {
  await database.routines.put({ ...routine, updatedAt: Date.now() });
}

export async function deleteRoutine(database: GymDB, id: string): Promise<void> {
  await database.transaction('rw', database.routines, database.kv, async () => {
    await database.routines.delete(id);
    await saveSplit(database, removeFromSplit(await getSplit(database), id));
  });
}
