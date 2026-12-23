<script lang="ts">
  // The plus: one line, written the way it is said in class. What it will become shows below while
  // typing, and everything can be put right by hand.
  import { onMount } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { addEvent } from '../../core/events.ts';
  import { changeEvents, loadEvents } from '../../core/eventsStore.svelte.ts';
  import { addTask } from '../../core/homework.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { QUICK_KINDS, quickEntry, usualDay, type QuickEntry, type QuickKind } from '../../core/quickAdd.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { navigate, showToast } from '../../core/state.svelte.ts';
  import { addNote, testFor } from '../../core/subjectNotes.ts';
  import { changeSubjectNotes, loadSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { schoolOn } from '../calendar/day.ts';
  import { trapTab } from '../focusTrap.ts';
  import { dateText, dayName } from '../homework/days.ts';
  import { nextLessonOf } from '../homework/next.ts';
  import { taskName } from '../homework/plan.ts';
  import NavIcon from '../NavIcon.svelte';
  import AddPhoto from '../photos/AddPhoto.svelte';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { schoolShorts, shortSubject, subjectColor } from '../subjects/color.svelte.ts';
  import { allSubjects, loadSubjects } from '../subjects/list.ts';
  import { quick } from './quick.svelte.ts';

  const uid = $props.id();
  loadSubjects();
  for (const load of [loadEvents, loadSubjectNotes, loadTasks]) void load().catch(() => {});

  const today = $derived(dayKey(new Date(clock.now)));
  const subjects = $derived(allSubjects());
  const lessons = $derived(schoolOn(today, today).filter((l) => l.state !== 'cancelled'));
  /** The lesson that is on. */
  const during = $derived.by(() => {
    const now = timeOf(new Date(clock.now));
    return lessons.find((l) => l.start <= now && l.end > now)?.subject ?? '';
  });
  const near = $derived([...new Map(lessons.map((l) => [l.subject, l.subject])).values()]);

  let line = $state('');
  let photos = $state<string[]>([]);
  let shrinking = $state(false);
  /** What was put right by hand stays, whatever is typed after it. */
  let own = $state<Partial<QuickEntry>>({});
  const shorts = $derived(schoolShorts());
  const read = $derived(quickEntry(line, { today, subjects, shorts, nextLesson: nextLessonOf, now: during }));
  const kind = $derived<QuickKind>(own.kind ?? (line.trim() === '' && photos.length > 0 ? 'note' : read.kind));
  const subject = $derived(own.subject ?? (kind === 'note' || kind === 'homework' ? read.subject || during : read.subject));
  const day = $derived(own.day || read.day || usualDay(kind, subject, { today, nextLesson: nextLessonOf }));
  const start = $derived(own.start ?? read.start ?? '');
  const end = $derived(own.end ?? read.end ?? '');
  const text = $derived(read.text || (kind === 'homework' && photos.length > 0 ? t('photo.task') : ''));
  const fromLesson = $derived(!own.day && !read.day && kind === 'homework' && !!subject && nextLessonOf(subject) === day);
  const ready = $derived(!shrinking && (kind === 'note' ? !!text || photos.length > 0 : kind === 'test' ? !!(text || subject) : !!text));
  const test = $derived(kind === 'note' && text ? testFor({ subject, text }, homework.tasks, today) : null);

  let panel = $state<HTMLElement>();
  let field = $state<HTMLTextAreaElement>();
  onMount(() => {
    const before = document.activeElement as HTMLElement | null;
    field?.focus();
    return () => before?.isConnected && before.focus({ preventScroll: true });
  });

  const close = () => (quick.open = false);
  async function save(event?: SubmitEvent) {
    event?.preventDefault();
    if (!ready) return;
    const undo = { actionLabel: t('common.undo') };
    const pics = photos.length > 0 ? { photos: $state.snapshot(photos) } : {};
    if (kind === 'event') {
      const made = addEvent([], { title: text, date: day, ...(start ? { start } : {}), ...(end ? { endTime: end } : {}) });
      await changeEvents((all) => [...all, ...made]);
      showToast(t('quick.saved.event', { day: dayName(day, today) }), { ...undo, onAction: () => void changeEvents((all) => all.filter((x) => x.id !== made[0]!.id)) });
    } else if (kind === 'note') {
      const made = addNote([], { subject, text, date: today, ...(test ? { test: test.id } : {}), ...pics });
      await changeSubjectNotes((all) => [...all, ...made]);
      showToast(t('quick.saved.note'), { actionLabel: t('quick.show'), onAction: () => navigate({ name: 'notes' }) });
    } else {
      const made = addTask([], { subject, text, kind, due: day, ...pics });
      await changeTasks((all) => [...all, ...made]);
      const id = made[0]!.id;
      if (kind === 'test' && day >= today) showToast(t('homework.added', { day: dayName(day, today) }), { actionLabel: t('testplan.open'), onAction: () => navigate({ name: 'homework', plan: id }) });
      else showToast(t('homework.added', { day: dayName(day, today) }), { ...undo, onAction: () => void changeTasks((all) => all.filter((x) => x.id !== id)) });
    }
    close();
  }
  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    } else trapTab(event, panel ?? null);
  }
</script>

<div class="cf-join-backdrop" role="presentation" onclick={close}></div>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="cf-quick" role="dialog" aria-modal="true" aria-labelledby="{uid}-title" tabindex="-1" bind:this={panel} onkeydown={keys} style={subject ? subjectColor(subject) : ''}>
  <div class="cf-quick-head">
    <h2 id="{uid}-title">{t('quick.title')}</h2>
    <button type="button" class="cf-icon-btn" aria-label={t('shell.close')} onclick={close}><NavIcon name="close" /></button>
  </div>
  <form onsubmit={save}>
    <div class="cf-quick-line">
      <textarea
        rows={Math.min(5, 1 + Math.floor(line.length / 32) + (line.match(/\n/g)?.length ?? 0))}
        maxlength="1000"
        aria-label={t('quick.line')}
        placeholder={t('quick.example')}
        enterkeyhint="done"
        bind:this={field}
        bind:value={line}
        onkeydown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
          e.preventDefault();
          void save();
        }}
      ></textarea>
      {#if kind !== 'event'}<AddPhoto bind:ids={photos} bind:busy={shrinking} />{/if}
    </div>
    {#if photos.length > 0 && kind !== 'event'}<PhotoStrip ids={photos} onremove={(id) => (photos = photos.filter((x) => x !== id))} />{/if}

    <div class="cf-segmented cf-quick-kind" role="group" aria-label={t('quick.kind')}>
      {#each QUICK_KINDS as k (k)}<button type="button" aria-pressed={kind === k} onclick={() => (own.kind = k)}>{t(`quick.kind.${k}`)}</button>{/each}
    </div>

    {#if line.trim() || photos.length > 0}
      {#if text && text !== line.trim()}<p class="cf-quick-text">{text}</p>{/if}
    {:else}
      <p class="cf-muted cf-small cf-quick-hint">{t('quick.hint')}</p>
    {/if}

    <div class="cf-quick-fields">
      {#if kind !== 'event'}
        <label class="cf-field"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:value={() => subject, (v) => (own.subject = v)} /></label>
        <datalist id="{uid}-subjects">{#each subjects as s (s.key)}<option value={s.name}></option>{/each}</datalist>
      {/if}
      {#if kind !== 'note'}
        <label class="cf-field"><span>{t(kind === 'homework' ? 'homework.due' : 'homework.on')}</span><input type="date" required bind:value={() => day, (v) => (own.day = v)} /></label>
      {/if}
      {#if kind === 'event'}
        <label class="cf-field"><span>{t('quick.from')}</span><input type="time" bind:value={() => start, (v) => (own.start = v)} /></label>
        <label class="cf-field"><span>{t('quick.to')}</span><input type="time" bind:value={() => end, (v) => (own.end = v)} /></label>
      {/if}
    </div>
    {#if near.length > 1 && kind !== 'event'}
      <div class="cf-note-pick" role="group" aria-label={t('snotes.today')}>
        {#each near as x (x)}<button type="button" style={subjectColor(x)} aria-pressed={subjectKey(subject) === subjectKey(x)} aria-label={x} title={x} onclick={() => (own.subject = x)}>{shortSubject(x)}</button>{/each}
      </div>
    {/if}
    {#if fromLesson}<p class="cf-muted cf-small">{t('homework.nextLesson', { subject })}</p>
    {:else if test}<p class="cf-muted cf-small">{t('snotes.for', { test: taskName(test), day: dateText(test.due) })}</p>{/if}

    <button type="submit" class="cf-btn cf-btn-primary cf-quick-save" disabled={!ready}>{t(`quick.save.${kind}`)}</button>
  </form>
</div>
