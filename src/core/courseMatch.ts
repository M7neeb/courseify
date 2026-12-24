// Which of the learner's courses a school subject means, when that is clear.

import { mainSubject, subjectKey } from './subjects.ts';
import type { Course } from './types.ts';

const words = (text: string): string[] => text.toLocaleLowerCase('de').normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];

/** The one course that shares the subject's name; null when none or several do. */
export function courseFor<T extends Pick<Course, 'title' | 'subject'>>(subject: string, courses: readonly T[]): T | null {
  const wanted = words(subject);
  if (wanted.length === 0) return null;
  const whole = wanted.join(' ');
  const pick = (fits: (c: T) => boolean) => {
    const found = courses.filter(fits);
    return found.length === 1 ? found[0]! : null;
  };
  const text = (c: T) => ` ${words(c.title).join(' ')} ${words(c.subject ?? '').join(' ')} `;
  return pick((c) => words(c.subject ?? '').join(' ') === whole || words(c.title).join(' ') === whole) ?? pick((c) => text(c).includes(` ${whole} `)) ?? pick((c) => mainSubject(c.subject ?? '') === mainSubject(subject));
}

/** Too common in the names of tests to say what one is about. */
const EMPTY = new Set(['klausur', 'klassenarbeit', 'arbeit', 'test', 'exam', 'vokabeltest', 'kapitel', 'thema', 'chapter', 'unit', 'topic', 'über', 'about', 'with', 'eine', 'einer']);

/** Courses that could help with a test, the best first: the same subject, or words of its topic in the course. */
export function coursesFor<T extends Pick<Course, 'title' | 'subject' | 'modules'>>(test: { subject: string; text: string }, courses: readonly T[]): T[] {
  const key = subjectKey(test.subject);
  const topic = words(test.text).filter((w) => w.length > 3 && !EMPTY.has(w));
  return courses
    .map((course) => {
      const inside = new Set(words([course.title, ...course.modules.map((m) => m.title)].join(' ')));
      const same = key !== '' && (mainSubject(course.subject ?? '') === mainSubject(key) || ` ${words(course.title).join(' ')} `.includes(` ${words(test.subject).join(' ')} `));
      const hits = topic.filter((w) => inside.has(w)).length;
      // "Functions" alone also stands in a programming course: in another subject most of the topic has to fit.
      return { course, score: same ? 2 + hits : hits * 2 > topic.length ? hits : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.course);
}
