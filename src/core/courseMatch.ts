// Which of the learner's courses a school subject means, when that is clear.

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
  return pick((c) => words(c.subject ?? '').join(' ') === whole || words(c.title).join(' ') === whole) ?? pick((c) => text(c).includes(` ${whole} `));
}
