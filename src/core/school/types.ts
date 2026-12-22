// What comes from a school's own app, in one shape whichever app it was.

export type SchoolApp = 'untis' | 'moodle' | 'iserv' | 'link';

export interface SchoolLesson {
  day: string;
  start: string;
  end: string;
  subject: string;
  room: string;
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
}

export interface SchoolData {
  lessons: SchoolLesson[];
  tasks: SchoolTask[];
  events: SchoolEvent[];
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
