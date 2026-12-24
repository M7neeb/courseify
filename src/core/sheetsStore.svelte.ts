// The worksheets that were read on this device. They stay here: neither sync nor a backup takes them along.

import { putSheet, readSheets, type Sheet } from './sheets.ts';
import { storage } from './storage.ts';

export const sheets = $state({ loaded: false, list: [] as Sheet[] });

export async function loadSheets(): Promise<void> {
  if (sheets.loaded) return;
  sheets.list = readSheets(await storage.getRecord('sheets'));
  sheets.loaded = true;
}

async function change(next: (list: Sheet[]) => Sheet[]): Promise<void> {
  // Another tab may have read some in the meantime.
  const list = next(readSheets(await storage.getRecord('sheets')));
  await storage.saveRecord('sheets', list);
  sheets.list = list;
  sheets.loaded = true;
}

export const addSheet = (sheet: Sheet): Promise<void> => change((list) => putSheet(list, sheet));
export const removeSheet = (id: string): Promise<void> => change((list) => list.filter((x) => x.id !== id));
