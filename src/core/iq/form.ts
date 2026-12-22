import { makeRng, pick } from './rng.ts';
import { estimateTest, pCorrect, type PartAnswers } from './score.ts';
import type { BankItem, IqPart, IrtParams, ItemType } from './types.ts';

export type FormPart = Exclude<IqPart, 'memory'>;

/** How many puzzles of each kind a part has. The first kind is the one its practice puzzle shows. */
export type FormCounts = Partial<Record<FormPart, Partial<Record<ItemType, number>>>>;

export interface PartForm {
  practice: string;
  /** The puzzles shown so far, the one due now included. */
  items: string[];
  /** The kind of puzzle for each place. Missing in tests from before puzzles were picked one by one. */
  kinds?: ItemType[];
}

export interface Form {
  /** Only the parts the test has. */
  parts: Record<FormPart, PartForm>;
}

/** The kinds take turns, so nobody sits through five of the same in a row. */
function takeTurns(counts: Partial<Record<ItemType, number>>): ItemType[] {
  const left = Object.entries(counts).map(([type, n]) => ({ type: type as ItemType, n }));
  const out: ItemType[] = [];
  while (left.some((k) => k.n > 0)) {
    for (const k of left) {
      if (k.n > 0) {
        out.push(k.type);
        k.n--;
      }
    }
  }
  return out;
}

export function emptyForm(bank: BankItem[], lang: 'en' | 'de', counts: FormCounts): Form {
  const parts = {} as Form['parts'];
  for (const part of Object.keys(counts) as FormPart[]) {
    const practice = bank.find((i) => i.part === part && i.practice && (!i.lang || i.lang === lang));
    if (!practice) throw new Error(`no practice puzzle for ${part}`);
    parts[part] = { practice: practice.id, items: [], kinds: takeTurns(counts[part]!) };
  }
  return { parts };
}

/** How much an answer to this puzzle would tell about someone at this level. */
export function information(theta: number, irt: IrtParams): number {
  const p = pCorrect(theta, irt);
  const known = (p - irt.c) / (1 - irt.c);
  return (irt.a * irt.a * known * known * (1 - p)) / p;
}

/** A part opens a little below the level the answers so far point to. */
const WARM_UP = 0.6;
/** Puzzles shown on this device before are only worth it when little else fits. */
const SEEN_WORTH = 0.3;
/** Two puzzles built on the same rules in one test tell less than two different ones. */
const SAME_RULES_WORTH = 0.6;
/** One of the best few is picked, so two people at the same level don't get the same test. */
const CHOICES = 5;

/**
 * Picks the next puzzle of a kind: one that tells the most at the level the answers so far point to.
 * The same answers in the same attempt always lead to the same puzzle.
 */
export function pickNext(
  bank: BankItem[],
  want: { type: ItemType; part: FormPart; lang: 'en' | 'de'; first: boolean; seed: string },
  answers: PartAnswers,
  used: ReadonlySet<string>,
  seen: ReadonlySet<string>
): string {
  const known = estimateTest({ ...answers, [want.part]: answers[want.part] ?? [] }).parts[want.part]!.theta;
  const level = known - (want.first ? WARM_UP : 0);
  const usedRules = new Set(bank.filter((i) => used.has(i.id)).map((i) => i.template));
  const pool = bank.filter((i) => i.type === want.type && !i.practice && !used.has(i.id) && (!i.lang || i.lang === want.lang));
  if (!pool.length) throw new Error(`no ${want.type} puzzle left`);
  const worth = (i: BankItem) => information(level, i.irt) * (seen.has(i.id) ? SEEN_WORTH : 1) * (usedRules.has(i.template) ? SAME_RULES_WORTH : 1);
  const best = pool
    .map((i) => ({ id: i.id, worth: worth(i) }))
    .sort((a, b) => b.worth - a.worth || (a.id < b.id ? -1 : 1))
    .slice(0, CHOICES);
  let seed = 0;
  for (const ch of `${want.seed}/${used.size}`) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  return pick(makeRng(seed), best).id;
}
