// Learning a deck in one evening, for a vocabulary test: each card is first recognised, then written,
// then written once more or the other way round. A few are in play at a time, and one that went
// wrong comes back two cards later. Pure logic; the page keeps the state.

import { canTurn, faceKey, hasSide, type Side } from './cardPictures.ts';
import { editDistance } from './grade.ts';
import { compareTyped, type OwnCard } from './ownCards.ts';
import { plainText } from './search.ts';

export const STEPS = 3;
/** Cards in play at once. */
const ACTIVE = 6;

export type { Side };
export type Outcome = 'right' | 'close' | 'wrong';

export interface InPlay {
  id: string;
  /** Steps done, 0 to 2. */
  step: number;
  slips: number;
  /** The turn from which it may come again. */
  at: number;
}

export interface Learn {
  /** Asks both ways round. */
  both: boolean;
  /** Only some of the deck, picked on purpose: other cards do not join. */
  only?: boolean;
  turn: number;
  last: string;
  active: InPlay[];
  waiting: string[];
  done: { id: string; slips: number }[];
}

type Card = Pick<OwnCard, 'id' | 'front' | 'back' | 'picture' | 'backPicture' | 'covers' | 'oneWay'>;

const fill = (l: Learn): Learn => {
  const free = Math.max(0, ACTIVE - l.active.length);
  if (free === 0 || l.waiting.length === 0) return l;
  // New ones wait for their turn behind those already in play.
  return { ...l, active: [...l.active, ...l.waiting.slice(0, free).map((id, i) => ({ id, step: 0, slips: 0, at: l.turn + i }))], waiting: l.waiting.slice(free) };
};

export const startLearn = (ids: readonly string[], both: boolean, only = false): Learn => fill({ both, ...(only ? { only } : {}), turn: 0, last: '', active: [], waiting: [...ids], done: [] });

/** The card whose turn it is: the one waiting longest, never the same twice while there is another. */
export function nextCard(l: Learn): InPlay | null {
  const others = l.active.filter((c) => c.id !== l.last);
  const list = others.length > 0 ? others : l.active;
  return [...list].sort((a, b) => a.at - b.at)[0] ?? null;
}

export function answered(l: Learn, id: string, outcome: Outcome): Learn {
  const card = l.active.find((c) => c.id === id);
  if (!card) return l;
  const turn = l.turn + 1;
  const base = { ...l, turn, last: id };
  if (outcome === 'right' && card.step + 1 >= STEPS) return fill({ ...base, active: l.active.filter((c) => c.id !== id), done: [...l.done, { id, slips: card.slips }] });
  const now: InPlay =
    outcome === 'right'
      ? { ...card, step: card.step + 1, at: turn + 2 + card.step }
      : outcome === 'close'
        ? { ...card, at: turn + 2 }
        : { ...card, step: Math.max(0, card.step - 1), slips: card.slips + 1, at: turn + 2 };
  return { ...base, active: l.active.map((c) => (c.id === id ? now : c)) };
}

/** Steps done of all there are, for the bar. */
export function learnProgress(l: Learn): { done: number; total: number; share: number } {
  const total = l.done.length + l.active.length + l.waiting.length;
  const steps = l.done.length * STEPS + l.active.reduce((s, c) => s + c.step, 0);
  return { done: l.done.length, total, share: total ? steps / (total * STEPS) : 0 };
}

/** Kept text, read again: cards that are gone fall out, new ones wait at the end. Null when it is too old or broken. */
export function readLearn(raw: string | null, ids: readonly string[], now: Date = new Date()): Learn | null {
  try {
    const kept = JSON.parse(raw ?? 'null') as { on?: unknown; learn?: Partial<Learn> } | null;
    const l = kept?.learn;
    if (!l || typeof kept.on !== 'number' || now.getTime() - kept.on > 3 * 86_400_000 || !Array.isArray(l.active) || !Array.isArray(l.waiting) || !Array.isArray(l.done)) return null;
    const there = new Set(ids);
    const seen = new Set<string>();
    const mine = (id: unknown): id is string => typeof id === 'string' && there.has(id) && !seen.has(id) && !!seen.add(id);
    const num = (v: unknown, most: number) => (Number.isInteger(v) ? Math.min(most, Math.max(0, v as number)) : 0);
    const active = l.active.filter((c) => mine(c?.id)).map((c) => ({ id: c.id, step: num(c.step, STEPS - 1), slips: num(c.slips, 999), at: num(c.at, 1e6) }));
    const done = l.done.filter((c) => mine(c?.id)).map((c) => ({ id: c.id, slips: num(c.slips, 999) }));
    const waiting = l.waiting.filter(mine);
    if (active.length + done.length + waiting.length === 0) return null;
    return fill({ both: l.both === true, ...(l.only ? { only: true } : {}), turn: num(l.turn, 1e6), last: typeof l.last === 'string' ? l.last : '', active, done, waiting: l.only ? waiting : [...waiting, ...ids.filter((id) => !seen.has(id))] });
  } catch {
    return null;
  }
}
export const keepLearn = (learn: Learn, now: Date = new Date()): string => JSON.stringify({ on: now.getTime(), learn });

// ---------- one question ----------

/** Short enough to be written from memory, letter by letter. */
export function canWrite(text: string): boolean {
  const s = plainText(text).trim();
  return !/[\n$`]/.test(text.trim()) && !text.includes('![') && s.length > 0 && s.length <= 48 && s.split(/\s+/).length <= 7;
}

export interface Question {
  /** The side that is shown; the other one is wanted. */
  shows: Side;
  how: 'pick' | 'type' | 'self';
  options?: string[];
}

const flat = (s: string) => plainText(s).trim().toLocaleLowerCase();

/** Three wrong answers that could be right: as long, with the same beginning, of the same kind. */
export function decoys(card: Card, deck: readonly Card[], side: Side): string[] {
  const right = flat(card[side]);
  const size = right.split(/\s+/).length;
  const like = (x: string) => {
    const s = flat(x);
    let n = 0;
    if (s.split(/\s+/)[0] === right.split(/\s+/)[0]) n += 2;
    if (s[0] === right[0]) n += 1;
    if (s.slice(-2) === right.slice(-2)) n += 1;
    return n - Math.abs(s.split(/\s+/).length - size) - Math.abs(s.length - right.length) / 8;
  };
  const seen = new Set([right]);
  const list = deck.filter((c) => {
    const s = flat(c[side]);
    // Another card with the same question has a right answer too.
    if (c.id === card.id || !s || seen.has(s) || faceKey(c, side === 'back' ? 'front' : 'back', flat) === faceKey(card, side === 'back' ? 'front' : 'back', flat)) return false;
    seen.add(s);
    return true;
  });
  return list.sort((a, b) => like(b[side]) - like(a[side])).slice(0, 3).map((c) => c[side]);
}

export function questionFor(card: Card, step: number, both: boolean, deck: readonly Card[], random: () => number = Math.random): Question {
  if (step === 0) {
    // An answer that is only a picture is not one of four to choose from.
    const wrong = flat(card.back) ? decoys(card, deck, 'back') : [];
    if (wrong.length < 2) return { shows: 'front', how: canWrite(card.back) ? 'type' : 'self' };
    const options = [...wrong, card.back];
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [options[i], options[j]] = [options[j]!, options[i]!];
    }
    return { shows: 'front', how: 'pick', options };
  }
  const shows: Side = step === 2 && both && canTurn(card) ? 'back' : 'front';
  return { shows, how: canWrite(card[shows === 'front' ? 'back' : 'front']) ? 'type' : 'self' };
}

export const outcomeOf = (given: string, wanted: string): Outcome => ({ right: 'right', close: 'close', different: 'wrong' } as const)[compareTyped(given, wanted)];

// ---------- letter by letter ----------

export interface Letters {
  text: string;
  /** Written as it should be. */
  ok: boolean;
}

/** The right answer with the letters that were missing or wrong marked. Of several answers the nearest one. */
export function letters(given: string, wanted: string): Letters[] {
  const typed = given.trim();
  const whole = plainText(wanted).trim();
  const answers = [whole, ...whole.split(/\s*[;/]\s*|,\s+/)].flatMap((a) => [a, a.replace(/\s*\([^)]*\)\s*/g, ' ').trim()]).filter(Boolean);
  const low = (s: string) => s.toLocaleLowerCase();
  const best = answers.map((a) => ({ a, d: editDistance(low(typed), low(a)) })).sort((x, y) => x.d - y.d || y.a.length - x.a.length)[0]!.a;
  const [x, y] = [[...low(typed)], [...low(best)]];
  const shown = [...best];
  // Lower case can change the length of a word (İ); then letters no longer line up.
  if (shown.length !== y.length) return [{ text: best, ok: false }];
  const table = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) table[i]![j] = x[i] === y[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const out: Letters[] = [];
  const put = (c: string, ok: boolean) => {
    const last = out.at(-1);
    if (last && last.ok === ok) last.text += c;
    else out.push({ text: c, ok });
  };
  let [i, j] = [0, 0];
  while (j < y.length) {
    if (i < x.length && x[i] === y[j]) put(shown[j]!, true), i++, j++;
    else if (i < x.length && table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else put(shown[j]!, false), j++;
  }
  // With hardly a letter in common, marking single ones says nothing.
  const same = out.filter((p) => p.ok).reduce((n, p) => n + p.text.length, 0);
  return same * 2 < y.length ? [{ text: best, ok: false }] : out;
}

/** Letters the wanted answers have and a plain keyboard does not. Another script has a keyboard of its own. */
export function specialLetters(texts: readonly string[], most = 12): string[] {
  const count = new Map<string, number>();
  // One umlaut in the list, and the others are on the same keyboard.
  if (/[äöüß]/i.test(texts.join(' '))) for (const c of 'äöüß') count.set(c, 1);
  for (const c of texts.join(' ').toLocaleLowerCase()) if (/\p{Script=Latin}/u.test(c) && !/[a-z]/.test(c)) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, most).map(([c]) => c).sort((a, b) => a.localeCompare(b));
}

// ---------- a test on the deck ----------

export type Direction = Side | 'mixed';
export interface TestItem {
  id: string;
  shows: Side;
}

/** Can stand in a written test: a word or a picture is shown, and the answer is short enough to write. */
export const canTest = (card: Card, shows: Side): boolean =>
  canWrite(card[shows === 'front' ? 'back' : 'front']) && hasSide(card, shows) && (card[shows].trim() === '' || canWrite(card[shows]) || (shows === 'front' && card.oneWay === true)) && (shows === 'front' || canTurn(card));

export function buildDeckTest(cards: readonly Card[], size: number, direction: Direction, random: () => number = Math.random): TestItem[] {
  const list = cards.filter((c) => (direction === 'mixed' ? canTest(c, 'front') || canTest(c, 'back') : canTest(c, direction)));
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list.slice(0, size).map((c, i) => ({ id: c.id, shows: direction !== 'mixed' ? direction : !canTest(c, 'back') || (canTest(c, 'front') && i % 2 === 0) ? 'front' : 'back' }));
}

export const POINTS: Record<Outcome, number> = { right: 1, close: 0.5, wrong: 0 };
export const testPoints = (all: readonly Outcome[]): { points: number; total: number; percent: number } => {
  const points = all.reduce((s, o) => s + POINTS[o], 0);
  return { points, total: all.length, percent: all.length ? Math.round((points / all.length) * 100) : 0 };
};
