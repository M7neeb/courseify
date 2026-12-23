// What came in from school, in one list: what the app noticed itself, and what somebody wrote.

import { dayKey } from '../../core/activity.ts';
import type { ChangeKind, SchoolChange } from '../../core/school/news.ts';
import type { SchoolNews } from '../../core/school/types.ts';
import { schoolChangeList, schoolNews } from '../../core/schoolStore.svelte.ts';
import { subjectIn } from '../../core/subjects.ts';
import { dateText } from '../homework/days.ts';
import { allSubjects } from '../subjects/list.ts';
import { t } from '../../i18n/i18n.ts';

export interface Entry {
  id: string;
  /** The day it came in, and its place in the list. */
  day: string;
  order: string;
  icon: string;
  title: string;
  text: string;
  subject: string;
  /** Came in since the learner last looked, or not read yet at school. */
  fresh: boolean;
  letter?: SchoolNews;
  /** A mail: often a newsletter, so it stands behind the rest. */
  mail?: boolean;
  href?: string;
  /** Leads out of the app. */
  outside?: boolean;
}

const ICON: Record<ChangeKind, string> = { homework: 'homework', test: 'tests', moved: 'calendar', cancelled: 'close', changed: 'timetable', mark: 'grades', material: 'library', date: 'calendar' };
/** What is about a day opens that day; the rest opens where it is. */
const DAYS: readonly ChangeKind[] = ['homework', 'test', 'moved', 'cancelled', 'changed', 'date'];

function fromChange(c: SchoolChange, seen: string): Entry {
  // Moodle has the name of the room, "ET GET22 Kaya".
  const subject = (c.subject && subjectIn(c.subject, allSubjects())) || c.subject;
  const day = c.day ? dateText(c.day) : '';
  const inDay = DAYS.includes(c.kind) && !!c.day;
  const text = {
    homework: [c.text, t('feed.until', { day })],
    test: [c.text, day],
    moved: [c.text, t('feed.fromTo', { from: c.from ? dateText(c.from) : '', to: day })],
    cancelled: [[day, c.time].filter(Boolean).join(', '), c.text],
    changed: [[day, c.time].filter(Boolean).join(', '), c.text],
    mark: [c.text],
    material: [c.text],
    date: [[day, c.time].filter(Boolean).join(', ')]
  }[c.kind].filter(Boolean).join('. ');
  return {
    id: c.id,
    day: dayKey(new Date(c.at)),
    order: c.at,
    icon: ICON[c.kind],
    title: c.kind === 'date' ? c.text : t(c.kind === 'material' && c.n === 1 ? 'feed.materialOne' : `feed.${c.kind}`, { subject: subject || t('feed.noSubject'), n: c.n ?? 1 }),
    text,
    subject,
    fresh: c.at > seen,
    ...(inDay ? { href: `#/calendar/${c.day}` } : c.link ? { href: c.link, outside: true } : {})
  };
}

const fromLetter = (n: SchoolNews): Entry => ({ id: n.id, day: n.day, order: `${n.day}T12:00:00`, icon: n.kind === 'message' ? 'mail' : n.kind === 'notice' ? 'bell' : 'article', title: n.title, text: n.from ?? '', subject: '', fresh: !!n.unread, letter: n, ...(n.id.startsWith('iserv-m') ? { mail: true } : {}) });

/** Newest first. `seen`: when the learner last looked. */
export const schoolFeed = (seen: string): Entry[] => [...schoolChangeList().map((c) => fromChange(c, seen)), ...schoolNews().map(fromLetter)].sort((a, b) => b.order.localeCompare(a.order));

export interface FeedDay {
  day: string;
  entries: Entry[];
  /** Gathered under one line. */
  mails: Entry[];
}

/** Day by day: what the app noticed, then what was written. More than one mail a day goes under one line. */
export function feedDays(entries: readonly Entry[]): FeedDay[] {
  const out: FeedDay[] = [];
  for (const e of entries) {
    const last = out.at(-1);
    if (last?.day === e.day) last.entries.push(e);
    else out.push({ day: e.day, entries: [e], mails: [] });
  }
  const place = (e: Entry) => (e.mail ? 2 : e.letter ? 1 : 0);
  return out.map((d) => {
    const mails = d.entries.filter((e) => e.mail);
    const fold = mails.length > 1 && mails.length < d.entries.length;
    return { day: d.day, entries: d.entries.filter((e) => !fold || !e.mail).sort((a, b) => place(a) - place(b)), mails: fold ? mails : [] };
  });
}
