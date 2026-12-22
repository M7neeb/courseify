// What is open right now, for the side chat: a question, a lesson, a unit or a school test.

import { lessonForAsk, testForAsk, type AskAbout } from '../../core/ask.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import type { Lang } from '../../core/localize.ts';
import { app, courseSettings, displayTitle, getCourse } from '../../core/state.svelte.ts';
import { ask, shown } from './ask.svelte.ts';

export function openPage(): AskAbout | null {
  const route = app.route;
  const picked = ask.picked?.();
  if (picked) return picked;
  if ((route.name === 'exercise' || route.name === 'challenge' || route.name === 'review') && shown.questions.length === 1) return shown.questions[0]!();
  if (route.name === 'homework' && route.plan) {
    const task = homework.tasks.find((x) => x.id === route.plan);
    return task ? { label: [task.subject, task.text].filter(Boolean).join(', '), text: testForAsk(task) } : null;
  }
  if (route.name !== 'player' && route.name !== 'unit' && route.name !== 'exercise') return null;
  const course = getCourse(route.courseId);
  if (!course) return null;
  const lang = courseSettings(course.id).explanationLanguage as Lang;
  const title = `Course: ${displayTitle(course)}`;
  if (route.name === 'unit') {
    const unit = course.modules.find((m) => m.id === route.moduleId);
    return unit ? { label: unit.title, text: [title, `Unit: ${unit.title}`, ...unit.lessons.map((l) => `- ${l.title}${l.goal ? `: ${l.goal}` : ''}`)].join('\n') } : null;
  }
  const id = route.name === 'player' ? (route.lessonId ?? app.progress[course.id]?.position?.lessonId) : route.skillId;
  const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === id);
  if (lesson) return { label: lesson.title, text: `${title}\nLesson: ${lesson.title}\n\n${lessonForAsk(lesson, lang)}` };
  return shown.questions.length === 1 ? shown.questions[0]!() : null;
}

/** Pages where help would spoil the result. */
export const noHelpHere = (): boolean => ask.exams > 0 || app.route.name === 'tests' || app.route.name === 'exam';
