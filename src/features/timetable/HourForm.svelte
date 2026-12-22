<script lang="ts">
  // One lesson of the timetable, new or being changed.
  import { untrack } from 'svelte';
  import { grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import type { NewLesson } from '../../core/timetable.ts';
  import { timetable } from '../../core/timetableStore.svelte.ts';
  import { weekdayName } from '../../ui/homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  let { hour, onSave, onCancel, onDelete }: { hour?: NewLesson; onSave: (hour: NewLesson) => Promise<void>; onCancel?: () => void; onDelete?: () => void } = $props();

  const uid = $props.id();
  void loadMarks().catch(() => {});
  void loadTasks().catch(() => {});

  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  // The next lesson usually starts where the last one ended and lasts as long.
  const last = untrack(() => [...timetable.hours].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]);
  const after = (start: string, end: string) => clock(Math.min(23 * 60 + 59, minutes(end) + (minutes(end) - minutes(start))));
  let draft = $state<NewLesson>(untrack(() => ({ day: hour?.day ?? last?.day ?? 1, start: hour?.start ?? last?.end ?? '08:00', end: hour?.end ?? (last ? after(last.start, last.end) : '09:30'), subject: hour?.subject ?? '', room: hour?.room ?? '' })));
  let subjectField = $state<HTMLInputElement>();
  const subjects = $derived([...new Set([...timetable.hours, ...homework.tasks, ...grades.marks].map((x) => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
  const backwards = $derived(!!draft.start && !!draft.end && draft.end <= draft.start);
  const ready = $derived(!!draft.subject.trim() && !!draft.start && !!draft.end && !backwards);

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    const saved = { ...draft };
    if (hour) return onSave(saved);
    // Before the save, or it would undo a day picked while it runs.
    draft = { day: saved.day, start: saved.end, end: after(saved.start, saved.end), subject: '', room: saved.room };
    subjectField?.focus();
    await onSave(saved);
  }
</script>

<form class="cf-gradeform" onsubmit={save}>
  <label class="cf-field"><span>{t('timetable.day')}</span>
    <select bind:value={draft.day}>{#each [1, 2, 3, 4, 5, 6, 7] as d (d)}<option value={d}>{weekdayName(d)}</option>{/each}</select>
  </label>
  <label class="cf-field"><span>{t('timetable.room')}</span><input type="text" maxlength="30" autocomplete="off" bind:value={draft.room} /></label>
  <label class="cf-field"><span>{t('timetable.from')}</span><input type="time" required bind:value={draft.start} /></label>
  <label class="cf-field"><span>{t('timetable.to')}</span><input type="time" required bind:value={draft.end} aria-invalid={backwards} aria-describedby={backwards ? `${uid}-wrong` : undefined} /></label>
  {#if backwards}<p class="cf-gradeform-wide cf-gradeform-wrong" id="{uid}-wrong" role="alert">{t('timetable.backwards')}</p>{/if}
  <label class="cf-field cf-gradeform-wide"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:this={subjectField} bind:value={draft.subject} /></label>
  <datalist id="{uid}-subjects">{#each subjects as s (s)}<option value={s}></option>{/each}</datalist>
  <div class="cf-actions cf-gradeform-wide">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{hour ? t('common.save') : t('homework.add')}</button>
    {#if onCancel}<button type="button" class="cf-btn cf-btn-ghost" onclick={onCancel}>{t('common.cancel')}</button>{/if}
    {#if onDelete}<button type="button" class="cf-link cf-task-delete" onclick={onDelete}>{t('mycards.delete')}</button>{/if}
  </div>
</form>
