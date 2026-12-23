// All tools, and finding one by what somebody types.

import { ELECTRIC_TOOLS } from './electric.ts';
import { IT_TOOLS } from './it.ts';
import { MATHS_TOOLS } from './maths.ts';
import type { Tool, ToolShelf } from './way.ts';

export const TOOLS: readonly Tool[] = [...MATHS_TOOLS, ...IT_TOOLS, ...ELECTRIC_TOOLS];
export const TOOL_SHELVES: readonly ToolShelf[] = ['maths', 'it', 'electric'];
export const toolById = (id: string): Tool | undefined => TOOLS.find((t) => t.id === id);

/** The tools a school subject can use. */
export const toolsOn = (shelf: string | null): readonly Tool[] => TOOLS.filter((t) => t.shelf === shelf);

export const startValues = (tool: Tool, lang: 'de' | 'en'): Record<string, string> => Object.fromEntries(tool.fields.map((f) => [f.id, lang === 'en' && f.id === 'f' ? 'A AND (B OR NOT C)' : f.start]));
