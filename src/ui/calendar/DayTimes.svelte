<script lang="ts">
  // A day by the clock: school, home, what is fixed, what to do and when it is over.
  import type { EventOn } from '../../core/events.ts';
  import { isFetched } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { stepHref, type StudyOn } from '../homework/plan.ts';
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
    return [
      learn > 0 ? t(learn === 1 ? 'times.lesson' : 'times.lessons', { n: learn }) : '',
      practise > 0 ? t(practise === 1 ? 'times.practiseOne' : 'times.practise', { n: practise }) : '',
      count('trial') > 0 ? t('testplan.trial') : ''
    ].filter(Boolean).join(', ') || plannedName(planned);
  }
  const next = (study: StudyOn) => stepHref(study.steps.find((s) => !s.done) ?? study.steps[0]!, study.planned.course.id, study.planned.task?.id);
</script>

{#if plan.entries.length > 0}
  <ol class="cf-times" data-testid="day-times">
    {#each plan.entries as e, i (i)}
      <li class={e.kind}>
        <span class="cf-cal-when">{e.from}{#if 'to' in e}–{e.to}{/if}</span>
        {#if e.kind === 'school'}
          <details>
            <summary>{t('times.school')}<span class="cf-muted cf-small">{[...new Set(info.school.filter((l) => l.state !== 'cancelled').map((l) => l.subject))].join(', ')}</span></summary>
            <ul>
              {#each info.school as l, k (k)}
                <li class={l.state}>
                  <span class="cf-cal-when">{l.start}–{l.end}</span>
                  <span><span class="cf-times-subject">{l.subject}</span>{#if l.room || l.state || l.note}<span class="cf-muted cf-small">{[l.state ? t(`times.${l.state}`) : '', l.room ? t('timetable.inRoom', { room: l.room }) : '', l.note ?? ''].filter(Boolean).join('. ')}</span>{/if}</span>
                </li>
              {/each}
            </ul>
          </details>
        {:else if e.kind === 'home'}<span>{t('times.home')}</span>
        {:else if e.kind === 'free'}<span>{t('times.free')}</span>
        {:else if e.kind === 'fixed'}
          {@const x = events[e.index]!}
          <span><span>{x.event.title}</span>{#if x.event.note}<span class="cf-muted cf-small">{x.event.note}</span>{/if}</span>
          {#if onEvent && !isFetched(x.event)}<button type="button" class="cf-link" aria-label={t('mycards.editLabel', { card: x.event.title })} onclick={() => onEvent(x)}>{t('mycards.edit')}</button>{/if}
        {:else}
          {@const work = plan.work.get(e.key)}
          {#if work && 'task' in work}<span><a href="#/homework">{work.task.text || work.task.subject}</a><span class="cf-muted cf-small">{[t('homework.kind.homework'), work.task.text ? work.task.subject : ''].filter(Boolean).join(', ')}</span></span>
          {:else if work}<span>{#if info.day === today}<a href={next(work.study)}>{plannedName(work.study.planned)}</a>{:else}<span class="cf-times-subject">{plannedName(work.study.planned)}</span>{/if}<span class="cf-muted cf-small">{what(work.study)}. {t('calendar.study', { time: duration(work.minutes) })}</span></span>{/if}
        {/if}
      </li>
    {/each}
  </ol>
{/if}
{#if plan.left > 0}<p class="cf-cal-full">{t('times.left', { time: duration(plan.left) })}</p>{/if}
