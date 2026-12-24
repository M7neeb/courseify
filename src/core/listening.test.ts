import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRight, LISTENING, listeningOf, listeningPercent, listeningSeconds, type ListeningQuestion } from './listening.ts';

const rightOf = (q: ListeningQuestion) => (q.kind === 'pick' ? q.options[0] : q.kind === 'true' ? q.answer : q.answers[0]!);

test('every level has four texts of a fair length, whole and with their own ids', () => {
  assert.equal(new Set(LISTENING.map((l) => l.id)).size, LISTENING.length);
  for (const level of [1, 2, 3] as const) assert.equal(listeningOf(level).length, 4);
  for (const l of LISTENING) {
    assert.ok(listeningSeconds(l) >= 35 && listeningSeconds(l) <= 180, `${l.id}: ${listeningSeconds(l)} s`);
    assert.ok(l.questions.length >= 6 && l.questions.length <= 8, l.id);
    // A phone's voice stops in the middle of very long pieces.
    for (const [who, text] of l.lines) assert.ok(l.people[who] && text.length <= 260, `${l.id}: ${text.length} signs: ${text}`);
    assert.deepEqual([...new Set(l.lines.map(([who]) => who))].sort(), l.people.map((_, i) => i), `${l.id}: somebody says nothing`);
  }
});

test('every question can be answered from the line it names', () => {
  for (const l of LISTENING) {
    for (const q of l.questions) {
      if (q.kind === 'true' && q.answer === 'open') assert.equal(q.at, undefined);
      else assert.ok(q.at !== undefined && l.lines[q.at], `${l.id}: ${q.ask}`);
      if (q.kind === 'pick') assert.equal(new Set(q.options).size, 4, q.ask);
      if (q.kind === 'gap') {
        assert.equal(q.ask.split('___').length, 2, q.ask);
        const line = l.lines[q.at]![1].toLowerCase().replace(/[,.]/g, '');
        const digits: Record<string, string> = { '7315': 'seven three one five' };
        assert.ok(q.answers.some((a) => line.includes(a.toLowerCase().replace(/[,.]/g, '')) || line.includes(digits[a] ?? '\0')), `${l.id}: none of ${q.answers} is in "${line}"`);
      }
    }
    // The questions follow the text, as in an exam; those the text says nothing about can stand anywhere.
    const at = l.questions.flatMap((q) => (q.at === undefined ? [] : [q.at]));
    const jumps = at.filter((x, i) => i > 0 && x < at[i - 1]!).length;
    assert.ok(jumps <= 1, `${l.id}: ${at}`);
  }
});

test('answers are marked: small slips in a word count, other numbers do not', () => {
  for (const l of LISTENING) {
    assert.equal(listeningPercent(l, l.questions.map(rightOf)), 100);
    assert.equal(listeningPercent(l, []), 0);
    for (const q of l.questions) if (q.kind === 'pick') for (const wrong of q.options.slice(1)) assert.ok(!isRight(q, wrong));
  }
  const gap = (answers: string[]): ListeningQuestion => ({ kind: 'gap', ask: 'x ___', answers, at: 0 });
  assert.ok(isRight(gap(['backpack', 'bag']), ' Backpak '));
  assert.ok(isRight(gap(['three and a half', '3.5']), '3,5'));
  assert.ok(!isRight(gap(['214']), '215'));
  assert.ok(!isRight(gap(['Saturday']), 'Sunday'));
  assert.ok(!isRight(gap(['Saturday']), ''));
});
