<script lang="ts">
  // One sentence on what matters about school right now, and a place for what was said in the lesson.
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { timeOf } from '../../core/school/text.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { holidayOn } from '../../core/schoolStore.svelte.ts';
  import { justNow, schoolNow, type NextDay } from '../../core/schoolNow.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { dateText, dayName } from '../homework/days.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import LessonCard from './LessonCard.svelte';
  import { t } from '../../i18n/i18n.ts';

  const FAR = 60;
  const now = $derived(new Date(clock.now));
  const today = $derived(dayKey(now));
  const next = $derived.by((): NextDay | null => {
    for (let i = 1; i <= FAR; i++) {
      const day = dayAfter(today, i);
      const lessons = schoolOn(day, today).filter((l) => l.state !== 'cancelled');
      if (lessons.length > 0) return { day, lessons };
    }
    return null;
  });
  const s = $derived(schoolNow({ time: timeOf(now), lessons: schoolOn(today, today), next, holiday: holidayOn(today) }));
  const from = $derived(justNow(timeOf(now), schoolOn(today, today)));
  /** Stays open when the bell rings while something is being written. */
  let open = $state.raw<SchoolLesson | null>(null);
  const wait = (n: number) => (n < 60 ? t('now.minutes', { n }) : t(n % 60 === 0 ? 'now.hours' : 'now.both', { h: Math.floor(n / 60), n: n % 60 }));
  const place = (l: { room: string; teacher?: string }) => [l.room ? t('timetable.inRoom', { room: l.room }) : '', l.teacher ?? ''].filter(Boolean).join(', ');
  const first = $derived(next?.lessons[0]);
  /** What to pack for, from the weekend on. In the holidays it is too early for that. */
  const bag = $derived(next && next.day <= dayAfter(today, 3) ? [...new Set(next.lessons.map((l) => l.subject))] : []);
</script>

{#snippet write()}
  {#if from && !open}<button type="button" class="cf-link cf-now-write" onclick={() => (open = from)}>{t('now.write', { subject: from.subject })}</button>{/if}
{/snippet}

{#snippet after()}
  {#if next && first}<p>{t('now.again', { day: dayName(next.day, today), time: first.start, subject: first.subject })}{#if place(first)}, {place(first)}{/if}</p>
    {#if bag.length > 1}<p class="cf-now-bag" data-testid="next-subjects"><span class="sr-only">{t('now.subjects')}:{' '}</span>{#each bag as s, i (s)}{#if i > 0}<span class="sr-only">,{' '}</span>{/if}<span class="cf-daychip test" style={subjectColor(s)}>{s}</span>{/each}</p>{/if}
  {/if}
{/snippet}

{#if s.kind === 'lesson'}
  <div class="cf-now on" data-testid="school-now" style={subjectColor(s.lesson.subject)}>
    <strong>{t('now.lesson', { subject: s.lesson.subject, time: s.lesson.end })}</strong>
    <p>{[place(s.lesson), t('now.left', { time: wait(s.left) }), s.then ? t('now.then', { subject: s.then.subject, time: s.then.start }) : ''].filter(Boolean).join('. ')}</p>
    {@render write()}
  </div>
{:else if s.kind === 'next'}
  <div class="cf-now on" data-testid="school-now" style={subjectColor(s.lesson.subject)}>
    <strong>{t(s.first ? 'now.first' : 'now.next', { subject: s.lesson.subject, time: s.lesson.start })}</strong>
    <p>{[place(s.lesson), t('now.in', { time: wait(s.wait) })].filter(Boolean).join('. ')}</p>
    {@render write()}
  </div>
{:else if s.kind === 'holiday'}
  <div class="cf-now" data-testid="school-now">
    <strong>{t('now.holiday', { name: s.holiday.title, day: dateText(s.holiday.end ?? s.holiday.day) })}</strong>
    {@render after()}
  </div>
{:else if s.next}
  <div class="cf-now" data-testid="school-now">
    <strong>{t(s.kind === 'over' ? 'now.over' : 'now.free')}</strong>
    {@render after()}
    {@render write()}
  </div>
{/if}
{#if open}{#key open}<LessonCard lesson={open} onClose={() => (open = null)} />{/key}{/if}
