import { pick } from './rng.ts';
import type { BankItem, IqPart, ItemType } from './types.ts';

export type FormPart = Exclude<IqPart, 'memory'>;

export type FormCounts = Partial<Record<FormPart, Partial<Record<ItemType, number>>>>;

export interface Form {
  /** Only the parts the test has. */
  parts: Record<FormPart, { practice: string; items: string[] }>;
}

export const FORM_COUNTS: Record<FormPart, Partial<Record<ItemType, number>>> = {
  reasoning: { grid: 8, odd: 3 },
  numbers: { series: 6, balance: 5 },
  spatial: { rotation: 6, cubeNet: 5 },
  words: { analogy: 6, vocab: 5 }
};

/**
 * Picks one puzzle from each difficulty band of each type, so every form runs from easy to hard,
 * and prefers puzzles this device hasn't shown before.
 */
export function pickForm(bank: BankItem[], lang: 'en' | 'de', seen: Set<string>, rng: () => number, counts: FormCounts = FORM_COUNTS): Form {
  const inLang = (i: BankItem) => i.part !== 'words' || i.lang === lang;
  const parts = {} as Form['parts'];
  for (const part of Object.keys(counts) as FormPart[]) {
    const pool = bank.filter((i) => i.part === part && inLang(i));
    const practice = pool.find((i) => i.practice);
    if (!practice) throw new Error(`no practice puzzle for ${part}`);
    const chosen: BankItem[] = [];
    for (const [type, n] of Object.entries(counts[part]!) as [ItemType, number][]) {
      const sorted = pool.filter((i) => i.type === type && !i.practice).sort((a, b) => a.irt.b - b.irt.b);
      if (sorted.length < n) throw new Error(`only ${sorted.length} ${type} puzzles for ${n} places`);
      for (let k = 0; k < n; k++) {
        const band = sorted.slice(Math.floor((k * sorted.length) / n), Math.floor(((k + 1) * sorted.length) / n));
        const fresh = band.filter((i) => !seen.has(i.id));
        chosen.push(pick(rng, fresh.length ? fresh : band));
      }
    }
    chosen.sort((a, b) => a.irt.b - b.irt.b);
    parts[part] = { practice: practice.id, items: chosen.map((i) => i.id) };
  }
  return { parts };
}
