// The IQ test's saved attempts, loaded once and written after every answer.

import { storage } from '../storage.ts';
import { SYNCED_EVENT } from '../syncMerge.ts';
import { readIq, type IqRecord } from './syncIq.ts';
import type { IqAttempt } from './attempt.ts';

export const iq = $state({ loaded: false, record: { attempts: [], seen: [] } as IqRecord });

export async function loadIq(): Promise<void> {
  iq.record = readIq(await storage.getRecord<IqRecord>('iq'));
  iq.loaded = true;
}

// Sync writes attempts from another device straight to storage. Without reading them back, the next
// answer saved here would write the older list over them.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (iq.loaded) void loadIq();
  });
}

/** Saves an attempt (new or updated) and remembers which puzzles it showed. */
export async function saveAttempt(a: IqAttempt): Promise<void> {
  const others = iq.record.attempts.filter((x) => x.id !== a.id);
  const shown = Object.values(a.form.parts).flatMap((p) => p.items);
  const seen = [...new Set([...iq.record.seen, ...shown])];
  iq.record = { attempts: [...others, a], seen };
  await storage.saveRecord('iq', $state.snapshot(iq.record));
}
