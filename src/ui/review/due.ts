import { indexQuestions } from '../../core/mistakes.ts';
import { dueCards, examBoost, reviewedToday, todayQueue, type ExamFocus } from '../../core/srs.ts';
import { activeCourses, app } from '../../core/state.svelte.ts';

/** Today's reviews, up to the daily limit; the course with the nearest exam comes first. */
export function reviewsToday(now: Date, focus: ExamFocus[]): ReturnType<typeof todayQueue> {
  const active = activeCourses();
  const indexes = new Map(active.map((course) => [course.id, indexQuestions(course)]));
  const due = dueCards(active, app.mastery, (courseId, qid) => indexes.get(courseId)?.has(qid) === true, now, focus, (courseId, qid) => indexes.get(courseId)?.get(qid)?.question.variantGroup);
  return todayQueue(due, reviewedToday(app.mastery, now), app.settings.dailyReviewLimit, examBoost(due, focus));
}
