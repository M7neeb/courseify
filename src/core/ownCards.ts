// Flashcards the learner writes themselves: named decks, spaced with the same scheduler as the
// questions, a small portion of new cards a day. Pure logic; ownCardsStore keeps them.

import { faceKey, isPlain, isWhole, readPictures } from './cardPictures.ts';
import { editDistance } from './grade.ts';
import { plainText } from './search.ts';
import { deckToText } from './cards.ts';
import { dayKey } from './activity.ts';
import { isCardDue, scheduleCard } from './srs.ts';
import type { OwnCard, ReviewCard } from './types.ts';

export type { OwnCard } from './types.ts';

/** New cards offered per day, over all decks, so a pasted list of 300 does not land in one evening. */
export const NEW_PER_DAY = 20;

export type CardGrade = 'again' | 'hard' | 'good';

export interface CardText extends Pick<OwnCard, 'picture' | 'backPicture' | 'covers' | 'oneWay'> {
  front: string;
  back: string;
}

const small = (s: string) => s.trim().toLocaleLowerCase();
const key = (card: CardText) => `${faceKey(card, 'front', small)}\n${faceKey(card, 'back', small)}`;

/** Time first, then the place in the list, so ids sort in the order the cards were written. */
function newId(now: Date, index: number): string {
  return `${now.getTime().toString(36)}-${index.toString(36).padStart(3, '0')}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Adds cards to a deck. Cards with an empty side are left out, exact repeats in the deck are counted. */
export function addCards(cards: readonly OwnCard[], list: readonly CardText[], deck: string, now: Date = new Date(), voice?: string): { cards: OwnCard[]; added: OwnCard[]; repeats: number } {
  const name = deck.trim();
  const known = new Set(cards.filter((c) => c.deck === name).map(key));
  const added: OwnCard[] = [];
  let repeats = 0;
  const at = now.toISOString();
  for (const item of list) {
    const front = item.front.trim();
    const back = item.back.trim();
    if (!isWhole(item)) continue;
    if (known.has(key(item))) {
      repeats += 1;
      continue;
    }
    known.add(key(item));
    added.push({ id: newId(now, added.length), front, back, deck: name, createdAt: at, changedAt: at, ...readPictures(item), ...(voice ? { voice } : {}), ...(item.oneWay ? { oneWay: true } : {}) });
  }
  return { cards: [...cards, ...added], added, repeats };
}

export function editCard(cards: OwnCard[], id: string, text: CardText & { deck: string }, now: Date = new Date()): OwnCard[] {
  const front = text.front.trim();
  const back = text.back.trim();
  const deck = text.deck.trim();
  if (!deck || !isWhole(text)) return cards;
  return cards.map((c) => {
    if (c.id !== id) return c;
    const { picture: _, backPicture: __, covers: ___, ...rest } = c;
    return { ...rest, front, back, deck, ...readPictures(text), changedAt: now.toISOString() };
  });
}

export function renameDeck(cards: OwnCard[], from: string, to: string, now: Date = new Date()): OwnCard[] {
  const name = to.trim();
  if (!name || name === from) return cards;
  return cards.map((c) => (c.deck === from ? { ...c, deck: name, changedAt: now.toISOString() } : c));
}

/** Which language each side of a deck is spoken in; '' for none. */
export function setVoices(cards: OwnCard[], deck: string, voice: string, backVoice: string, now: Date = new Date()): OwnCard[] {
  return cards.map((c) => {
    if (c.deck !== deck) return c;
    const { voice: _, backVoice: __, ...rest } = c;
    return { ...rest, changedAt: now.toISOString(), ...(voice ? { voice } : {}), ...(backVoice ? { backVoice } : {}) };
  });
}

/** Marks cards as changed now, so they win over an older deletion on another device. */
export function touchCards(cards: readonly OwnCard[], now: Date = new Date()): OwnCard[] {
  return cards.map((c) => ({ ...c, changedAt: now.toISOString() }));
}

/** Records how well a card was known. The day's first answer decides, as with questions. */
export function gradeCard(cards: OwnCard[], id: string, grade: CardGrade, now: Date = new Date(), retention?: number): OwnCard[] {
  return cards.map((c) => {
    if (c.id !== id) return c;
    const answer = { correct: grade !== 'again', usedHint: false, ...(grade === 'hard' ? { confidence: 'unsure' as const } : {}) };
    return { ...c, startedAt: c.startedAt ?? now.toISOString(), review: scheduleCard(c.review, c.id, '', answer, now, retention) };
  });
}

export interface TodaysCards {
  /** Seen before and due again. */
  due: OwnCard[];
  /** Never seen, within today's portion. */
  fresh: OwnCard[];
  /** New cards kept for the next days. */
  waiting: number;
}

const byId = (a: OwnCard, b: OwnCard) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function todaysCards(cards: readonly OwnCard[], now: Date = new Date(), deck?: string): TodaysCards {
  const today = dayKey(now);
  const started = cards.filter((c) => c.startedAt && dayKey(new Date(c.startedAt)) === today).length;
  const mine = deck === undefined ? [...cards] : cards.filter((c) => c.deck === deck);
  const unseen = mine.filter((c) => !c.review).sort(byId);
  const fresh = unseen.slice(0, Math.max(0, NEW_PER_DAY - started));
  const due = mine.filter((c) => isCardDue(c.review, now)).sort((a, b) => (a.review!.due < b.review!.due ? -1 : 1));
  return { due, fresh, waiting: unseen.length - fresh.length };
}

export interface DeckInfo {
  name: string;
  total: number;
  /** Its part of today's cards, so that the decks add up to what the day asks for. */
  ready: number;
}

export function deckList(cards: readonly OwnCard[], now: Date = new Date()): DeckInfo[] {
  const names = [...new Set(cards.map((c) => c.deck))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const { due, fresh } = todaysCards(cards, now);
  const count = (list: readonly OwnCard[], name: string) => list.filter((c) => c.deck === name).length;
  return names.map((name) => ({ name, total: count(cards, name), ready: count(due, name) + count(fresh, name) }));
}

/** From this many days on a card is remembered so well that it only comes back now and then. */
const FIRM_DAYS = 21;

/** How far the cards are: never seen, being learned, firm. */
export function cardLevels(cards: readonly OwnCard[]): { fresh: number; learning: number; firm: number } {
  const seen = cards.filter((c) => c.review);
  const firm = seen.filter((c) => c.review!.stability >= FIRM_DAYS).length;
  return { fresh: cards.length - seen.length, learning: seen.length - firm, firm };
}

/** A card's text as Markdown that keeps the line breaks the learner typed. */
export function cardMarkdown(text: string): string {
  return text.split(/(\$\$[\s\S]+?\$\$|```[\s\S]*?```)/).map((part, i) => (i % 2 ? part : part.replace(/(?<!\n)\n(?!\n)/g, '  \n'))).join('');
}

const words = (text: string) => plainText(text).normalize('NFC').replace(/(\d),(?=\d)/g, '$1.').toLocaleLowerCase().replace(/[^\p{L}\p{N}=+<>%.,-]+/gu, ' ').replace(/[.,]+(?=\s|$)/g, '').trim();

/**
 * Compares what the learner typed with the other side of a card. That side may list several answers
 * ("dog / hound", "dog, hound") or add a note in brackets. It only suggests how the card went.
 */
export function compareTyped(given: string, wanted: string): 'right' | 'close' | 'different' {
  const typed = words(given);
  if (!typed) return 'different';
  const whole = plainText(wanted);
  const answers = [whole, ...whole.split(/\s*[;/]\s*|,\s+/)].flatMap((a) => [a, a.replace(/\([^)]*\)/g, ' ')]).map(words).filter(Boolean);
  if (answers.includes(typed)) return 'right';
  const near = (a: string) => a.length >= 5 && !/\d/.test(a) && editDistance(typed, a) <= (a.length >= 12 ? 2 : 1);
  return answers.some(near) ? 'close' : 'different';
}

/** The cards as a text file that Anki, Quizlet and this app's own import read. */
export function cardsToText(cards: readonly OwnCard[]): string {
  return deckToText(cards.filter(isPlain).map((c) => ({ id: c.id, front: c.front, back: c.back, lessonId: '', lessonTitle: c.deck, moduleId: '' })));
}

// ---------- reading and merging ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function looksLikeReview(v: unknown): v is ReviewCard {
  return isObject(v) && isDate(v.due) && (['stability', 'difficulty', 'scheduledDays', 'reps', 'lapses', 'state'] as const).every((k) => Number.isFinite(v[k]));
}

export function readOwnCards(raw: unknown): OwnCard[] {
  const out = new Map<string, OwnCard>();
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!isObject(c) || typeof c.id !== 'string' || typeof c.front !== 'string' || typeof c.back !== 'string') continue;
    if (typeof c.deck !== 'string' || !isDate(c.createdAt) || !isDate(c.changedAt)) continue;
    out.set(c.id, {
      id: c.id,
      front: c.front,
      back: c.back,
      deck: c.deck,
      createdAt: c.createdAt,
      changedAt: c.changedAt,
      ...readPictures(c),
      ...(typeof c.voice === 'string' && c.voice ? { voice: c.voice } : {}),
      ...(typeof c.backVoice === 'string' && c.backVoice ? { backVoice: c.backVoice } : {}),
      ...(c.oneWay === true ? { oneWay: true } : {}),
      ...(isDate(c.startedAt) ? { startedAt: c.startedAt } : {}),
      ...(looksLikeReview(c.review) ? { review: c.review } : {})
    });
  }
  return [...out.values()].sort(byId);
}

/** Text and reviews are merged on their own: a card fixed on the phone and studied on the PC keeps both. */
export function mergeOwnCards(mine: readonly OwnCard[], theirs: readonly OwnCard[], tombstones: Record<string, string>): OwnCard[] {
  const out = new Map(mine.map((c) => [c.id, c]));
  for (const other of theirs) {
    const own = out.get(other.id);
    if (!own) {
      out.set(other.id, other);
      continue;
    }
    const text = other.changedAt > own.changedAt ? other : own;
    const review = (other.review?.lastReview ?? '') > (own.review?.lastReview ?? '') ? other.review : (own.review ?? other.review);
    const startedAt = [own.startedAt, other.startedAt].filter((s) => s !== undefined).sort()[0];
    out.set(own.id, {
      id: own.id,
      front: text.front,
      back: text.back,
      deck: text.deck,
      createdAt: own.createdAt,
      changedAt: text.changedAt,
      ...readPictures(text),
      ...(text.voice ? { voice: text.voice } : {}),
      ...(text.backVoice ? { backVoice: text.backVoice } : {}),
      ...(text.oneWay ? { oneWay: true } : {}),
      ...(startedAt ? { startedAt } : {}),
      ...(review ? { review } : {})
    });
  }
  return [...out.values()].filter((c) => (tombstones[`card:${c.id}`] ?? '') < c.changedAt).sort(byId);
}
