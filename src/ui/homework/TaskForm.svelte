<script lang="ts">
  // One task, new or being changed.
  import { untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter, type NewTask } from '../../core/homework.ts';
  import { activeCourses, app, displayTitle, getCourse } from '../../core/state.svelte.ts';
  import { courseFor } from '../../core/courseMatch.ts';
  import { fetchedLessons } from '../../core/schoolStore.svelte.ts';
  import { nextLessonDay } from '../../core/timetable.ts';
  import { timetable } from '../../core/timetableStore.svelte.ts';
  import { allSubjects, loadSubjects } from '../subjects/list.ts';
  import type { Hard } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task, day, onSave, onCancel, onDelete }: { task?: NewTask; day?: string; onSave: (task: NewTask) => Promise<void>; onCancel?: () => void; onDelete?: () => void } = $props();

  const uid = $props.id();
  loadSubjects();
  const tomorrow = () => dayAfter(dayKey(new Date()));
  let draft = $state(untrack(() => ({ subject: task?.subject ?? '', text: task?.text ?? '', kind: task?.kind ?? ('homework' as NewTask['kind']), due: task?.due ?? day ?? tomorrow() })));
  // A test from school has no course yet; when one of the learner's fits, it is filled in.
  const guess = untrack(() => (task?.kind === 'test' && !task.study ? courseFor(task.subject || task.text, activeCourses().filter((c) => c.modules.length > 0)) : null));
  let hard = $state<Hard | 0>(untrack(() => task?.hard ?? 0));
  let courseId = $state(untrack(() => task?.study?.courseId ?? guess?.id ?? ''));
  let units = $state<string[]>(untrack(() => [...(task?.study?.moduleIds ?? guess?.modules.map((m) => m.id) ?? [])]));
  // A test planned with a course that is archived now keeps it.
  const courses = $derived([...activeCourses(), ...[getCourse(courseId)].flatMap((c) => (c && app.meta[c.id]?.archived ? [c] : []))].filter((c) => c.modules.length > 0));
  const course = $derived(courses.find((c) => c.id === courseId));
  const allUnits = $derived(!!course && course.modules.every((m) => units.includes(m.id)));
  let textField = $state<HTMLInputElement>();
  const subjects = $derived(allSubjects().map((s) => s.name));
  // Homework is mostly due in the next lesson. A day the learner picked stays.
  let picked = $state(untrack(() => task !== undefined || day !== undefined));
  const next = $derived.by(() => {
    const today = dayKey(new Date());
    const subject = draft.subject.trim().toLocaleLowerCase();
    for (let i = 1; subject && i <= 21; i++) {
      const day = dayAfter(today, i);
      if (fetchedLessons(day)?.some((l) => l.state !== 'cancelled' && l.subject.toLocaleLowerCase() === subject)) return day;
    }
    return nextLessonDay(timetable.hours, draft.subject, today, app.settings.schoolBack);
  });
  function suggestDay() {
    if (!picked && draft.kind === 'homework') draft.due = next ?? tomorrow();
  }
  const ready = $derived(!!draft.due && !!(draft.text.trim() || (draft.kind === 'test' && draft.subject.trim())));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    // The course may only be missing for now (in the trash): what was picked stays.
    const study = courseId && units.length > 0 ? { courseId, moduleIds: $state.snapshot(units) } : undefined;
    await onSave({ ...draft, ...(study ? { study } : {}), ...(draft.kind === 'homework' && hard ? { hard } : {}) });
    if (task) return;
    draft.text = '';
    units = [];
    courseId = '';
    hard = 0;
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
  {#if draft.kind === 'homework'}
    <label class="cf-field"><span>{t('homework.size')}</span>
      <select bind:value={hard}>
        <option value={0}>{t('homework.size.0')}</option>
        {#each [1, 2, 3] as const as n (n)}<option value={n}>{t(`homework.size.${n}`)}</option>{/each}
      </select>
    </label>
  {/if}
  {#if draft.kind === 'test' && courses.length > 0}
    <label class="cf-field cf-gradeform-wide"><span>{t('testplan.pickCourse')}</span>
      <select bind:value={courseId} onchange={() => (units = [])}>
        <option value="">{t('testplan.noCourse')}</option>
        {#each courses as c (c.id)}<option value={c.id}>{displayTitle(c)}</option>{/each}
      </select>
    </label>
    {#if course}
      <fieldset class="cf-gradeform-wide cf-task-units">
        <legend>{t('testplan.pickUnits')}</legend>
        {#if course.modules.length > 1}<label class="check"><input type="checkbox" checked={allUnits} onchange={(e) => (units = e.currentTarget.checked ? course.modules.map((m) => m.id) : [])} />{t('testplan.allUnits')}</label>{/if}
        {#each course.modules as m (m.id)}<label class="check"><input type="checkbox" value={m.id} bind:group={units} />{m.title}</label>{/each}
      </fieldset>
    {/if}
    <p class="cf-gradeform-wide cf-muted cf-small">{t(course && units.length === 0 ? 'testplan.pickHint' : 'testplan.hint')}</p>
  {/if}
  <div class="cf-actions cf-gradeform-wide">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{task ? t('common.save') : t('homework.add')}</button>
    {#if onCancel}<button type="button" class="cf-btn cf-btn-ghost" onclick={onCancel}>{t('common.cancel')}</button>{/if}
    {#if onDelete}<button type="button" class="cf-link cf-task-delete" onclick={onDelete}>{t('mycards.delete')}</button>{/if}
  </div>
</form>
