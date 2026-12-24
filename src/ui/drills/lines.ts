import { localDecimals, type Line } from '../../core/drills.ts';
import { renderMarkdown, renderTex } from '../../core/markdown.ts';
import { tIn } from '../../i18n/i18n.ts';

/** One line of a problem or its solution in a language, with decimals the way that language writes them. */
export function lineHtml(line: Line, lang: string): string {
  if ('tex' in line) return renderTex(localDecimals(line.tex, lang, true), true);
  if ('mono' in line) return '';
  const vars = Object.fromEntries(Object.entries(line.v ?? {}).map(([key, v]) => [key, localDecimals(String(v), lang)]));
  return renderMarkdown(tIn(lang, line.k, vars));
}
