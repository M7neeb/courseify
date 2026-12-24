// The learner's own flashcards, loaded once and written through storage after every change.

import { recordActivity } from './state.svelte.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { addCards, gradeCard, readOwnCards, touchCards, todaysCards, type CardGrade, type CardText, type OwnCard } from './ownCards.ts';

export const own = $state({ loaded: false, cards: [] as OwnCard[] });

export async function loadOwnCards(force = false): Promise<void> {
  if (own.loaded && !force) return;
  own.cards = readOwnCards(await storage.getRecord('ownCards'));
  own.loaded = true;
}

// A sync or a restore writes cards straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (own.loaded) void loadOwnCards(true);
  });
}

export async function changeOwnCards(change: (cards: OwnCard[]) => OwnCard[]): Promise<void> {
  own.cards = await storage.updateOwnCards(change);
  own.loaded = true;
}

/** Adds cards and says how many were new and how many the deck already had. */
export async function addOwnCards(list: CardText[], deck: string, voice?: string): Promise<{ added: number; repeats: number }> {
  let result = { added: 0, repeats: 0 };
  const texts = list.map(({ front, back, picture, backPicture, covers }) => ({ front, back, picture, backPicture, covers }));
  await changeOwnCards((cards) => {
    const r = addCards(cards, texts, deck, new Date(), voice);
    result = { added: r.added.length, repeats: r.repeats };
    return r.cards;
  });
  return result;
}

export async function deleteOwnCards(ids: string[]): Promise<void> {
  const gone = new Set(ids);
  await changeOwnCards((cards) => cards.filter((c) => !gone.has(c.id)));
}

/** Puts deleted cards back, newer than the note that they were deleted. */
export async function bringBack(cards: OwnCard[]): Promise<void> {
  const back = touchCards(cards);
  await changeOwnCards((now) => [...now, ...back]);
}

export async function gradeOwnCard(id: string, grade: CardGrade, retention?: number): Promise<void> {
  const { due, fresh } = todaysCards(own.cards);
  const waiting = [...due, ...fresh].some((c) => c.id === id);
  await changeOwnCards((cards) => gradeCard(cards, id, grade, new Date(), retention));
  if (waiting && grade !== 'again') await recordActivity('correct');
}
