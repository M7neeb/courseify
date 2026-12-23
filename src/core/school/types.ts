// What comes from a school's own app, in one shape whichever app it was.

import type { SchoolChange } from './news.ts';

export type SchoolApp = 'untis' | 'moodle' | 'iserv' | 'link';

export interface SchoolLesson {
  day: string;
  start: string;
  end: string;
  subject: string;
  room: string;
  /** The school's own short form, "ET". */
  short?: string;
  teacher?: string;
  state?: 'cancelled' | 'changed';
  note?: string;
}

export interface SchoolTask {
  /** The same each time it is fetched. */
  id: string;
  kind: 'homework' | 'test';
  subject: string;
  text: string;
  due: string;
  done?: boolean;
  /** More about it: the task itself, or time and room of a test. */
  detail?: string;
  /** Where it is in the school's app. */
  link?: string;
  /** A test that is back, as the school wrote it. */
  mark?: string;
}

export interface SchoolEvent {
  id: string;
  title: string;
  day: string;
  /** The last day, when it goes on for longer. */
  end?: string;
  start?: string;
  endTime?: string;
  note?: string;
  /** No school. */
  free?: boolean;
}

/** Something the school or a teacher wrote: the day's news, a message, a mail, a notice. */
export interface SchoolNews {
  id: string;
  kind: 'news' | 'message' | 'notice';
  title: string;
  text: string;
  day: string;
  from?: string;
  link?: string;
  unread?: boolean;
}

export interface CourseItem {
  name: string;
  kind: 'file' | 'link' | 'task' | 'page';
  link: string;
  section?: string;
  done?: boolean;
  /** What came back for it, as the school shows it. */
  mark?: string;
}

/** A course room in Moodle, with what is in it. */
export interface SchoolCourse {
  id: string;
  name: string;
  link: string;
  mark?: string;
  items: CourseItem[];
}

export interface SchoolAbsence {
  id: string;
  day: string;
  end?: string;
  start: string;
  endTime: string;
  reason: string;
  excused: boolean;
}

/** One thing that was asked for and what became of it, so that nothing goes missing without a word. */
export interface SchoolPart {
  part: string;
  /** Read; not there for this account; or there, but not in a form this app knows. */
  state: 'ok' | 'off' | 'odd';
  n: number;
  /** What the answer was built like, or why there was none. Names of fields and codes only, never what is in them. */
  shape?: string;
}

export interface SchoolData {
  lessons: SchoolLesson[];
  tasks: SchoolTask[];
  events: SchoolEvent[];
  courses?: SchoolCourse[];
  /** The rest stays on the device that fetched it (see share.ts). */
  news?: SchoolNews[];
  absences?: SchoolAbsence[];
  parts?: SchoolPart[];
  /** What was different each time it was asked, newest first. */
  changes?: SchoolChange[];
}

export const noData = (): SchoolData => ({ lessons: [], tasks: [], events: [] });

/** Why nothing came back. The texts are `school.error.<code>`. */
export type SchoolProblem = 'login' | 'address' | 'unreachable' | 'two_factor' | 'format' | 'relay';

export class SchoolError extends Error {
  readonly code: SchoolProblem;
  constructor(code: SchoolProblem) {
    super(code);
    this.code = code;
  }
}
