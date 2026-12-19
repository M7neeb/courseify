import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockingOn, canCopy, createIssues, stepsWithErrors, MATERIAL_LONG, TOPIC_MAX } from './createCheck.ts';
import { defaultSettings, type PromptSettings } from './promptBuilder.ts';

const settings = (patch: Partial<PromptSettings>): PromptSettings => ({ ...defaultSettings(), purpose: 'understand', sourceMode: 'none', ...patch });
const keys = (s: PromptSettings, ids: string[] = []) => createIssues(s, ids).map((i) => i.key);

test('a topic is the one thing the builder cannot do without', () => {
  const issues = createIssues(settings({ topic: '   ' }));
  assert.deepEqual(issues.map((i) => [i.key, i.severity, i.step, i.field]), [['create.issue.topic', 'error', 'goal', 'create-topic']]);
  assert.equal(canCopy(issues), false);
  assert.deepEqual(blockingOn('goal', issues).length, 1);
  assert.deepEqual(blockingOn('material', issues).length, 0);
  assert.deepEqual([...stepsWithErrors(issues)], ['goal']);
});

test('a filled-in form has no issues and can be copied', () => {
  const issues = createIssues(settings({ topic: 'Subnetting with IPv4' }));
  assert.deepEqual(issues, []);
  assert.equal(canCopy(issues), true);
});

test('a topic made only of symbols gives no course id, so it is an error', () => {
  assert.deepEqual(keys(settings({ topic: '!!! ???' })), ['create.issue.topicLetters']);
  // Letters of any alphabet count.
  assert.deepEqual(keys(settings({ topic: 'Ελληνικά' })), []);
});

test('pasted notes in the topic field are a warning, not a block', () => {
  const issues = createIssues(settings({ topic: 'x'.repeat(TOPIC_MAX + 1) }));
  assert.deepEqual(issues.map((i) => [i.key, i.severity]), [['create.issue.topicLong', 'warning']]);
  assert.equal(canCopy(issues), true);
  assert.deepEqual(keys(settings({ topic: 'x'.repeat(TOPIC_MAX) })), []);
});

test('a topic whose course is already in the library warns that importing replaces it', () => {
  assert.deepEqual(keys(settings({ topic: 'Netzwerke & Subnetting' }), ['netzwerke-subnetting']), ['create.issue.exists']);
  assert.deepEqual(keys(settings({ topic: 'Netzwerke & Subnetting' }), ['other']), []);
});

test('an exam course asks for the exam details, without blocking', () => {
  const issues = createIssues(settings({ topic: 'Physik', purpose: 'exam', examDetails: '' }));
  assert.deepEqual(issues.map((i) => [i.key, i.severity, i.field]), [['create.issue.examDetails', 'warning', 'create-exam']]);
  assert.deepEqual(keys(settings({ topic: 'Physik', purpose: 'exam', examDetails: '90 minutes' })), []);
});

test('"paste my notes" with nothing pasted stops on the material step', () => {
  const issues = createIssues(settings({ topic: 'Physik', sourceMode: 'pasted', material: ' \n ' }));
  assert.deepEqual(issues.map((i) => [i.key, i.step, i.severity]), [['create.issue.material', 'material', 'error']]);
  assert.deepEqual([...stepsWithErrors(issues)], ['material']);
  // Material is only needed when the learner chose to paste it.
  assert.deepEqual(keys(settings({ topic: 'Physik', sourceMode: 'attached', material: '' })), []);
});

test('very long notes get the warning about chat tools cutting messages', () => {
  assert.deepEqual(keys(settings({ topic: 'Physik', sourceMode: 'pasted', material: 'a'.repeat(MATERIAL_LONG + 1) })), ['create.materialLong']);
  assert.deepEqual(keys(settings({ topic: 'Physik', sourceMode: 'pasted', material: 'a'.repeat(MATERIAL_LONG) })), []);
});

test('a big course in a single reply warns that it may be cut off', () => {
  const big = settings({ topic: 'Physik', generation: 'single', autoSize: false, modules: 5, lessonsPerModule: 4 });
  const issues = createIssues(big);
  assert.deepEqual(issues.map((i) => [i.key, i.vars]), [['create.issue.tooBig', { n: 20 }]]);
  assert.deepEqual(keys({ ...big, generation: 'stepwise' }), []);
  assert.deepEqual(keys({ ...big, autoSize: true }), []);
  assert.deepEqual(keys({ ...big, modules: 3, lessonsPerModule: 4 }), []);
});
