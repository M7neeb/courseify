// What the Drills page remembers per drill: the level last chosen, problems solved, and the best
// run of right-first-time answers.

import { dayKey } from './activity.ts';
import { storage } from './storage.ts';
import type { Level } from './drills.ts';
import { SYNCED_EVENT } from './syncMerge.ts';

export interface DrillStat {
  solved: number;
  best: number;
  level?: Level;
  /** The day it was last practised. */
  last?: string;
}

export const drillStats = $state({ loaded: false, stats: {} as Record<string, DrillStat> });

async function readStats(): Promise<Record<string, DrillStat>> {
  try {
    const saved = await storage.getRecord<Record<string, DrillStat>>('drills');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    // Storage blocked: the drills still work, the counts are just not kept.
    return {};
  }
}

export async function loadDrillStats(): Promise<void> {
  if (drillStats.loaded) return;
  drillStats.stats = await readStats();
  drillStats.loaded = true;
}

// A sync may have brought stats from the other device. Only the numbers are swapped: the drills
// wait for `loaded`, and flipping it would restart a problem someone is halfway through.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (!drillStats.loaded) return;
    void readStats().then((stats) => (drillStats.stats = stats));
  });
}

function save(): Promise<void> {
  return storage.saveRecord('drills', $state.snapshot(drillStats.stats));
}

export function statFor(id: string): DrillStat {
  return drillStats.stats[id] ?? { solved: 0, best: 0 };
}

export function setDrillLevel(id: string, level: Level): Promise<void> {
  drillStats.stats[id] = { ...statFor(id), level };
  return save();
}

/** Counts one solved problem, and a run length when it beats the best. */
export function recordDrill(id: string, solved: boolean, streak: number): Promise<void> {
  const s = statFor(id);
  drillStats.stats[id] = { ...s, solved: s.solved + (solved ? 1 : 0), best: Math.max(s.best, streak), last: dayKey(new Date()) };
  return save();
}
