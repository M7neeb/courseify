// What the Tests pages save, loaded once and written after every answer.

import { storage } from '../storage.ts';
import { SYNCED_EVENT } from '../syncMerge.ts';
import { readIq, type IqRecord } from './syncIq.ts';
import type { QuestionRun } from '../tests/questionnaire.ts';
import type { SpeedRun } from '../tests/speed.ts';
import type { ReactionRun } from '../tests/reaction.ts';
import type { SureRun } from '../tests/sure.ts';
import type { TypingRun } from '../tests/typing.ts';
import type { IqAttempt } from './attempt.ts';

export const iq = $state({ loaded: false, blocked: false, record: { attempts: [], seen: [] } as IqRecord });

export async function loadIq(): Promise<void> {
  try {
    iq.record = readIq(await storage.getRecord<IqRecord>('iq'));
    iq.blocked = false;
  } catch {
    // Storage is blocked: the tests still work, their results last as long as the page.
    iq.blocked = true;
  }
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
  await save({ ...iq.record, attempts: [...others, a], seen });
}

async function save(record: IqRecord): Promise<void> {
  iq.record = record;
  if (iq.blocked) return;
  await storage.saveRecord('iq', $state.snapshot(iq.record));
}

export async function saveSpeed(run: SpeedRun): Promise<void> {
  await save({ ...iq.record, speed: [...(iq.record.speed ?? []), run] });
}

export async function saveTyping(run: TypingRun): Promise<void> {
  await save({ ...iq.record, typing: [...(iq.record.typing ?? []), run] });
}

export async function saveReaction(run: ReactionRun): Promise<void> {
  await save({ ...iq.record, reaction: [...(iq.record.reaction ?? []), run] });
}

export async function saveSure(run: SureRun): Promise<void> {
  await save({ ...iq.record, sure: [...(iq.record.sure ?? []), run] });
}

/** Saves a questionnaire, new or updated. */
export async function saveAnswers(test: 'personality' | 'interests', run: QuestionRun): Promise<void> {
  await save({ ...iq.record, [test]: [...(iq.record[test] ?? []).filter((x) => x.id !== run.id), run] });
}
