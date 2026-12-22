<script lang="ts">
  // A day by the clock: school, home, what is fixed, what to do and when it is over.
  import type { EventOn } from '../../core/events.ts';
  import { isFetched } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { stepHref, type StudyOn } from '../homework/plan.ts';
  import { timeOf } from '../../core/school/text.ts';
  import Lessons from '../school/Lessons.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { duration, plannedName, type DayInfo } from './day.ts';
  import { timedDay, timedEvents } from './times.ts';
  import { t } from '../../i18n/i18n.ts';

  let { info, today, onEvent }: { info: DayInfo; today: string; onEvent?: (event: EventOn) => void } = $props();
  const plan = $derived(timedDay(info, today, clock.now));
  const events = $derived(timedEvents(info));

  function what({ steps, planned }: StudyOn): string {
    const open = steps.filter((s) => !s.done);
    const count = (kind: string) => open.filter((s) => s.kind === kind).length;
    const [learn, practise] = [count('learn'), count('practise')];
    const topics = open.flatMap((s) => (s.kind === 'topic' ? [s.title] : []));
    return [
      learn > 0 ? t(learn === 1 ? 'times.lesson' : 'times.lessons', { n: learn }) : '',
      practise > 0 ? t(practise === 1 ? 'times.practiseOne' : 'times.practise', { n: practise }) : '',
      topics.join(', '),
      count('check') > 0 ? t('topics.check') : '',
      count('trial') > 0 ? t('testplan.trial') : ''
    ].filter(Boolean).join(', ') || plannedName(planned);
  }
  const next = (study: StudyOn) => stepHref(study.steps.find((s) => !s.done) ?? study.steps[0]!, study.planned.course?.id, study.planned.task?.id);
</script>

{#if plan.entries.length > 0}
  <ol class="cf-times" data-testid="day-times">
    {#each plan.entries as e, i (i)}
      {@const work = e.kind === 'work' ? plan.work.get(e.key) : undefined}
      <li class={e.kind} style={work ? subjectColor('task' in work ? work.task.subject : (work.study.planned.task?.subject ?? '')) : ''}>
        {#if e.kind !== 'school'}<span class="cf-lesson-time">{e.from}{#if 'to' in e}<span class="sr-only">{t('timetable.until')}</span><span>{e.to}</span>{/if}</span>{/if}
        {#if e.kind === 'school'}
          <div><span class="sr-only">{t('times.school')}</span><Lessons lessons={info.school} time={info.day === today ? timeOf(new Date(clock.now)) : ''} /></div>
        {:else if e.kind === 'home'}<div class="cf-times-what"><span>{t('times.home')}</span></div>
        {:else if e.kind === 'free'}<div class="cf-times-what"><span>{t('times.free')}</span></div>
        {:else if e.kind === 'fixed'}
          {@const x = events[e.index]!}
          <div class="cf-times-what"><span><span>{x.event.title}</span>{#if x.event.note}<span class="cf-muted cf-small">{x.event.note}</span>{/if}</span>{#if onEvent && !isFetched(x.event)}<button type="button" class="cf-link" aria-label={t('mycards.editLabel', { card: x.event.title })} onclick={() => onEvent(x)}>{t('mycards.edit')}</button>{/if}</div>
        {:else}
          <div class="cf-times-what">{#if work && 'task' in work}<span><a href="#/homework">{work.task.text || work.task.subject}</a><span class="cf-muted cf-small">{[t('homework.kind.homework'), work.task.text ? work.task.subject : ''].filter(Boolean).join(', ')}</span></span>
          {:else if work}<span>{#if info.day === today}<a href={next(work.study)}>{plannedName(work.study.planned)}</a>{:else}<span class="cf-times-subject">{plannedName(work.study.planned)}</span>{/if}<span class="cf-muted cf-small">{what(work.study)}. {t('calendar.study', { time: duration(work.minutes) })}</span></span>{/if}</div>
        {/if}
      </li>
    {/each}
  </ol>
{/if}
{#if plan.left > 0}<p class="cf-cal-full">{t('times.left', { time: duration(plan.left) })}</p>{/if}
