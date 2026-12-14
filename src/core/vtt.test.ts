import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueAt, parseVtt } from './vtt.ts';

test('reads the cues of a subtitle file and skips what is not a cue', () => {
  const file = [
    'WEBVTT',
    '',
    'NOTE made from the script',
    '',
    '00:00:00.300 --> 00:00:01.970',
    'Now the <b>harmonics</b>.',
    '',
    'two',
    '00:02.320 --> 00:04.100 align:start',
    'In German:',
    'Oberschwingungen.',
    '',
    '00:00:09.000 --> 00:00:08.000',
    'Ends before it starts.',
    '',
    '01:00:05.5 --> 01:00:06.000',
    'Late'
  ].join('\r\n');
  assert.deepEqual(parseVtt(file), [
    { start: 0.3, end: 1.97, text: 'Now the harmonics.' },
    { start: 2.32, end: 4.1, text: 'In German: Oberschwingungen.' },
    { start: 3605.5, end: 3606, text: 'Late' }
  ]);
  assert.deepEqual(parseVtt(''), []);
});

test('finds the line being spoken, and keeps the last one through a gap', () => {
  const cues = parseVtt('WEBVTT\n\n00:01.000 --> 00:02.000\nA\n\n00:04.000 --> 00:05.000\nB\n');
  assert.equal(cueAt(cues, 0.5), -1);
  assert.equal(cueAt(cues, 1.5), 0);
  assert.equal(cueAt(cues, 3), 0);
  assert.equal(cueAt(cues, 4), 1);
  assert.equal(cueAt(cues, 99), 1);
});
