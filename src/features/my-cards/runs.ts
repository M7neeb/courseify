// Where "learn until it sticks" stands in each deck, on this device only.

import { keepLearn, readLearn, type Learn } from '../../core/deckLearn.ts';

const key = (deck: string) => `courseify:deckLearn:${deck}`;

export function openRun(deck: string, ids: readonly string[]): Learn | null {
  try {
    return readLearn(localStorage.getItem(key(deck)), ids);
  } catch {
    return null;
  }
}

export function keepRun(deck: string, learn: Learn | null): void {
  try {
    if (learn) localStorage.setItem(key(deck), keepLearn(learn));
    else localStorage.removeItem(key(deck));
  } catch {
    /* It then starts again next time. */
  }
}
