// Spaced repetition for every question, using FSRS (the scheduler modern Anki uses). Each answered
// question gets a review card: how well it is remembered (stability), how hard it is (difficulty)
// and when it is due again. Right answers push the next review further out, wrong answers bring it
// back soon. Pure logic, no storage: the cards live inside the course's mastery record.

import { fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import { dayKey } from './activity.ts';
import type { Confidence, Course, CourseMastery, MistakeLogEntry, ReviewCard } from './types.ts';

/**
 * Successive relearning: a question has stuck once it was answered right, first time and without a
 * hint, on this many separate days. Until then it comes back within STICK_GAP_DAYS, however sure
 * the scheduler is, so the learner never decides alone that an idea is done.
 */
export const STICK_DAYS = 3;
export const STICK_GAP_DAYS = 7;

export interface SrsConfig {
  /** Share of cards the scheduler aims to have remembered on their due day. */
  retention: number;
  /** Reviews offered per day, so a break never turns into a pile of hundreds. */
  dailyLimit: number;
  /** A skill whose memory estimate drops below this gets a "Review soon" mark. */
  fadeBelow: number;
  /** A Mastered skill whose memory estimate drops below this shows as Proficient until reviewed. */
  decayBelow: number;
}

export const SRS: SrsConfig = {
  retention: 0.9,
  dailyLimit: 20,
  fadeBelow: 0.85,
  decayBelow: 0.7
};

// Day-sized steps only: lessons are not drilled again minutes later, they come back on later days.
// One scheduler per target retention (the learner can choose how much to remember).
const schedulers = new Map<number, ReturnType<typeof fsrs>>();
function schedulerFor(retention: number = SRS.retention) {
  const target = Math.min(0.97, Math.max(0.7, retention));
  let found = schedulers.get(target);
  if (!found) {
    found = fsrs(generatorParameters({ request_retention: target, enable_short_term: false, enable_fuzz: false }));
    schedulers.set(target, found);
  }
  return found;
}
const scheduler = schedulerFor();

/**
 * How an answer translates into a scheduler grade. Wrong is "Again". A right answer after a hint,
 * or one the learner marked as a guess or as unsure, is "Hard". A clean right answer is "Good".
 */
export function ratingFor(correct: boolean, usedHint: boolean, confidence?: Confidence): Grade {
  if (!correct) return Rating.Again;
  if (usedHint || confidence === 'guess' || confidence === 'unsure') return Rating.Hard;
  return Rating.Good;
}

function toCard(saved: ReviewCard | undefined, now: Date): Card {
  if (!saved) {
    return {
      due: now,
      stability: 0,
      difficulty: 0,
      elapsed_days: 0,
      scheduled_days: 0,
      reps: 0,
      lapses: 0,
      learning_steps: 0,
      state: State.New
    };
  }
  return {
    due: new Date(saved.due),
    stability: saved.stability,
    difficulty: saved.difficulty,
    elapsed_days: 0,
    scheduled_days: saved.scheduledDays,
    reps: saved.reps,
    lapses: saved.lapses,
    learning_steps: 0,
    state: saved.state as State,
    last_review: saved.lastReview ? new Date(saved.lastReview) : undefined
  };
}

function fromCard(card: Card, questionId: string, skillId: string, confidentMiss: boolean): ReviewCard {
  const out: ReviewCard = {
    questionId,
    skillId,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastReview: card.last_review?.toISOString()
  };
  if (confidentMiss) out.confidentMiss = true;
  return out;
}

/** Records one answer on a question's card and returns the updated card. */
export function scheduleCard(
  previous: ReviewCard | undefined,
  questionId: string,
  skillId: string,
  answer: { correct: boolean; usedHint: boolean; confidence?: Confidence },
  now: Date = new Date(),
  retention: number = SRS.retention,
  /** Days right counted from the answer log, for a card saved before the count was kept. */
  priorDays?: number
): ReviewCard {
  const rating = ratingFor(answer.correct, answer.usedHint, answer.confidence);
  const sameDay = !!previous?.lastReview && dayKey(new Date(previous.lastReview)) === dayKey(now);
  // One answer a day is what counts. A retry later the same day (the quiz lets you try again until
  // you are right) only changes the card when it is worse than the day's first answer, so a miss
  // followed by a correction still comes back tomorrow.
  if (previous && sameDay) {
    const earlier = previous.lastRating ?? Rating.Good;
    if (rating >= earlier) {
      return answer.correct ? previous : { ...previous, confidentMiss: previous.confidentMiss || answer.confidence === 'sure' || undefined };
    }
  }
  const next = schedulerFor(retention).next(toCard(previous, now), now, rating).card;
  // A mistake the learner was sure about is the most useful one to fix, so it is flagged until
  // the question is answered right again.
  const confidentMiss = !answer.correct && answer.confidence === 'sure' ? true : !answer.correct && previous?.confidentMiss === true;
  const before = previous ? (previous.daysRight ?? priorDays ?? 0) : 0;
  const daysRight = before + (!sameDay && answer.correct && !answer.usedHint ? 1 : 0);
  const firstToday = !sameDay && answer.correct && !answer.usedHint;
  const streak = !answer.correct ? 0 : (previous?.streak ?? 0) + (firstToday ? 1 : 0);
  const out: ReviewCard = { ...fromCard(next, questionId, skillId, confidentMiss), lastRating: rating, daysRight, streak };
  if (daysRight < STICK_DAYS) {
    const latest = new Date(now.getTime() + STICK_GAP_DAYS * 86_400_000);
    if (new Date(out.due).getTime() > latest.getTime()) {
      out.due = latest.toISOString();
      out.scheduledDays = Math.min(out.scheduledDays, STICK_GAP_DAYS);
    }
  }
  return out;
}

/** Separate days on which a question's first answer of the day was right, from the answer log. */
export function daysRightFromLog(log: readonly MistakeLogEntry[] | undefined, questionId: string): number {
  const first = new Map<string, boolean>();
  for (const entry of log ?? []) {
    if (entry.questionId !== questionId) continue;
    const day = dayKey(new Date(entry.at));
    if (!first.has(day)) first.set(day, entry.correct);
  }
  return [...first.values()].filter(Boolean).length;
}

/** Days a card was answered right; older cards fall back to the answer log. */
export function cardDaysRight(card: ReviewCard, log?: readonly MistakeLogEntry[]): number {
  return card.daysRight ?? daysRightFromLog(log, card.questionId);
}

export const hasStuck = (card: ReviewCard, log?: readonly MistakeLogEntry[]): boolean => cardDaysRight(card, log) >= STICK_DAYS;

/** How many answered questions of a skill (or of the whole course, without a skill) have stuck. */
export function sticking(mastery: CourseMastery | undefined, skillId?: string): { stuck: number; started: number } {
  const cards = Object.values(mastery?.cards ?? {}).filter((c) => c.reps > 0 && (skillId === undefined || c.skillId === skillId));
  return { stuck: cards.filter((c) => hasStuck(c, mastery?.mistakes)).length, started: cards.length };
}

/** Immutably records one answer in a course's card set. */
export function applyCard(
  cards: Record<string, ReviewCard> | undefined,
  questionId: string,
  skillId: string,
  answer: { correct: boolean; usedHint: boolean; confidence?: Confidence },
  now: Date = new Date(),
  retention: number = SRS.retention,
  priorDays?: number
): Record<string, ReviewCard> {
  return { ...(cards ?? {}), [questionId]: scheduleCard(cards?.[questionId], questionId, skillId, answer, now, retention, priorDays) };
}

/** Chance (0-1) that the question is still remembered right now. */
export function retrievability(card: ReviewCard, now: Date = new Date()): number {
  if (card.reps === 0 || card.stability <= 0) return 0;
  const value = scheduler.get_retrievability(toCard(card, now), now, false);
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

export function isCardDue(card: ReviewCard | undefined, now: Date = new Date()): boolean {
  if (!card) return false;
  // Due on a calendar day, not at a clock time: a card answered at 22:00 with a one-day interval is
  // ready the next morning.
  const at = new Date(card.due);
  return Number.isFinite(at.getTime()) && (at.getTime() <= now.getTime() || dayKey(at) <= dayKey(now));
}

/**
 * How well a skill is remembered right now: the average memory estimate over its answered
 * questions. Undefined when none of them has been answered yet.
 */
export function skillRetention(mastery: CourseMastery | undefined, skillId: string, now: Date = new Date()): number | undefined {
  const cards = Object.values(mastery?.cards ?? {}).filter((card) => card.skillId === skillId && card.reps > 0);
  if (cards.length === 0) return undefined;
  return cards.reduce((sum, card) => sum + retrievability(card, now), 0) / cards.length;
}

/** True when a skill is being forgotten and should be reviewed soon. */
export function isFading(mastery: CourseMastery | undefined, skillId: string, now: Date = new Date()): boolean {
  const retention = skillRetention(mastery, skillId, now);
  return retention !== undefined && retention < SRS.fadeBelow;
}

export interface DueCard {
  courseId: string;
  questionId: string;
  skillId: string;
  /** Days past the due date (0 on the due day). */
  overdueDays: number;
  /** Current memory estimate, lowest first in the queue. */
  retrievability: number;
  confidentMiss: boolean;
  /** The question's variantGroup: siblings ask the same thing in other words. */
  group?: string;
  /** A sibling of this question was already answered today, so it waits for another day. */
  siblingToday?: boolean;
}

/**
 * Every card that is due, across all courses, most urgent first: mistakes the learner was sure
 * about, then the cards most likely to be forgotten. Cards whose question no longer exists in the
 * course (it was edited) are skipped.
 */
export function dueCards(
  courses: Course[],
  mastery: Record<string, CourseMastery>,
  questionExists: (courseId: string, questionId: string) => boolean,
  now: Date = new Date(),
  focus: ExamFocus[] = [],
  groupOf: (courseId: string, questionId: string) => string | undefined = () => undefined
): DueCard[] {
  const out: DueCard[] = [];
  const today = dayKey(now);
  for (const course of courses) {
    const exam = focus.find((f) => f.courseId === course.id);
    // In the last days before an exam, every card of that course is offered once more.
    const final = exam !== undefined && exam.daysLeft <= FINAL_DAYS;
    const cards = Object.values(mastery[course.id]?.cards ?? {});
    const answeredToday = new Set<string>();
    for (const card of cards) {
      const group = groupOf(course.id, card.questionId);
      if (group && card.lastReview && dayKey(new Date(card.lastReview)) === today) answeredToday.add(group);
    }
    for (const card of cards) {
      const extra = final && !!card.lastReview && dayKey(new Date(card.lastReview)) !== today;
      if ((!isCardDue(card, now) && !extra) || !questionExists(course.id, card.questionId)) continue;
      const overdue = Math.max(0, Math.floor((now.getTime() - new Date(card.due).getTime()) / 86_400_000));
      out.push({
        courseId: course.id,
        questionId: card.questionId,
        skillId: card.skillId,
        overdueDays: overdue,
        retrievability: retrievability(card, now),
        confidentMiss: card.confidentMiss === true,
        ...groupFields(groupOf(course.id, card.questionId), answeredToday)
      });
    }
  }
  const rank = (courseId: string): number => {
    const f = focus.find((x) => x.courseId === courseId);
    return f ? f.daysLeft : Number.POSITIVE_INFINITY;
  };
  return out.sort(
    (a, b) =>
      // The course with the nearest exam comes first.
      (rank(a.courseId) === rank(b.courseId) ? 0 : rank(a.courseId) < rank(b.courseId) ? -1 : 1) ||
      Number(b.confidentMiss) - Number(a.confidentMiss) ||
      a.retrievability - b.retrievability ||
      a.courseId.localeCompare(b.courseId) ||
      a.questionId.localeCompare(b.questionId)
  );
}

/**
 * How many of these cards come up on each of the next days, today first. Overdue ones count for
 * today. Only what is planned now: a card answered today can come back within the week.
 */
export function reviewsAhead(cards: readonly (ReviewCard | undefined)[], now: Date = new Date(), days = 7): { day: string; count: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ day: dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12)), count: 0 }));
  for (const card of cards) {
    const at = card ? new Date(card.due) : null;
    if (!at || !Number.isFinite(at.getTime())) continue;
    const slot = isCardDue(card, now) ? out[0] : out.find((d) => d.day === dayKey(at));
    if (slot) slot.count += 1;
  }
  return out;
}

function groupFields(group: string | undefined, answeredToday: Set<string>): Pick<DueCard, 'group' | 'siblingToday'> {
  if (!group) return {};
  return answeredToday.has(group) ? { group, siblingToday: true } : { group };
}

/** A course with an exam date: its cards go first, and near the end every card gets one more look. */
export interface ExamFocus {
  courseId: string;
  daysLeft: number;
}

/** From this many days before the exam, all cards of that course are offered once more. */
export const FINAL_DAYS = 3;

/** The daily limit may grow in the final days, so every card of the exam course is seen again without a pile-up. */
export function examBoost(due: DueCard[], focus: ExamFocus[]): number {
  let boost = 0;
  for (const f of focus) {
    if (f.daysLeft > FINAL_DAYS) continue;
    const mine = due.filter((c) => c.courseId === f.courseId).length;
    boost += Math.ceil(mine / Math.max(1, f.daysLeft));
  }
  return boost;
}

/** How many cards were reviewed today (answered again after their first time). */
export function reviewedToday(mastery: Record<string, CourseMastery>, now: Date = new Date()): number {
  const today = dayKey(now);
  let count = 0;
  for (const record of Object.values(mastery)) {
    for (const card of Object.values(record.cards ?? {})) {
      if (card.reps > 1 && card.lastReview && dayKey(new Date(card.lastReview)) === today) count += 1;
    }
  }
  return count;
}

export interface TodayQueue {
  /** The cards to review now, at most the daily limit minus what was already reviewed today. */
  cards: DueCard[];
  /** Due cards held back for the coming days by the daily limit. */
  waiting: number;
  /**
   * Due cards held back because a sibling (same variantGroup) is in today's session or was answered
   * today: asking the same idea twice in a row tests short-term memory, not long-term.
   */
  buried: number;
  /** Reviews already done today. */
  done: number;
  limit: number;
}

/**
 * Today's review session: the most urgent due cards, capped so a long break never overwhelms. Only
 * one question per variant group comes up a day, and the chosen cards are mixed so the same lesson
 * does not come twice in a row: picking the right idea for each question is part of remembering it.
 */
export function todayQueue(due: DueCard[], done: number, limit: number = SRS.dailyLimit, boost = 0): TodayQueue {
  const cap = Math.max(0, Math.floor(Math.max(limit, boost)));
  const room = Math.max(0, cap - Math.max(0, done));
  const taken = new Set<string>();
  const open: DueCard[] = [];
  let buried = 0;
  for (const card of due) {
    const key = card.group ? `${card.courseId}|${card.group}` : '';
    if (card.siblingToday || (key && taken.has(key))) {
      buried += 1;
      continue;
    }
    if (key) taken.add(key);
    open.push(card);
  }
  const cards = interleaveSkills(open.slice(0, room));
  return { cards, waiting: open.length - cards.length, buried, done, limit: cap };
}

/**
 * The same cards, reordered so two cards of one skill rarely follow each other. Each step takes the
 * most urgent card whose skill differs from the one before, so the order of urgency mostly stays.
 */
export function interleaveSkills(cards: DueCard[]): DueCard[] {
  const rest = [...cards];
  const out: DueCard[] = [];
  while (rest.length > 0) {
    const last = out[out.length - 1];
    let index = last ? rest.findIndex((c) => c.courseId !== last.courseId || c.skillId !== last.skillId) : 0;
    if (index < 0) index = 0;
    out.push(rest.splice(index, 1)[0]!);
  }
  return out;
}

/** Forgotten this often after being learned, a question is flagged as slipping. */
export const SLIP_LAPSES = 4;

export interface SlippingSkill {
  courseId: string;
  skillId: string;
  /** The slipping questions of this skill, most forgotten first. */
  questionIds: string[];
  lapses: number;
}

/**
 * Lessons whose questions keep being forgotten after they were learned. More of the same reviews
 * rarely fixes these; reading the lesson again (or rewording the question) does.
 */
export function slippingSkills(
  courses: Course[],
  mastery: Record<string, CourseMastery>,
  questionExists: (courseId: string, questionId: string) => boolean
): SlippingSkill[] {
  const out: SlippingSkill[] = [];
  for (const course of courses) {
    const bySkill = new Map<string, ReviewCard[]>();
    for (const card of Object.values(mastery[course.id]?.cards ?? {})) {
      if (card.lapses < SLIP_LAPSES || !questionExists(course.id, card.questionId)) continue;
      // Lapses never go down, so without this a question learned at last would stay listed forever.
      if ((card.streak ?? 0) >= STICK_DAYS) continue;
      const list = bySkill.get(card.skillId) ?? [];
      list.push(card);
      bySkill.set(card.skillId, list);
    }
    for (const [skillId, cards] of bySkill) {
      cards.sort((a, b) => b.lapses - a.lapses || a.questionId.localeCompare(b.questionId));
      out.push({ courseId: course.id, skillId, questionIds: cards.map((c) => c.questionId), lapses: cards.reduce((sum, c) => sum + c.lapses, 0) });
    }
  }
  return out.sort((a, b) => b.lapses - a.lapses || a.courseId.localeCompare(b.courseId) || a.skillId.localeCompare(b.skillId));
}
