import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, mergeSettings } from './settings.ts';

test('missing and invalid keys fall back to defaults', () => {
  assert.deepEqual(mergeSettings(undefined), defaultSettings());
  const s = mergeSettings({ theme: 'neon', fontSize: 'big', uiLanguage: 'de', autoplayVideo: 'yes' });
  assert.equal(s.theme, 'dark');
  assert.equal(s.fontSize, 17);
  assert.equal(s.uiLanguage, 'de');
  assert.equal(s.autoplayVideo, false);
});

test('profile, motion, and backup reminder preferences are safely normalized', () => {
  const s = mergeSettings({ profileName: 'Ada', profileColor: '#aabbcc', reduceMotion: true, backupReminderDismissed: true, schoolBack: '2027-01-07' });
  assert.equal(s.schoolBack, '2027-01-07');
  assert.equal(mergeSettings({ schoolBack: 'soon' }).schoolBack, '');
  assert.deepEqual(mergeSettings({ studyTime: [0, 30, 'x', 999, -5, 60, 45] as unknown as number[] }).studyTime, [0, 30, 45, 300, 0, 60, 45]);
  assert.deepEqual(mergeSettings({ dayTimes: { way: 900, from: '18:00', to: 'late' } as never }).dayTimes, { way: 240, from: '18:00', freeFrom: '11:00', to: '21:00' });
  assert.deepEqual(mergeSettings({ studyTime: [1] }).studyTime, [45, 45, 45, 45, 45, 45, 45]);
  assert.equal(s.profileName, 'Ada');
  assert.equal(s.profileColor, '#aabbcc');
  assert.equal(s.reduceMotion, true);
  assert.equal(s.backupReminderDismissed, true);
  const invalid = mergeSettings({ profileName: 'x'.repeat(60), profileColor: 'url(javascript:alert(1))' });
  assert.equal(invalid.profileName.length, 48);
  assert.equal(invalid.profileColor, '#356a8a');
});

test('haptics stay off until turned on, and only a true or false is kept', () => {
  assert.equal(defaultSettings().haptics, false);
  assert.equal(mergeSettings({ haptics: true }).haptics, true);
  assert.equal(mergeSettings({ haptics: 'yes' }).haptics, false);
});

test('a saved theme that no longer exists moves to the closest new one', () => {
  assert.equal(mergeSettings({ colorTheme: 'forest' }).colorTheme, 'board');
  assert.equal(mergeSettings({ colorTheme: 'midnight' }).colorTheme, 'sea');
  assert.equal(mergeSettings({ colorTheme: 'paper' }).colorTheme, 'walnut');
  assert.equal(mergeSettings({ colorTheme: 'neon' }).colorTheme, 'board');
});

test('the time for one day is read, checked and may be missing', () => {
  assert.deepEqual(mergeSettings({ studyToday: { day: '2027-01-12', minutes: 30 } }).studyToday, { day: '2027-01-12', minutes: 30 });
  for (const studyToday of [null, 5, { day: 'x', minutes: 3 }, { day: '2027-01-12', minutes: -1 }, { day: '2027-01-12' }]) assert.equal(mergeSettings({ studyToday }).studyToday, null);
});

test('what the calendar shows is read, and only what it knows', () => {
  const { calendarView, calendarHide } = mergeSettings({ calendarView: 'list', calendarHide: ['study', 'x', 'school', 'school'] });
  assert.deepEqual([calendarView, calendarHide], ['list', ['school', 'study']]);
  assert.deepEqual(mergeSettings({ formulaStars: ['ohm', 'ohm', 3, '', 'pq'] }).formulaStars, ['ohm', 'pq']);
  assert.deepEqual(mergeSettings({ formulaStars: 'ohm' }).formulaStars, []);
  const usual = mergeSettings({ calendarView: 'year', calendarHide: 'school' });
  assert.deepEqual([usual.calendarView, usual.calendarHide], ['month', []]);
});

test('a first start is dark in the Board theme, and a saved choice is kept', () => {
  const fresh = mergeSettings(undefined);
  assert.equal(fresh.theme, 'dark');
  assert.equal(fresh.colorTheme, 'board');
  const chosen = mergeSettings({ theme: 'light', colorTheme: 'sea' });
  assert.equal(chosen.theme, 'light');
  assert.equal(chosen.colorTheme, 'sea');
  assert.equal(mergeSettings({ theme: 'system', colorTheme: 'paper' }).theme, 'system');
});

test('the clip speed and subtitle choice are kept, odd values are not', () => {
  const fresh = mergeSettings(undefined);
  assert.equal(fresh.videoRate, 1);
  assert.equal(fresh.videoCaptions, false);
  const kept = mergeSettings({ videoRate: 1.5, videoCaptions: true });
  assert.equal(kept.videoRate, 1.5);
  assert.equal(kept.videoCaptions, true);
  const odd = mergeSettings({ videoRate: 7, videoCaptions: 'yes' });
  assert.equal(odd.videoRate, 1);
  assert.equal(odd.videoCaptions, false);
});
