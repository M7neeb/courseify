<script lang="ts">
  // A day by the clock: school, home, what is fixed, what to do and when it is over.
  import type { EventOn } from '../../core/events.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { isFetched } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { stepHref, type StudyOn } from '../homework/plan.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { timeOf } from '../../core/school/text.ts';
  import PlanSteps from '../homework/PlanSteps.svelte';
  import TaskLine from '../homework/TaskLine.svelte';
  import NoteLines from '../subjects/NoteLines.svelte';
  import Lessons from '../school/Lessons.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { duration, plannedName, schoolText, type DayInfo } from './day.ts';
  import { timedDay, timedEvents } from './times.ts';
  import RowButton from '../RowButton.svelte';
  import { t } from '../../i18n/i18n.ts';

  /** `ticks`: what is planned can be ticked off right here, with its steps. */
  let { info, today, onEvent, onLesson, ticks = false }: { info: DayInfo; today: string; onEvent?: (event: EventOn) => void; onLesson?: (lesson: SchoolLesson) => void; ticks?: boolean } = $props();
  const uid = $props.id();
  const plan = $derived(timedDay(info, today, clock.now));
  const shownKeys = $derived(new Set(plan.entries.flatMap((e) => (e.kind === 'work' ? [e.key] : []))));
  /** Done already, or without a place in the day any more. */
  const rest = $derived(ticks ? info.study.filter((s) => !shownKeys.has(`s:${s.planned.key}`)) : []);
  const late = $derived(ticks ? homework.tasks.filter((x) => info.toDo.includes(x.id) && !shownKeys.has(`h:${x.id}`) && !plan.before.some((b) => b.task.id === x.id)) : []);
  /** A piece that is split shows its steps once. */
  const firstOf = (key: string, i: number) => plan.entries.findIndex((e) => e.kind === 'work' && e.key === key) === i;
  /** Only on today, where what is over steps back. */
  const time = $derived(info.day === today ? timeOf(new Date(clock.now)) : '');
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
  const planHref = ({ planned }: StudyOn) => (planned.task ? `#/homework/plan/${encodeURIComponent(planned.task.id)}` : `#/course/${encodeURIComponent(planned.course?.id ?? '')}`);
  const next = (study: StudyOn) => stepHref(study.steps.find((s) => !s.done) ?? study.steps[0]!, study.planned.course?.id, study.planned.task?.id);
</script>

{#snippet studyFor(s: StudyOn)}
  {@const test = s.planned.task}
  <a class="cf-times-test" href={planHref(s)}>{#if test?.subject && test.text}<strong>{test.subject}</strong><span class="sr-only">:</span>{' '}<span>{test.text}</span>{:else}<strong>{plannedName(s.planned)}</strong>{/if}</a>
{/snippet}

{#if plan.before.length > 0}
  <section class="cf-times-before" aria-labelledby="{uid}-before" data-testid="before-lesson">
    <h3 id="{uid}-before">{t('times.before')}</h3>
    <ul class="cf-tasklist">{#each plan.before as { task, at } (task.id)}<li><TaskLine {task} when={t('calendar.to', { time: at })} /></li>{/each}</ul>
  </section>
{/if}
{#if plan.entries.length > 0}
  <ol class="cf-times" data-testid="day-times">
    {#each plan.entries as e, i (i)}
      {@const work = e.kind === 'work' ? plan.work.get(e.key) : undefined}
      <li class={e.kind} style={work ? subjectColor('task' in work ? work.task.subject : (work.study.planned.task?.subject ?? '')) : ''}>
        {#if e.kind !== 'school'}<span class="cf-lesson-time">{e.from}{#if 'to' in e}<span class="sr-only">{t('timetable.until')}</span><span>{e.to}</span>{/if}</span>{/if}
        {#if e.kind === 'school'}
          {#if e.to <= time}
            <details class="cf-school-over"><summary>{schoolText(info)}<span class="cf-caret" aria-hidden="true"></span></summary><Lessons lessons={info.school} {time} {onLesson} /></details>
          {:else}
            <div><span class="sr-only">{t('times.school')}</span><Lessons lessons={info.school} {time} {onLesson} /></div>
          {/if}
        {:else if e.kind === 'home'}<div class="cf-times-what"><span>{t('times.home')}</span></div>
        {:else if e.kind === 'free'}<div class="cf-times-what"><span>{t('times.free')}</span></div>
        {:else if e.kind === 'fixed'}
          {@const x = events[e.index]!}
          <div class="cf-times-what"><span><span>{x.event.title}</span>{#if x.event.note}<span class="cf-muted cf-small">{x.event.note}</span>{/if}</span>{#if onEvent && !isFetched(x.event)}<RowButton icon="edit" label={t('mycards.editLabel', { card: x.event.title })} onclick={() => onEvent(x)} />{/if}</div>
        {:else}
          <div class="cf-times-what">{#if work && 'task' in work && ticks}<TaskLine task={work.task} />
          {:else if work && 'study' in work && ticks}<div class="cf-times-steps">{@render studyFor(work.study)}{#if e.kind === 'work' && firstOf(e.key, i)}{#if work.study.planned.task}<NoteLines test={work.study.planned.task.id} />{/if}<PlanSteps steps={work.study.steps} courseId={work.study.planned.course?.id} taskId={work.study.planned.task?.id} linked compact />{/if}</div>
          {:else if work && 'task' in work}<span><a href="#/homework">{work.task.text || work.task.subject}</a><span class="cf-muted cf-small">{[t('homework.kind.homework'), work.task.text ? work.task.subject : ''].filter(Boolean).join(', ')}</span></span>
          {:else if work}<span>{#if info.day === today}<a href={next(work.study)}>{plannedName(work.study.planned)}</a>{:else}<span class="cf-times-subject">{plannedName(work.study.planned)}</span>{/if}<span class="cf-muted cf-small">{what(work.study)}. {t('calendar.study', { time: duration(work.minutes) })}</span></span>{/if}</div>
        {/if}
      </li>
    {/each}
  </ol>
{/if}
{#each late as task (task.id)}<div class="cf-times-rest"><TaskLine {task} /></div>{/each}
{#each rest as s (s.planned.key)}
  <div class="cf-times-rest" style={subjectColor(s.planned.task?.subject ?? '')}>
    {@render studyFor(s)}
    <PlanSteps steps={s.steps} courseId={s.planned.course?.id} taskId={s.planned.task?.id} linked compact />
    {#if s.steps.every((x) => x.done)}<p class="cf-muted cf-small">{t('testplan.allDone')}</p>{/if}
  </div>
{/each}
{#if plan.left > 0}<p class="cf-cal-full">{t('times.left', { time: duration(plan.left) })}</p>{/if}
