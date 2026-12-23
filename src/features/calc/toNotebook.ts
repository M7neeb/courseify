// A worked solution as a page in the subject's notebook.

import type { Tool, Way } from '../../core/calc/way.ts';
import { shelfOf } from '../../core/formulas/find.ts';
import { newBlock } from '../../core/pages.ts';
import { startPage } from '../../ui/notebook/start.ts';
import { allSubjects } from '../../ui/subjects/list.ts';
import { t } from '../../i18n/i18n.ts';

export function wayToNotebook(tool: Tool, way: Way, lang: 'de' | 'en'): Promise<void> {
  const subject = allSubjects().find((s) => shelfOf(s.name) === tool.shelf)?.name ?? t(`calc.subject.${tool.shelf}`);
  return startPage(subject, {
    title: tool[lang],
    blocks: [
      ...way.steps.flatMap((s) => [
        newBlock('p', s.say),
        ...(s.tex ?? []).map((x) => newBlock('formula', x)),
        ...(s.mono ?? []).map((x) => newBlock('p', x)),
        ...(s.table ? [newBlock('table', [s.table.head, ...s.table.rows].map((r) => r.join(' | ')).join('\n'))] : [])
      ]),
      newBlock('h', t('formulas.way.result')),
      ...(way.words ?? []).map((x) => newBlock('li', x)),
      ...way.result.map((x) => newBlock('formula', x))
    ]
  });
}
