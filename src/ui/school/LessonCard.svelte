<script lang="ts">
  // One lesson: where and with whom, what is due in it, what was noted last, and homework or a note to write down.
  import { onMount, tick } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { addTask, type NewTask, type Task } from '../../core/homework.ts';
  import { changeTasks, homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { schoolCourses } from '../../core/schoolStore.svelte.ts';
  import { byDate } from '../../core/subjectNotes.ts';
  import { loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { subjectIn, subjectKey } from '../../core/subjects.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { motionMs } from '../motion.ts';
  import { dayName } from '../homework/days.ts';
  import TaskForm from '../homework/TaskForm.svelte';
  import TaskLine from '../homework/TaskLine.svelte';
  import RowButton from '../RowButton.svelte';
  import NoteForm from '../subjects/NoteForm.svelte';
  import NoteLines from '../subjects/NoteLines.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { allSubjects } from '../subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `onTask` opens a task to change it, where the page can do that. */
  let { lesson, onTask, onClose }: { lesson: SchoolLesson; onTask?: (task: Task) => void; onClose: () => void } = $props();
  for (const load of [loadSubjectNotes, loadTasks]) void load().catch(() => {});

  const uid = $props.id();
  let card = $state<HTMLElement>();
  const show = (el: Element | null | undefined) => el?.scrollIntoView({ block: 'nearest', behavior: motionMs(1) ? 'smooth' : 'auto' });
  onMount(() => show(card));

  let writing = $state<'' | 'homework' | 'note'>('');
  async function write(what: 'homework' | 'note') {
    writing = what;
    await tick();
    // Down to its save button.
    show(card?.querySelector('form'));
  }
  async function save(task: NewTask) {
    await changeTasks((all) => addTask(all, task));
    writing = '';
    showToast(t('homework.added', { day: dayName(task.due, dayKey(new Date())) }));
  }

  const key = $derived(subjectKey(lesson.subject));
  const due = $derived(homework.tasks.filter((x) => x.due === lesson.day && subjectKey(x.subject) === key));
  const notes = $derived(byDate(subjectNotes.notes.filter((n) => subjectKey(n.subject) === key && n.date <= lesson.day)).slice(0, 2));
  const rooms = $derived(schoolCourses().filter((c) => subjectIn(c.name, allSubjects()) === lesson.subject));
  const place = $derived([lesson.room ? t('timetable.inRoom', { room: lesson.room }) : '', lesson.teacher ?? ''].filter(Boolean).join(', '));
</script>

<section class="cf-lesson-open {lesson.state ?? ''}" style={subjectColor(lesson.subject)} aria-labelledby="{uid}-title" bind:this={card} data-testid="lesson-open">
  <header>
    <h3 id="{uid}-title">{lesson.subject}</h3>
    <RowButton icon="close" label={t('keys.closeButton')} onclick={onClose} />
    <p>{lesson.start}–{lesson.end}{place ? `, ${place}` : ''}</p>
    {#if lesson.state}<p><strong>{t(`times.${lesson.state}`)}</strong></p>{/if}
    {#if lesson.note}<p>{lesson.note}</p>{/if}
  </header>
  {#if due.length > 0}
    <div class="cf-lesson-due">
      <h4>{t('calendar.dueHere')}</h4>
      {#each due as task (task.id)}<TaskLine {task}>{#if onTask}<span class="cf-grades-do"><RowButton icon="edit" label={t('mycards.editLabel', { card: task.text || task.subject })} onclick={() => onTask(task)} /></span>{/if}</TaskLine>{/each}
    </div>
  {/if}
  <NoteLines {notes} title inLesson />
  {#if writing === 'homework'}<TaskForm subject={lesson.subject} after={lesson.day} onSave={save} onCancel={() => (writing = '')} />
  {:else if writing === 'note'}<NoteForm subject={lesson.subject} day={lesson.day} onDone={() => (writing = '')} />
  {:else}
  <div class="cf-actions">
    <button type="button" class="cf-btn cf-btn-primary" onclick={() => write('homework')}>{t('calendar.addHomework')}</button>
    <button type="button" class="cf-btn cf-btn-secondary" onclick={() => write('note')}>{t('snotes.text')}</button>
    <a class="cf-btn cf-btn-ghost" href="#/subjects/{encodeURIComponent(key)}">{t('calendar.toSubject')}</a>
    {#each rooms.slice(0, 1) as c (c.id)}<a class="cf-btn cf-btn-ghost" href={c.link} target="_blank" rel="noreferrer">{t('rooms.open')}</a>{/each}
  </div>
  {/if}
</section>
