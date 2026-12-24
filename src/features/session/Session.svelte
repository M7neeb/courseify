<script lang="ts">
  // Everything for today, one thing at a time: start, do it, tick it off, take the break, go on.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { loadEvents } from '../../core/eventsStore.svelte.ts';
  import { clockText } from '../../core/focus.ts';
  import { focus, startFocus, stopFocus } from '../../core/focusStore.svelte.ts';
  import { loadMarks } from '../../core/gradesStore.svelte.ts';
  import { dayAfter, logStudy } from '../../core/homework.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
  import { saysWords, topicSources } from '../../core/testWords.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { breakAfter, drop, putOff, sessionMinutes, withNew, workedSince, type SessionItem } from '../../core/session.ts';
  import { activeCourses, app, navigate } from '../../core/state.svelte.ts';
  import { loadTimetable } from '../../core/timetableStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import type { StudyLog } from '../../core/types.ts';
  import { duration, schoolOn } from '../../ui/calendar/day.ts';
  import HowWasIt from '../../ui/homework/HowWasIt.svelte';
  import { materialFor, stepHref, taskName } from '../../ui/homework/plan.ts';
  import SourceLinks from '../../ui/homework/SourceLinks.svelte';
  import { tickTask } from '../../ui/homework/tick.ts';
  import NoteLines from '../../ui/subjects/NoteLines.svelte';
  import { subjectColor } from '../../ui/subjects/color.svelte.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { beginSession, isDone, itemsToday, leftOf, loadSession, saveSession, session, sessionNote, workToday } from '../../ui/session/session.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  // Opened directly, nothing else has looked for it yet.
  if (!session.now) loadSession(dayKey(new Date()));

  let ready = $state(false);
  let blocked = $state(false);
  onMount(() => {
    void Promise.all([loadTasks(), ...[loadEvents, loadOwnCards, loadMarks, loadTimetable].map((load) => load().catch(() => {}))])
      .catch(() => (blocked = true))
      .finally(() => (ready = true));
  });

  const today = $derived(dayKey(new Date(clock.now)));
  $effect(() => {
    if (session.now && session.now.day !== today) loadSession(today);
  });
  const work = $derived(workToday(today, clock.now));
  const planned = $derived(itemsToday(work));

  // Before the start: what is left out.
  let without = $state<string[]>([]);
  const picked = $derived(planned.filter((x) => !without.includes(x.key)));

  const left = $derived(session.now ? leftOf(session.now, work) : []);
  const done = $derived(session.now?.items.filter((x) => isDone(work, x.key, today)) ?? []);
  const dropped = $derived(session.now?.items.filter((x) => session.now!.dropped.includes(x.key) && !isDone(work, x.key, today)) ?? []);
  const worked = $derived(session.now ? workedSince(session.now, (key) => isDone(work, key, today)) : 0);
  const pause = $derived(left.length > 0 && done.length > 0 ? breakAfter(worked) : 0);
  const resting = $derived(focus.run?.kind === 'break');
  const item = $derived(left[0]);
  const what = $derived(item ? work.get(item.key) : undefined);
  /** Planned for today since the start. */
  const added = $derived(session.now ? withNew(session.now, planned) : null);

  const end = (list: readonly SessionItem[], sofar = 0) => timeOf(new Date(clock.now + sessionMinutes(list, sofar) * 60_000));
  const step = $derived(what?.kind === 'study' ? what.step : undefined);
  const task = $derived(what?.kind === 'homework' ? what.task : what?.kind === 'study' ? what.planned.task : undefined);
  const topic = $derived(step?.kind === 'topic' ? step : undefined);
  const sources = $derived(topic && task ? topicSources(task, taskName(task), topic.title, { courses: activeCourses(), cards: own.cards }) : []);
  const files = $derived(topic && task ? materialFor(task.subject, topic.title) : []);
  /** Where it is done, when that is in Courseify. */
  const place = $derived.by(() => {
    if (what?.kind === 'cards') return { href: '#/my-cards/study', text: t('session.openCards') };
    if (what?.kind === 'review') return { href: '#/review', text: t('session.openReview') };
    if (what?.kind === 'study' && topic && task && own.loaded) {
      const deck = sources[0];
      if (deck?.kind !== 'cards' && !saysWords(task.text)) return null;
      return deck?.kind === 'cards' ? { href: `#/my-cards/learn/${encodeURIComponent(deck.deck)}`, text: t('testwords.learn') } : { href: `#/homework/plan/${encodeURIComponent(task.id)}`, text: t('testwords.paste') };
    }
    if (what?.kind !== 'study' || !step || step.kind === 'topic') return null;
    if (step.kind === 'check') return { href: `#/homework/test/${encodeURIComponent(what.planned.key)}`, text: t('paper.take') };
    return { href: stepHref(step, what.planned.course?.id, what.planned.task?.id), text: t(step.kind === 'learn' ? 'session.openLesson' : step.kind === 'practise' ? 'session.openPractice' : 'session.openTrial') };
  });

  let asked = $state('');
  let busy = $state(false);

  function run(x: SessionItem | undefined) {
    if (!x) return;
    const w = work.get(x.key);
    focus.subject = x.subject;
    startFocus(Math.min(180, Math.max(5, x.minutes)), 'work', w?.kind === 'study' && w.step.kind === 'topic' && w.planned.task ? { task: w.planned.task.id, topic: w.step.topicId, title: w.step.title } : undefined);
  }
  function halt() {
    if (focus.run) stopFocus();
    focus.ended = null;
  }

  function start() {
    beginSession(picked, today);
    run(picked[0]);
    window.scrollTo({ top: 0 });
  }

  /** On to the next one, unless a break is due. */
  function goOn() {
    asked = '';
    if (pause === 0) run(left[0]);
    window.scrollTo({ top: 0 });
  }
  async function finish(went?: StudyLog['went']) {
    if (busy || !what) return;
    busy = true;
    halt();
    try {
      if (what.kind === 'homework') await tickTask(what.task, true);
      else if (topic && task && went) await changeTasks((all) => logStudy(all, task.id, topic.topicId, went));
      goOn();
    } catch {
      blocked = true;
    } finally {
      busy = false;
    }
  }
  function later() {
    if (!session.now || !item) return;
    halt();
    saveSession(putOff(session.now, item.key));
    goOn();
  }
  function leaveOut() {
    if (!session.now || !item) return;
    halt();
    saveSession(drop(session.now, item.key));
    goOn();
  }

  function rest(minutes: number) {
    if (!session.now) return;
    saveSession({ ...session.now, rested: done.length });
    if (minutes > 0) startFocus(minutes, 'break');
    else run(left[0]);
  }
  function endBreak() {
    halt();
    run(left[0]);
  }

  function close() {
    halt();
    saveSession(null);
    navigate({ name: 'home' });
    window.scrollTo({ top: 0 });
  }

  const tomorrow = $derived(dayAfter(today));
  const lessons = $derived(schoolOn(tomorrow, today).filter((l) => l.state !== 'cancelled'));
  const kind = (x: SessionItem) => (work.get(x.key) ? sessionNote(work.get(x.key)!) : '');
</script>

{#snippet row(x: SessionItem, note: string)}
  <span class="cf-session-text"><span>{#if x.subject}<span class="cf-dot" aria-hidden="true"></span>{/if}{x.title}</span>{#if note}<span class="cf-muted cf-small">{note}</span>{/if}</span>
{/snippet}

<section class="stack cf-session">
  {#if blocked}
    <h1>{t('session.title')}</h1>
    <p role="alert">{t('homework.blocked')}</p>
  {:else if !ready}
    <p role="status">{t('app.loading')}</p>
  {:else if !session.now}
    <div class="page-head"><div class="page-title-group">
      <h1>{t('session.title')}</h1>
      <p class="muted page-intro">{t(planned.length > 0 ? 'session.intro' : 'session.nothing')}</p>
    </div></div>
    {#if planned.length > 0}
      <ul class="cf-session-list">
        {#each planned as x (x.key)}
          <li style={x.subject ? subjectColor(x.subject) : ''} class:out={without.includes(x.key)} data-testid="session-item">
            <label><input type="checkbox" checked={!without.includes(x.key)} onchange={(e) => (without = e.currentTarget.checked ? without.filter((k) => k !== x.key) : [...without, x.key])} />{@render row(x, [x.kind === 'homework' ? x.subject : '', kind(x)].filter(Boolean).join(', '))}</label>
            <span class="cf-muted">{duration(x.minutes)}</span>
          </li>
        {/each}
      </ul>
      {#if picked.length > 0}
        <p data-testid="session-end">{t('session.takes', { time: duration(sessionMinutes(picked)), end: end(picked) })}</p>
        <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={start}>{t('session.start')}</button></div>
      {/if}
    {:else}
      <div class="cf-actions"><a class="cf-btn cf-btn-secondary" href="#/homework">{t('homework.title')}</a><a class="cf-btn cf-btn-ghost" href="#/drills">{t('drills.nav')}</a></div>
    {/if}
  {:else if resting}
    <h1>{t('session.break')}</h1>
    <p class="cf-focus-clock" role="timer">{clockText(focus.left)}</p>
    {#if item}<p>{t('session.next', { what: item.title })}</p>{/if}
    <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={endBreak}>{t('session.goOn')}</button></div>
  {:else if pause > 0}
    <h1>{t('session.breakTime')}</h1>
    <p>{t('session.breakWhy', { time: duration(worked) })}</p>
    {#if item}<p class="cf-muted">{t('session.next', { what: item.title })}</p>{/if}
    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-primary" onclick={() => rest(pause)}>{t('session.takeBreak', { n: pause })}</button>
      <button type="button" class="cf-btn cf-btn-ghost" onclick={() => rest(0)}>{t('session.noBreak')}</button>
    </div>
  {:else if item && what}
    <p class="cf-muted" data-testid="session-count">{t('session.count', { n: done.length + 1, total: done.length + left.length, end: end(left, worked) })}</p>
    <div class="cf-session-now" style={item.subject ? subjectColor(item.subject) : ''}>
      <p class="cf-session-subject">{item.subject || t(`session.kind.${item.kind}`)}</p>
      <h1>{item.title}</h1>
      <p class="cf-muted">{[kind(item), duration(item.minutes)].filter(Boolean).join(', ')}</p>
      {#if task?.detail && what.kind === 'homework'}<p>{task.detail}</p>{/if}
      {#if task?.link && what.kind === 'homework'}<p><a href={task.link} target="_blank" rel="noreferrer">{task.from ? t('homework.openIn', { app: t(`school.app.${task.from}`) }) : t('school.openThere')}</a></p>{/if}
      {#if what.kind === 'study' && task}<NoteLines test={task.id} />{/if}
      {#if sources.length > 0}<p><SourceLinks {sources} max={4} /></p>{/if}
      {#if files.length > 0}<p class="cf-sources">{#each files as m (m.link)}<a href={m.link} target="_blank" rel="noreferrer">{m.name}</a>{/each}</p>{/if}
    </div>
    {#if focus.run?.kind === 'work'}
      <div class="cf-focus-now">
        <p class="cf-focus-clock" role="timer">{clockText(focus.left)}</p>
        <div class="cf-focus-line" aria-hidden="true"><span style:transform="scaleX({1 - focus.left / (focus.run.minutes * 60_000)})"></span></div>
      </div>
    {:else if focus.ended?.kind === 'work'}<p role="status"><strong>{t('session.timeUp')}</strong></p>{/if}
    {#if asked === item.key || (topic && focus.ended?.step?.topic === topic.topicId && focus.ended.step.task === task?.id)}
      <HowWasIt onpick={(went) => void finish(went)} />
    {/if}
    <div class="cf-actions">
      {#if place}<a class="cf-btn cf-btn-primary" href={place.href} onclick={() => { if (!focus.run) run(item); }}>{place.text}</a>
      {:else if topic}{#if asked !== item.key}<button type="button" class="cf-btn cf-btn-primary" onclick={() => (asked = item.key)}>{t('session.done')}</button>{/if}
      {:else}<button type="button" class="cf-btn cf-btn-primary" disabled={busy} onclick={() => void finish()}>{t('session.done')}</button>{/if}
      {#if !focus.run}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => run(item)}>{t('session.timer')}</button>{/if}
      {#if left.length > 1}<button type="button" class="cf-btn cf-btn-ghost" onclick={later}>{t('session.later')}</button>{/if}
      <button type="button" class="cf-btn cf-btn-ghost" onclick={leaveOut}>{t('session.notToday')}</button>
    </div>
    {#if left.length > 1}
      <section aria-labelledby="session-then">
        <h2 id="session-then">{t('session.then')}</h2>
        <ol class="cf-session-list">
          {#each left.slice(1) as x (x.key)}<li style={x.subject ? subjectColor(x.subject) : ''}>{@render row(x, x.kind === 'homework' ? x.subject : kind(x))}<span class="cf-muted">{duration(x.minutes)}</span></li>{/each}
        </ol>
      </section>
    {/if}
    {#if added && added !== session.now}<p><button type="button" class="cf-link" onclick={() => saveSession(added)}>{t(added.items.length - session.now.items.length === 1 ? 'session.addOne' : 'session.add', { n: added.items.length - session.now.items.length })}</button></p>{/if}
    <p><button type="button" class="cf-link" onclick={close}>{t('session.stop')}</button></p>
  {:else}
    <h1>{t(done.length > 0 ? 'session.over' : 'session.overNothing')}</h1>
    {#if done.length > 0}
      {@const studied = app.activity[today]?.focus ?? 0}
      <p>{t(studied > 0 ? 'session.sum' : 'session.sumOnly', { n: done.length, minutes: studied })}</p>
      <ul class="cf-session-list done">
        {#each done as x (x.key)}<li style={x.subject ? subjectColor(x.subject) : ''}>{@render row(x, x.kind === 'homework' ? x.subject : '')}<NavIcon name="check" size={18} /></li>{/each}
      </ul>
    {/if}
    {#if dropped.length > 0}<p class="cf-muted">{t('session.moved', { what: dropped.map((x) => x.title).join(', ') })}</p>{/if}
    {#if lessons.length > 0}<p>{t('session.tomorrow', { from: lessons[0]!.start, subjects: [...new Set(lessons.map((l) => l.subject))].join(', ') })}</p>{/if}
    <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={close}>{t('session.close')}</button></div>
  {/if}
</section>
