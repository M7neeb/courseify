import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Question } from './types.ts';
import { checkpointsOf, clipSource, clock, endCheckpoint, passedCheckpoint, posterSource, resumeTime, MAX_PLAY_STEP } from './videoCheckpoints.ts';
import { courseSkills } from './mastery.ts';
import { clipsWatched, lessonKind } from './course-utils.ts';
import type { Course } from './types.ts';

const q = (id: string, at?: number): Question => ({ id, kind: 'numeric', prompt: id, answer: 1, ...(at === undefined ? {} : { at }) });

test('groups questions into stops in playback order, untimed ones last', () => {
  const stops = checkpointsOf([q('c', 40), q('end'), q('a', 12.04), q('b', 12)]);
  assert.deepEqual(stops.map((s) => s.at), [12, 40, Infinity]);
  assert.deepEqual(stops[0]?.questions.map((x) => x.id), ['a', 'b']);
  assert.deepEqual(stops[2]?.questions.map((x) => x.id), ['end']);
});

test('a broken time counts as "after the video"', () => {
  const stops = checkpointsOf([q('neg', -3), { ...q('text'), at: '5' as unknown as number }]);
  assert.deepEqual(stops.map((s) => s.at), [Infinity]);
});

test('normal playback stops at the first open stop it passes', () => {
  const stops = checkpointsOf([q('a', 10), q('b', 10.5)]);
  const open = () => false;
  assert.equal(passedCheckpoint(stops, 9.9, 10.02, open)?.at, 10);
  assert.equal(passedCheckpoint(stops, 9.0, 9.9, open), undefined);
  // Exactly on the stop counts, starting on it does not (it was already asked there).
  assert.equal(passedCheckpoint(stops, 9.97, 10, open)?.at, 10);
  assert.equal(passedCheckpoint(stops, 10, 10.1, open), undefined);
});

test('answered stops and seeking never stop the video', () => {
  const stops = checkpointsOf([q('a', 10), q('b', 20)]);
  assert.equal(passedCheckpoint(stops, 9.9, 10.1, () => true), undefined);
  // A jump forward past a stop is the learner seeking.
  assert.equal(passedCheckpoint(stops, 2, 2 + MAX_PLAY_STEP + 10, () => false), undefined);
  // Going back is a seek too.
  assert.equal(passedCheckpoint(stops, 25, 9, () => false), undefined);
  // An answered stop is skipped; the next open one still counts.
  assert.equal(passedCheckpoint(stops, 9.9, 10.1, (cp) => cp.at === 10), undefined);
  assert.equal(passedCheckpoint(stops, 19.95, 20.05, (cp) => cp.at === 10)?.at, 20);
});

test('the end of the clip asks the untimed questions and any stop in the last moments', () => {
  const stops = checkpointsOf([q('a', 10), q('late', 59.5), q('end')]);
  assert.equal(endCheckpoint(stops, 60, () => false)?.at, 59.5);
  assert.equal(endCheckpoint(stops, 60, (cp) => cp.at === 59.5)?.at, Infinity);
  assert.equal(endCheckpoint(stops, 60, () => true), undefined);
  assert.equal(endCheckpoint(checkpointsOf([q('a', 10)]), 60, () => false), undefined);
});

test('clip and poster sources stay inside the app or use https', () => {
  assert.equal(clipSource('videos/et/m3-l2.mp4'), 'videos/et/m3-l2.mp4');
  assert.equal(clipSource('https://example.org/a.webm'), 'https://example.org/a.webm');
  assert.equal(clipSource('../secret.mp4'), null);
  assert.equal(clipSource('videos/../../x.mp4'), null);
  assert.equal(clipSource('/abs/clip.mp4'), null);
  assert.equal(clipSource('http://example.org/a.mp4'), null);
  assert.equal(clipSource('javascript:alert(1)//.mp4'), null);
  assert.equal(clipSource('videos/clip.exe'), null);
  assert.equal(clipSource(42), null);
  assert.equal(posterSource('videos/et/m3-l2.jpg'), 'videos/et/m3-l2.jpg');
  assert.equal(posterSource('videos/et/m3-l2.mp4'), null);
  assert.equal(posterSource('../x.jpg'), null);
});

test('clock reads minutes and seconds', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(75.9), '1:15');
  assert.equal(clock(600), '10:00');
  assert.equal(clock(NaN), '0:00');
});

test('questions in a video clip count for the lesson skill and make it a video lesson', () => {
  const course = {
    schemaVersion: 2, id: 'c', title: 'c',
    modules: [{ id: 'm', title: 'm', lessons: [{ id: 'l', title: 'l', blocks: [
      { id: 'v', type: 'video', src: 'videos/a.mp4', questions: [q('v1', 5), q('v2')] },
      { id: 'z', type: 'quiz', questions: [q('z1')] }
    ] }] }]
  } as unknown as Course;
  assert.deepEqual(courseSkills(course).find((s) => s.id === 'l')?.questionIds, ['v1', 'v2', 'z1']);
  assert.equal(lessonKind(course.modules[0]!.lessons[0]!), 'video');
});

test('a clip picks up a little before where it was left, or from the start after the end', () => {
  assert.equal(resumeTime(undefined, 300), 0);
  assert.equal(resumeTime(2, 300), 0);
  assert.equal(resumeTime(120, 300), 117);
  assert.equal(resumeTime(120, NaN), 117);
  assert.equal(resumeTime(298.5, 300), 0);
  assert.equal(resumeTime(Infinity, 300), 0);
});

test('a lesson counts as watched once every clip in it was played to the end', () => {
  const lesson = {
    id: 'l1',
    title: 'L1',
    blocks: [
      { id: 'a', type: 'video', src: 'videos/a.mp4' },
      { id: 'b', type: 'video', src: 'videos/b.mp4' },
      { id: 'y', type: 'video', url: 'https://youtu.be/dQw4w9WgXcQ' }
    ]
  };
  assert.equal(clipsWatched(lesson, undefined), false);
  assert.equal(clipsWatched(lesson, { a: { watched: true } }), false);
  assert.equal(clipsWatched(lesson, { a: { watched: true }, b: { watched: true } }), true);
  assert.equal(clipsWatched({ id: 'l2', title: 'L2', blocks: [{ id: 't', type: 'text' }] }, {}), false);
});
