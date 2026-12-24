// All tools, and finding one by what somebody types.

import { ELECTRIC_TOOLS } from './electric.ts';
import { IT_TOOLS } from './it.ts';
import { MORE_IT } from './it2.ts';
import { MATHS_TOOLS } from './maths.ts';
import { MORE_MATHS } from './maths2.ts';
import type { Tool, ToolShelf } from './way.ts';

export const TOOLS: readonly Tool[] = [...MATHS_TOOLS, ...MORE_MATHS, ...IT_TOOLS, ...MORE_IT, ...ELECTRIC_TOOLS];
export const TOOL_SHELVES: readonly ToolShelf[] = ['maths', 'it', 'electric'];
export const toolById = (id: string): Tool | undefined => TOOLS.find((t) => t.id === id);

const fold = (s: string) => s.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
/** Tools that hold every word typed, those with it in their name first. */
export function searchTools(query: string, lang: 'de' | 'en'): Tool[] {
  const words = fold(query).split(/[\s-]+/).filter(Boolean);
  if (words.length === 0) return [];
  const has = (text: string) => words.every((w) => fold(text).includes(w));
  return TOOLS.filter((t) => has(`${t[lang]} ${t.about[lang]} ${t.words}`)).sort((a, b) => Number(has(b[lang])) - Number(has(a[lang])));
}

/** The tools a school subject can use. */
export const toolsOn = (shelf: string | null): readonly Tool[] => TOOLS.filter((t) => t.shelf === shelf);

export const startValues = (tool: Tool, lang: 'de' | 'en'): Record<string, string> => Object.fromEntries(tool.fields.map((f) => [f.id, lang === 'en' && f.id === 'f' ? 'A AND (B OR NOT C)' : f.start]));
