// "My notes": what the learner wrote and saved in all courses, in course order, for one page.

import type { Course, CourseProgress } from './types.ts';

export interface NoteEntry {
  lessonId: string;
  lesson: string;
  unit: string;
  note?: string;
  /** The learner's own "explain it simply" text. */
  explain?: string;
  saved: boolean;
}

export interface CourseNotes {
  courseId: string;
  title: string;
  entries: NoteEntry[];
}

export type NoteKind = 'all' | 'notes' | 'saved';

export function collectNotes(courses: Course[], progress: Record<string, CourseProgress>, titleOf: (c: Course) => string): CourseNotes[] {
  return courses.flatMap((course) => {
    const p = progress[course.id];
    if (!p) return [];
    const saved = new Set(p.bookmarks ?? []);
    const entries = course.modules.flatMap((m) =>
      m.lessons.flatMap((l): NoteEntry[] => {
        const note = p.notes?.[l.id]?.trim();
        const explain = p.reflections?.[l.id]?.explain?.trim();
        if (!note && !explain && !saved.has(l.id)) return [];
        return [{ lessonId: l.id, lesson: l.title, unit: m.title, saved: saved.has(l.id), ...(note ? { note } : {}), ...(explain ? { explain } : {}) }];
      })
    );
    return entries.length ? [{ courseId: course.id, title: titleOf(course), entries }] : [];
  });
}

/** Keeps the entries of one kind that hold every word of the query somewhere. */
export function filterNotes(groups: CourseNotes[], kind: NoteKind, query: string): CourseNotes[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return groups.flatMap((g) => {
    const entries = g.entries.filter((e) => {
      if (kind === 'saved' && !e.saved) return false;
      if (kind === 'notes' && !e.note && !e.explain) return false;
      const text = [g.title, e.unit, e.lesson, e.note, e.explain].join(' ').toLocaleLowerCase();
      return words.every((w) => text.includes(w));
    });
    return entries.length ? [{ ...g, entries }] : [];
  });
}

/** The notes as one text file. */
export function notesText(groups: CourseNotes[], savedLabel: string): string {
  return groups
    .map((g) =>
      [`# ${g.title}`, ...g.entries.map((e) => [`## ${e.lesson}${e.saved ? ` (${savedLabel})` : ''}`, e.note, e.explain].filter(Boolean).join('\n\n'))].join('\n\n')
    )
    .join('\n\n') + '\n';
}
