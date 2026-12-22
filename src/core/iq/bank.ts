import bankData from '../../assets/iq/bank.json' with { type: 'json' };
import type { BankItem, IqPart, ItemType } from './types.ts';

export const PART_TYPES: Record<IqPart, ItemType[]> = {
  reasoning: ['grid', 'odd', 'overlay', 'steps'],
  numbers: ['series', 'balance', 'numberGrid'],
  spatial: ['rotation', 'cubeNet', 'fold'],
  memory: ['digitForward', 'digitSpan', 'spatialSpan', 'letterNumber'],
  words: ['analogy', 'vocab']
};

export function loadBank(): BankItem[] {
  return bankData as unknown as BankItem[];
}

export function validateBank(items: BankItem[], opts: { requireReviewed: boolean }): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) problems.push(`duplicate id ${item.id}`);
    ids.add(item.id);
    if (!PART_TYPES[item.part]?.includes(item.type)) problems.push(`${item.id}: ${item.type} does not belong in ${item.part}`);
    if (!Array.isArray(item.options) || item.options.length < 4) problems.push(`${item.id}: too few options`);
    if (typeof item.key !== 'string' || !item.key) problems.push(`${item.id}: no answer key`);
    if (!item.template) problems.push(`${item.id}: no template`);
    if (item.part === 'words' && !item.lang) problems.push(`${item.id}: word puzzle without a language`);
    if (opts.requireReviewed && item.part === 'words' && !item.reviewed) problems.push(`${item.id}: not reviewed yet`);
  }
  return problems;
}
