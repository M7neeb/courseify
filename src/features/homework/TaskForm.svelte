<script lang="ts">
  // One task, new or being changed.
  import { untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { grades, loadMarks } from '../../core/gradesStore.svelte.ts';
  import { dayAfter, type NewTask } from '../../core/homework.ts';
  import { app } from '../../core/state.svelte.ts';
  import { nextLessonDay } from '../../core/timetable.ts';
  import { loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task, onSave, onCancel, onDelete }: { task?: NewTask; onSave: (task: NewTask) => Promise<void>; onCancel?: () => void; onDelete?: () => void } = $props();

  const uid = $props.id();
  void loadMarks().catch(() => {});
  void loadTimetable().catch(() => {});
  const tomorrow = () => dayAfter(dayKey(new Date()));
  let draft = $state(untrack(() => ({ subject: task?.subject ?? '', text: task?.text ?? '', kind: task?.kind ?? ('homework' as NewTask['kind']), due: task?.due ?? tomorrow() })));
  let textField = $state<HTMLInputElement>();
  const subjects = $derived([...new Set([...homework.tasks, ...grades.marks, ...timetable.hours].map((x) => x.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
  // Homework is mostly due in the next lesson. A day the learner picked stays.
  let picked = $state(untrack(() => task !== undefined));
  const next = $derived(nextLessonDay(timetable.hours, draft.subject, dayKey(new Date()), app.settings.schoolBack));
  function suggestDay() {
    if (!picked && draft.kind === 'homework') draft.due = next ?? tomorrow();
  }
  const ready = $derived(!!draft.due && !!(draft.text.trim() || (draft.kind === 'test' && draft.subject.trim())));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    await onSave({ ...draft });
    if (task) return;
    draft.text = '';
    picked = false;
    textField?.focus();
  }
</script>

<form class="cf-gradeform" onsubmit={save}>
  <fieldset class="cf-gradeform-wide cf-task-kind">
    <legend class="sr-only">{t('homework.kind')}</legend>
    {#each ['homework', 'test'] as const as kind (kind)}
      <label class="check"><input type="radio" name="{uid}-kind" value={kind} bind:group={draft.kind} />{t(`homework.kind.${kind}`)}</label>
    {/each}
  </fieldset>
  <label class="cf-field cf-gradeform-wide"><span>{t(draft.kind === 'test' ? 'homework.topic' : 'homework.text')}</span><input type="text" maxlength="200" autocomplete="off" placeholder={t(draft.kind === 'test' ? 'homework.topicExample' : 'homework.textExample')} bind:this={textField} bind:value={draft.text} /></label>
  <label class="cf-field"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:value={draft.subject} oninput={suggestDay} /></label>
  <datalist id="{uid}-subjects">{#each subjects as s (s)}<option value={s}></option>{/each}</datalist>
  <label class="cf-field"><span>{t(draft.kind === 'test' ? 'homework.on' : 'homework.due')}</span><input type="date" required bind:value={draft.due} oninput={() => (picked = true)} /></label>
  {#if draft.kind === 'homework' && next && next === draft.due}<p class="cf-gradeform-wide cf-muted cf-small">{t('homework.nextLesson', { subject: draft.subject.trim() })}</p>{/if}
  <div class="cf-actions cf-gradeform-wide">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{task ? t('common.save') : t('homework.add')}</button>
    {#if onCancel}<button type="button" class="cf-btn cf-btn-ghost" onclick={onCancel}>{t('common.cancel')}</button>{/if}
    {#if onDelete}<button type="button" class="cf-link cf-task-delete" onclick={onDelete}>{t('mycards.delete')}</button>{/if}
  </div>
</form>
