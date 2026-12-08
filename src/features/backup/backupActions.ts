import { db } from '../../db/db';
import { saveFile, type SaveResult } from '../../lib/files';
import { updateSettings } from '../settings/settingsStore';
import { backupFileName, createBackup, workoutsToCsv } from './backup';

/** Exports all data as JSON and remembers the time of the backup. */
export async function exportBackupFile(): Promise<SaveResult> {
  const backup = await createBackup(db);
  const result = await saveFile(backupFileName('json'), JSON.stringify(backup), 'application/json');
  if (result !== 'cancelled') await updateSettings(db, { lastBackupAt: Date.now() });
  return result;
}

export async function exportCsvFile(): Promise<SaveResult> {
  const [workouts, exercises] = await Promise.all([db.workouts.toArray(), db.exercises.toArray()]);
  const csv = workoutsToCsv(workouts, new Map(exercises.map((e) => [e.id, e])));
  return saveFile(backupFileName('csv'), csv, 'text/csv');
}

export const BACKUP_REMIND_AFTER = 14 * 24 * 3600 * 1000;
