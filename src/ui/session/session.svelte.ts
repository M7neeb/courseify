// The running study session. Only on this device, like the timer.

import { dayKey } from '../../core/activity.ts';
import { examFocus } from '../../core/goals.ts';
import { homeworkMinutes } from '../../core/homeworkPlan.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { todaysCards } from '../../core/ownCards.ts';
import { own } from '../../core/ownCardsStore.svelte.ts';
import { newSession, openItems, orderItems, readSession, type Session, type SessionItem } from '../../core/session.ts';
import { activeCourses, app } from '../../core/state.svelte.ts';
import type { PlanStep } from '../../core/testPlan.ts';
import type { Task } from '../../core/types.ts';
import { t } from '../../i18n/i18n.ts';
import { dayInfo, plannedName } from '../calendar/day.ts';
import { allPlans, subjectHard, topicsOf, type Planned } from '../homework/plan.ts';
import { reviewsToday } from '../review/due.ts';

const KEY = 'courseify.session';

export const session = $state({ now: null as Session | null });

export function loadSession(today: string): void {
  try {
    session.now = readSession(JSON.parse(localStorage.getItem(KEY) ?? 'null'), today);
  } catch {
    session.now = null;
  }
}

export function saveSession(next: Session | null): void {
  session.now = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: it lasts until the page is closed.
  }
}

export type Work =
  | { kind: 'homework'; task: Task }
  | { kind: 'study'; planned: Planned; step: PlanStep }
  | { kind: 'review'; n: number }
  | { kind: 'cards'; n: number };

const stepKey = (step: PlanStep) => step.kind + ('lessonId' in step ? `:${step.lessonId}` : 'topicId' in step ? `:${step.topicId}` : '');
const REVIEW_MINUTES = 0.6;
const CARD_MINUTES = 0.3;
const atLeast = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** Everything today holds, by key. Study steps stay in it when they are done, so they can be told from what is gone. */
export function workToday(today: string, now: number): Map<string, Work> {
  const plans = allPlans(homework.tasks, today);
  const info = dayInfo(today, today, plans);
  const work = new Map<string, Work>();
  for (const task of homework.tasks) if (info.toDo.includes(task.id)) work.set(`h:${task.id}`, { kind: 'homework', task });
  for (const { planned, steps } of info.study) for (const step of steps) work.set(`s:${planned.key}:${stepKey(step)}`, { kind: 'study', planned, step });
  const { due, fresh } = todaysCards(own.cards, new Date(now));
  if (due.length + fresh.length > 0) work.set('cards', { kind: 'cards', n: due.length + fresh.length });
  const reviews = reviewsToday(new Date(now), examFocus(activeCourses(), app.meta, today)).cards.length;
  if (reviews > 0) work.set('review', { kind: 'review', n: reviews });
  return work;
}

export const isOpen = (work: Map<string, Work>, key: string): boolean => {
  const x = work.get(key);
  return !!x && !(x.kind === 'study' && x.step.done);
};

/** Done, and not just gone from the plan. */
export function isDone(work: Map<string, Work>, key: string, today: string): boolean {
  const x = work.get(key);
  if (x) return x.kind === 'study' && x.step.done;
  if (key === 'cards' || key === 'review') return true;
  if (key.startsWith('h:')) return !!homework.tasks.find((y) => `h:${y.id}` === key)?.done;
  // A topic that left today's list because it was studied.
  const test = homework.tasks.find((y) => key.startsWith(`s:${y.id}:topic:`));
  const topic = test ? key.slice(`s:${test.id}:topic:`.length) : '';
  return !!test?.log?.some((l) => l.topic === topic && dayKey(new Date(l.at)) === today);
}

function itemOf(key: string, x: Work): SessionItem {
  if (x.kind === 'homework') return { key, kind: x.kind, title: x.task.text || x.task.subject, subject: x.task.subject, minutes: homeworkMinutes(x.task), hard: x.task.hard ?? 2, due: x.task.due };
  if (x.kind === 'cards') return { key, kind: x.kind, title: t('session.cards', { n: x.n }), subject: '', minutes: Math.min(15, atLeast(x.n * CARD_MINUTES)), hard: 1, due: '' };
  if (x.kind === 'review') return { key, kind: x.kind, title: t('session.review', { n: x.n }), subject: '', minutes: atLeast(x.n * REVIEW_MINUTES), hard: 1, due: '' };
  const { planned, step } = x;
  const subject = planned.task?.subject || planned.course?.subject || '';
  const topic = step.kind === 'topic' && planned.task ? topicsOf(planned.task).find((y) => y.id === step.topicId) : undefined;
  const title = 'title' in step ? step.title : t(step.kind === 'check' ? 'paper.title' : 'testplan.trial');
  return { key, kind: x.kind, title, subject, minutes: Math.max(5, step.minutes), hard: topic?.hard ?? subjectHard(subject), due: planned.due };
}

/** What there is to do today, in a good order. */
export const itemsToday = (work: Map<string, Work>): SessionItem[] => orderItems([...work].filter(([key]) => isOpen(work, key)).map(([key, x]) => itemOf(key, x)));

export const beginSession = (items: readonly SessionItem[], today: string): void => saveSession(newSession(items, today, Date.now()));

export const leftOf = (now: Session, work: Map<string, Work>): SessionItem[] => openItems(now, (key) => isOpen(work, key));

/** What it is for: "Test in Electronics on Tuesday" needs more than the topic's name. */
export const sessionNote = (x: Work): string =>
  x.kind === 'homework' ? t('homework.kind.homework') : x.kind === 'study' ? t('session.for', { test: plannedName(x.planned) }) : '';
