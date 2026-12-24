import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVerb, verbsOf } from './verbs.ts';

const all = ([1, 2, 3] as const).flatMap(verbsOf);
const verb = (base: string) => all.find((v) => v.base === base)!;

test('every verb is there once, with both forms and its meaning', () => {
  assert.equal(new Set(all.map((v) => v.base)).size, all.length);
  assert.ok(all.length > 70);
  for (const v of all) {
    for (const form of [...v.past, ...v.participle]) assert.match(form, /^[a-z]+$/, v.base);
    assert.ok(v.de.length > 1 && !v.past.includes(`${v.base}ed`), v.base);
  }
});

test('the forms are checked one by one, however they are typed', () => {
  assert.deepEqual(checkVerb(verb('go'), 'Went ', 'gone'), { past: true, participle: true });
  assert.deepEqual(checkVerb(verb('go'), 'gone', 'went'), { past: false, participle: false });
  assert.deepEqual(checkVerb(verb('go'), 'went', ''), { past: true, participle: false });
  for (const typed of ['was', 'were', 'was/were', 'was, were', 'was or were']) assert.equal(checkVerb(verb('be'), typed, 'been').past, true, typed);
  assert.equal(checkVerb(verb('be'), 'was/is', 'been').past, false);
  assert.ok(checkVerb(verb('get'), 'got', 'gotten').participle && checkVerb(verb('get'), 'got', 'got').participle);
});
