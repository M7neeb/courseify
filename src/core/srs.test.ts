import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SRS,
  STICK_GAP_DAYS,
  cardDaysRight,
  daysRightFromLog,
  hasStuck,
  sticking,
  applyCard,
  dueCards,
  examBoost,
  isCardDue,
  isFading,
  ratingFor,
  retrievability,
  reviewsAhead,
  reviewedToday,
  scheduleCard,
  skillRetention,
  todayQueue,
  interleaveSkills,
  slippingSkills,
  SLIP_LAPSES,
  type DueCard
} from './srs.ts';
import { MASTERY, courseSkills, skillPoints, storedPoints } from './mastery.ts';
import { indexQuestions } from './mistakes.ts';
import { buildChallengeSet, buildExerciseSet } from './exercise.ts';
import type { Course, CourseMastery, Question, ReviewCard } from './types.ts';

const NOW = new Date('2026-10-17T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const later = (days: number) => new Date(NOW.getTime() + days * DAY);

const right = { correct: true, usedHint: false };
const wrong = { correct: false, usedHint: false };

test('ratings: wrong is Again, hinted or unsure is Hard, clean is Good', () => {
  assert.equal(ratingFor(false, false), 1);
  assert.equal(ratingFor(true, true), 2);
  assert.equal(ratingFor(true, false, 'unsure'), 2);
  assert.equal(ratingFor(true, false, 'guess'), 2);
  assert.equal(ratingFor(true, false, 'sure'), 3);
  assert.equal(ratingFor(true, false), 3);
});

test('a right answer is due later than a wrong one', () => {
  const good = scheduleCard(undefined, 'q1', 's1', right, NOW);
  const bad = scheduleCard(undefined, 'q1', 's1', wrong, NOW);
  assert.ok(new Date(good.due) > new Date(bad.due));
  assert.equal(isCardDue(bad, later(1)), true);
  assert.equal(isCardDue(good, later(1)), false);
  assert.equal(good.reps, 1);
  assert.equal(good.skillId, 's1');
});

test('intervals grow with each right review', () => {
  const first = scheduleCard(undefined, 'q1', 's1', right, NOW);
  const second = scheduleCard(first, 'q1', 's1', right, new Date(first.due));
  assert.ok(second.scheduledDays > first.scheduledDays);
});

test('a miss corrected the same day still comes back the next day', () => {
  const missed = scheduleCard(undefined, 'q1', 's1', wrong, NOW);
  const corrected = scheduleCard(missed, 'q1', 's1', right, new Date(NOW.getTime() + 60_000));
  assert.deepEqual(corrected, missed);
  assert.equal(isCardDue(corrected, later(1)), true);
});

test('a wrong answer later the same day does lower a right one', () => {
  const good = scheduleCard(undefined, 'q1', 's1', right, NOW);
  const bad = scheduleCard(good, 'q1', 's1', wrong, new Date(NOW.getTime() + 60_000));
  assert.ok(new Date(bad.due) < new Date(good.due));
});

test('a confident mistake is flagged until answered right', () => {
  const miss = scheduleCard(undefined, 'q1', 's1', { ...wrong, confidence: 'sure' }, NOW);
  assert.equal(miss.confidentMiss, true);
  const fixed = scheduleCard(miss, 'q1', 's1', right, new Date(miss.due));
  assert.equal(fixed.confidentMiss, undefined);
});

test('memory fades over time and is unknown for unanswered skills', () => {
  const card = scheduleCard(undefined, 'q1', 's1', right, NOW);
  assert.ok(retrievability(card, later(1)) > retrievability(card, later(60)));
  const mastery: CourseMastery = { courseId: 'c1', skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards: { q1: card } };
  assert.equal(skillRetention(mastery, 'other', NOW), undefined);
  assert.equal(isFading(mastery, 's1', later(1)), false);
  assert.equal(isFading(mastery, 's1', later(60)), true);
});

function masteredRecord(card: ReviewCard): CourseMastery {
  return {
    courseId: 'c1',
    skills: { s1: { skillId: 's1', points: MASTERY.points.mastered, firstTry: { q1: true }, updatedAt: NOW.toISOString() } },
    mistakes: [],
    updatedAt: NOW.toISOString(),
    cards: { q1: card }
  };
}

test('a forgotten Mastered skill shows as Proficient, but its stored points stay', () => {
  const record = masteredRecord(scheduleCard(undefined, 'q1', 's1', right, NOW));
  assert.equal(skillPoints(record, 's1', later(1)), MASTERY.points.mastered);
  assert.equal(skillPoints(record, 's1', later(120)), MASTERY.points.proficient);
  assert.equal(storedPoints(record, 's1'), MASTERY.points.mastered);
});

test('a Mastered skill with no cards (saved before cards existed) never fades', () => {
  const record = masteredRecord(scheduleCard(undefined, 'q1', 's1', right, NOW));
  delete record.cards;
  assert.equal(skillPoints(record, 's1', later(365)), MASTERY.points.mastered);
});

test('applyCard leaves other cards alone', () => {
  const cards = applyCard(undefined, 'q1', 's1', right, NOW);
  const next = applyCard(cards, 'q2', 's1', wrong, NOW);
  assert.deepEqual(next.q1, cards.q1);
  assert.ok(next.q2);
});

function course(id: string, lessons: number, perLesson: number): Course {
  return {
    schemaVersion: 2,
    id,
    title: id,
    modules: [
      {
        id: 'm1',
        title: 'M1',
        lessons: Array.from({ length: lessons }, (_, l) => ({
          id: `l${l + 1}`,
          title: `L${l + 1}`,
          blocks: [
            {
              id: `b${l + 1}`,
              type: 'quiz',
              questions: Array.from({ length: perLesson }, (_, q): Question => ({
                id: `l${l + 1}q${q + 1}`,
                kind: 'true-false',
                prompt: '?',
                answer: true
              }))
            }
          ]
        }))
      }
    ]
  };
}

test('due cards: confident mistakes first, then the most forgotten; deleted questions skipped', () => {
  const c = course('c1', 1, 3);
  let cards = applyCard(undefined, 'l1q1', 'l1', right, NOW);
  cards = applyCard(cards, 'l1q2', 'l1', { ...wrong, confidence: 'sure' }, NOW);
  cards = applyCard(cards, 'l1q3', 'l1', wrong, NOW);
  cards = applyCard(cards, 'gone', 'l1', wrong, NOW);
  const mastery = { c1: { courseId: 'c1', skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards } };
  const exists = (_: string, qid: string) => qid !== 'gone';
  const due = dueCards([c], mastery, exists, later(30));
  assert.deepEqual(due.map((d) => d.questionId).slice(0, 1), ['l1q2']);
  assert.ok(!due.some((d) => d.questionId === 'gone'));
  assert.equal(due.length, 3);
  assert.equal(dueCards([c], mastery, exists, NOW).length, 0);
});

test('today queue is capped and counts what was already done', () => {
  const due = Array.from({ length: 50 }, (_, i) => ({ courseId: 'c', questionId: `q${i}`, skillId: 's', overdueDays: 0, retrievability: 0.5, confidentMiss: false }));
  const fresh = todayQueue(due, 0, 20);
  assert.equal(fresh.cards.length, 20);
  assert.equal(fresh.waiting, 30);
  const halfway = todayQueue(due, 15, 20);
  assert.equal(halfway.cards.length, 5);
  assert.equal(todayQueue(due, 25, 20).cards.length, 0);
  assert.equal(SRS.dailyLimit, 20);
});

test('reviewedToday only counts repeat answers made today', () => {
  const first = scheduleCard(undefined, 'q1', 's1', right, later(-10));
  const again = scheduleCard(first, 'q1', 's1', right, NOW);
  const newToday = scheduleCard(undefined, 'q2', 's1', right, NOW);
  const mastery = { c: { courseId: 'c', skills: {}, mistakes: [], updatedAt: '', cards: { q1: again, q2: newToday } } };
  assert.equal(reviewedToday(mastery, NOW), 1);
});

test('practice sets ask due cards first', () => {
  const c = course('c1', 1, 6);
  const cards = applyCard(undefined, 'l1q4', 'l1', wrong, NOW);
  const mastery: CourseMastery = { courseId: 'c1', skills: {}, mistakes: [], updatedAt: '', cards };
  const set = buildExerciseSet(c, 'l1', 5, { mastery, now: later(2) });
  assert.equal(set.questions[0]?.id, 'l1q4');
  assert.equal(set.reasons[0], 'review');
});

test('a course challenge mixes skills, never repeats a question, and respects the cap', () => {
  const c = course('c1', 4, 3);
  const set = buildChallengeSet(c, 42, { perSkill: 2 });
  assert.equal(set.length, 8);
  assert.equal(new Set(set.map((q) => q.id)).size, set.length);
  for (const lesson of ['l1', 'l2', 'l3', 'l4']) {
    assert.equal(set.filter((q) => q.id.startsWith(lesson + 'q')).length, 2);
  }
  assert.equal(buildChallengeSet(c, 42, { perSkill: 3, maxSize: 5 }).length, 5);
  assert.deepEqual(buildChallengeSet(c, 7).map((q) => q.id), buildChallengeSet(c, 7).map((q) => q.id));
});

test('a challenge on a skill with one question asks it once', () => {
  const c = course('c1', 2, 1);
  assert.equal(buildChallengeSet(c, 1, { perSkill: 2 }).length, 2);
});

test('warm-up (pretest) questions never count as skill or review questions', () => {
  const c = course('c1', 1, 2);
  const lesson = c.modules[0]!.lessons[0]!;
  lesson.blocks.unshift({ id: 'warm', type: 'quiz', pretest: true, questions: [{ id: 'w1', kind: 'true-false', prompt: '?', answer: true }] });
  const skill = courseSkills(c).find((s) => s.id === 'l1');
  assert.deepEqual(skill?.questionIds, ['l1q1', 'l1q2']);
  assert.equal(indexQuestions(c).has('w1'), false);
});

test('a card is due on its day, not only from its clock time', () => {
  const card = { due: new Date(2026, 9, 25, 22, 0).toISOString() } as Parameters<typeof isCardDue>[0];
  assert.equal(isCardDue(card, new Date(2026, 9, 25, 8, 0)), true);
  assert.equal(isCardDue(card, new Date(2026, 9, 24, 23, 0)), false);
});

test('exam focus: the nearest exam comes first, and the last days offer every card once more', () => {
  const a = course('a', 1, 2);
  const b = course('b', 1, 2);
  const mk = (id: string) => {
    let cards = applyCard(undefined, 'l1q1', 'l1', right, NOW);
    cards = applyCard(cards, 'l1q2', 'l1', right, NOW);
    return { courseId: id, skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards };
  };
  const mastery = { a: mk('a'), b: mk('b') };
  const exists = () => true;
  // The day after the first answers nothing is due yet.
  const tomorrow = later(1);
  assert.equal(dueCards([a, b], mastery, exists, tomorrow).length, 0);
  // Exam of b in 2 days: all of b's cards come again, a's stay quiet, b first.
  const focus = [{ courseId: 'b', daysLeft: 2 }];
  const due = dueCards([a, b], mastery, exists, tomorrow, focus);
  assert.deepEqual([...new Set(due.map((d) => d.courseId))], ['b']);
  assert.equal(due.length, 2);
  // A card already reviewed today is not offered again.
  assert.equal(dueCards([a, b], mastery, exists, NOW, focus).length, 0);
  // Exam in 10 days: no extra pass yet.
  assert.equal(dueCards([a, b], mastery, exists, tomorrow, [{ courseId: 'b', daysLeft: 10 }]).length, 0);
  // The daily limit grows so the final pass is spread over the days left, not piled onto one.
  assert.equal(examBoost(due, focus), 1);
  assert.equal(examBoost(due, [{ courseId: 'b', daysLeft: 0 }]), 2);
  assert.equal(todayQueue(due, 0, 0, examBoost(due, focus)).cards.length, 1);
});

test('a question sticks after three separate days answered right first time', () => {
  const day = (n: number, h = 10) => new Date(2026, 11, n, h);
  const good = { correct: true, usedHint: false };
  let card = scheduleCard(undefined, 'q', 's', good, day(1));
  assert.equal(card.daysRight, 1);
  // Later the same day does not count again.
  card = scheduleCard(card, 'q', 's', good, day(1, 18));
  assert.equal(card.daysRight, 1);
  // A hint or a miss does not count.
  card = scheduleCard(card, 'q', 's', { correct: true, usedHint: true }, day(3));
  assert.equal(card.daysRight, 1);
  card = scheduleCard(card, 'q', 's', { correct: false, usedHint: false }, day(4));
  card = scheduleCard(card, 'q', 's', good, day(4, 12));
  assert.equal(card.daysRight, 1, 'the day\'s first answer decides');
  card = scheduleCard(card, 'q', 's', good, day(6));
  card = scheduleCard(card, 'q', 's', good, day(9));
  assert.equal(card.daysRight, 3);
  assert.ok(hasStuck(card));
});

test('until a question has stuck it comes back within a week, then the scheduler decides', () => {
  const good = { correct: true, usedHint: false };
  let now = new Date(2026, 0, 1, 9);
  let card = scheduleCard(undefined, 'q', 's', good, now);
  for (let i = 0; i < 2; i++) {
    const gap = (new Date(card.due).getTime() - now.getTime()) / 86_400_000;
    assert.ok(gap <= STICK_GAP_DAYS, `gap ${gap}`);
    now = new Date(card.due);
    card = scheduleCard(card, 'q', 's', good, now);
  }
  assert.equal(card.daysRight, 3);
  assert.ok((new Date(card.due).getTime() - now.getTime()) / 86_400_000 > STICK_GAP_DAYS, 'free once stuck');
});

test('older cards without a count take it from the answer log', () => {
  const at = (d: number, h: number) => new Date(2026, 10, d, h).toISOString();
  const log = [
    { questionId: 'q', skillId: 's', moduleId: null, given: 0, correct: true, at: at(1, 9) },
    { questionId: 'q', skillId: 's', moduleId: null, given: 0, correct: false, at: at(2, 9) },
    { questionId: 'q', skillId: 's', moduleId: null, given: 0, correct: true, at: at(2, 10) },
    { questionId: 'q', skillId: 's', moduleId: null, given: 0, correct: true, at: at(5, 9) },
    { questionId: 'x', skillId: 's', moduleId: null, given: 0, correct: true, at: at(6, 9) }
  ];
  assert.equal(daysRightFromLog(log, 'q'), 2);
  const old = scheduleCard(undefined, 'q', 's', { correct: true, usedHint: false }, new Date(2026, 10, 5, 9));
  delete old.daysRight;
  const next = scheduleCard(old, 'q', 's', { correct: true, usedHint: false }, new Date(2026, 10, 9, 9), undefined, daysRightFromLog(log, 'q'));
  assert.equal(next.daysRight, 3);
  const mastery = { courseId: 'c', skills: {}, mistakes: log, updatedAt: '', cards: { q: old } } as unknown as CourseMastery;
  assert.deepEqual(sticking(mastery, 's'), { stuck: 0, started: 1 });
  assert.equal(cardDaysRight(old, log), 2);
});

const dueCard = (questionId: string, skillId: string, patch: Partial<DueCard> = {}): DueCard => ({
  courseId: 'c',
  questionId,
  skillId,
  overdueDays: 0,
  retrievability: 0.5,
  confidentMiss: false,
  ...patch
});

test('only one question of a variant group comes up a day; the rest wait without using the limit', () => {
  const due = [dueCard('a1', 's1', { group: 'g' }), dueCard('a2', 's1', { group: 'g' }), dueCard('b1', 's2'), dueCard('a3', 's1', { group: 'g' })];
  const queue = todayQueue(due, 0, 2);
  assert.deepEqual(queue.cards.map((c) => c.questionId).sort(), ['a1', 'b1']);
  assert.equal(queue.buried, 2);
  assert.equal(queue.waiting, 0, 'look-alikes are not counted as held back by the limit');
  // The same group name in another course is a different group.
  const other = todayQueue([dueCard('a1', 's1', { group: 'g' }), dueCard('x1', 's1', { group: 'g', courseId: 'c2' })], 0, 20);
  assert.equal(other.cards.length, 2);
});

test('a question whose sibling was answered today waits for another day', () => {
  const c = course('c1', 1, 3);
  const groups: Record<string, string> = { l1q1: 'idea', l1q2: 'idea' };
  // Both learned long ago and due now; l1q1 was also answered again today.
  let cards = applyCard(undefined, 'l1q1', 'l1', right, later(-40));
  cards = applyCard(cards, 'l1q2', 'l1', right, later(-40));
  cards = applyCard(cards, 'l1q3', 'l1', right, later(-40));
  cards = applyCard(cards, 'l1q1', 'l1', right, NOW);
  const mastery = { c1: { courseId: 'c1', skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards } };
  const due = dueCards([c], mastery, () => true, later(0.1), [], (_, qid) => groups[qid]);
  const sibling = due.find((d) => d.questionId === 'l1q2');
  assert.ok(sibling, 'still due');
  assert.equal(sibling.siblingToday, true);
  assert.equal(sibling.group, 'idea');
  const queue = todayQueue(due, 0, 20);
  assert.ok(!queue.cards.some((d) => d.questionId === 'l1q2'));
  assert.ok(queue.cards.some((d) => d.questionId === 'l1q3'));
  assert.equal(queue.buried, 1);
  // The next day it is offered again.
  const tomorrow = dueCards([c], mastery, () => true, later(1.2), [], (_, qid) => groups[qid]);
  assert.equal(tomorrow.find((d) => d.questionId === 'l1q2')?.siblingToday, undefined);
});

test('today\'s cards are mixed so one lesson does not come twice in a row, keeping urgency where it can', () => {
  const cards = [dueCard('a1', 's1'), dueCard('a2', 's1'), dueCard('a3', 's1'), dueCard('b1', 's2'), dueCard('c1', 's3')];
  const mixed = interleaveSkills(cards).map((c) => c.questionId);
  assert.deepEqual(mixed, ['a1', 'b1', 'a2', 'c1', 'a3']);
  // Nothing lost or added, and a single skill keeps its order.
  assert.deepEqual(interleaveSkills([dueCard('a1', 's1'), dueCard('a2', 's1')]).map((c) => c.questionId), ['a1', 'a2']);
  assert.deepEqual(interleaveSkills([]), []);
  // The most urgent card still opens the session.
  assert.equal(todayQueue(cards, 0, 20).cards[0]?.questionId, 'a1');
});

test('a slipping question drops off the list after three right days in a row, not after one', () => {
  const c = course('c1', 2, 2);
  const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
  let card: ReviewCard = { ...scheduleCard(undefined, 'q', 'l1', right, NOW), lapses: SLIP_LAPSES };
  const listed = () =>
    slippingSkills([c], { c1: { courseId: 'c1', skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards: { q: card } } }, () => true).length === 1;
  const answer = (days: number, correct: boolean) => (card = scheduleCard(card, 'q', 'l1', { correct, usedHint: false }, at(days)));
  // A card saved before the run was counted has none, so it stays listed.
  delete card.streak;
  assert.ok(listed());
  answer(30, true);
  assert.ok(listed(), 'one right answer, even after a long gap, is not enough');
  answer(31, true);
  answer(32, false);
  assert.equal(card.streak, 0, 'a miss starts the run again');
  answer(33, true);
  answer(34, true);
  answer(34, true);
  assert.ok(listed(), 'a second answer on the same day does not count');
  answer(35, true);
  assert.ok(!listed());
});

test('questions forgotten again and again are listed by lesson as slipping', () => {
  const c = course('c1', 2, 2);
  const base = scheduleCard(undefined, 'x', 'l1', right, NOW);
  const card = (questionId: string, skillId: string, lapses: number): ReviewCard => ({ ...base, questionId, skillId, lapses });
  const mastery = {
    c1: {
      courseId: 'c1',
      skills: {},
      mistakes: [],
      updatedAt: NOW.toISOString(),
      cards: {
        l1q1: card('l1q1', 'l1', SLIP_LAPSES),
        l1q2: card('l1q2', 'l1', SLIP_LAPSES + 2),
        l2q1: card('l2q1', 'l2', SLIP_LAPSES - 1),
        gone: card('gone', 'l2', 9)
      }
    }
  };
  const list = slippingSkills([c], mastery, (_, qid) => qid !== 'gone');
  assert.equal(list.length, 1);
  assert.equal(list[0]!.skillId, 'l1');
  assert.deepEqual(list[0]!.questionIds, ['l1q2', 'l1q1']);
  assert.equal(slippingSkills([c], {}, () => true).length, 0);
});

test('the week ahead counts each card on its day, overdue ones today', () => {
  const now = new Date(2026, 11, 28, 20);
  const card = (due: Date) => ({ ...scheduleCard(undefined, 'q', 's', { correct: true, usedHint: false }, now), due: due.toISOString() });
  const at = (day: number, h = 9) => new Date(2026, 11, day, h);
  const ahead = reviewsAhead([card(at(20)), card(at(28, 23)), card(at(29, 0)), card(at(31, 23)), card(new Date(2027, 0, 3, 8)), card(new Date(2027, 0, 4, 8)), undefined], now);
  assert.deepEqual(ahead.map((d) => d.count), [2, 1, 0, 1, 0, 0, 1]);
  assert.deepEqual([ahead[0]!.day, ahead[6]!.day], ['2026-12-28', '2027-01-03']);
});
