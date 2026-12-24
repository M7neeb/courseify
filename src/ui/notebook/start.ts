// New notebook pages, and what they can start with.

import { newBlock, newPage, type NoteBlock, type NotePage } from '../../core/pages.ts';
import { changePages } from '../../core/pagesStore.svelte.ts';
import { courseSheet } from '../../core/sheet.ts';
import { plainText } from '../../core/search.ts';
import { app, courseSettings, getCourse, stillHere } from '../../core/state.svelte.ts';
import { subjectKey } from '../../core/subjects.ts';
import { byDate, type SubjectNote } from '../../core/subjectNotes.ts';
import type { Lang } from '../../core/localize.ts';
import type { Task } from '../../core/types.ts';
import { dateText } from '../homework/days.ts';
import { t } from '../../i18n/i18n.ts';

export const pageHref = (p: Pick<NotePage, 'id' | 'subject'>): string => `#/notebook/${encodeURIComponent(subjectKey(p.subject))}/${encodeURIComponent(p.id)}`;
export const bookHref = (subject: string): string => `#/notebook/${encodeURIComponent(subjectKey(subject))}`;

export async function startPage(subject: string, more: Partial<Pick<NotePage, 'title' | 'test' | 'blocks'>> = {}): Promise<void> {
  const page = newPage({ subject, ...more });
  const here = stillHere();
  await changePages((all) => [...all, page]);
  if (here()) location.hash = pageHref(page);
}

/** A summary to finish: a heading for each topic, and what the course calls its key points. */
export function summaryBlocks(task: Task): NoteBlock[] {
  const course = task.study ? getCourse(task.study.courseId) : undefined;
  if (course) {
    const lang = courseSettings(course.id).explanationLanguage as Lang;
    return task.study!.moduleIds.flatMap((id) => courseSheet(course, lang, id).units).flatMap((unit) => [
      newBlock('h', unit.title),
      ...unit.lessons.flatMap((lesson) => [
        // A question or the start of a list is no point to keep.
        ...lesson.points.map(plainText).filter((p) => !/\?$|:\s*\d+\.?$/.test(p)).map((p) => newBlock('li', p)),
        ...lesson.formulas.map((f) => newBlock('formula', f.replace(/^\$+|\$+$|\*\*/g, '').replace(/[.,;]\s*$/, '').trim()))
      ])
    ]);
  }
  const topics = (task.topics ?? []).map((x) => x.name);
  return (topics.length > 0 ? topics : [task.text || task.subject]).flatMap((name) => [newBlock('h', name), newBlock('p')]);
}

export const startSummary = (task: Task): Promise<void> => startPage(task.subject || task.text, { title: t('pages.summaryTitle', { test: task.text || task.subject }), test: task.id, blocks: summaryBlocks(task) });

/** Short notes from school, the oldest first, as a list. */
export const noteBlocks = (notes: readonly SubjectNote[]): NoteBlock[] =>
  byDate(notes).reverse().flatMap((n) => [...(n.text.trim() ? [newBlock('li', `${dateText(n.date)}: ${n.text.replace(/\n+/g, ' ')}`)] : []), ...(n.photos ?? []).map((photo) => newBlock('photo', '', new Date(), { photo }))]);

/** "today", "yesterday", or the date it was last written on. */
export function writtenOn(p: Pick<NotePage, 'changedAt'>, today: string): string {
  const d = new Date(p.changedAt);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (day === today) return t('pages.today');
  return d.toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
}
