<script lang="ts">
  // One mark, new or being changed.
  import { untrack } from 'svelte';
  import { app } from '../../core/state.svelte.ts';
  import { grades, type MarkStart } from '../../core/gradesStore.svelte.ts';
  import { parseMark, SCALES, WEIGHTS, type MarkScale, type NewMark } from '../../core/grades.ts';
  import { dayKey } from '../../core/activity.ts';
  import { allSubjects, loadSubjects } from '../subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  let { mark, start, onSave, onCancel }: { mark?: NewMark; start?: MarkStart | null; onSave: (mark: NewMark) => Promise<void>; onCancel?: () => void } = $props();

  const uid = $props.id();
  loadSubjects();
  const number = (n: number) => n.toLocaleString(app.settings.uiLanguage, { maximumFractionDigits: 2, useGrouping: false });
  // The newest mark's scale and weight are the best guess for the next one.
  const last = untrack(() => [...grades.marks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]);
  let draft = $state(untrack(() => ({
    subject: mark?.subject ?? start?.subject ?? '',
    name: mark?.name ?? start?.name ?? '',
    value: mark ? number(mark.value) : '',
    scale: (mark?.scale ?? last?.scale ?? 'marks') as MarkScale,
    weight: mark?.weight ?? 1,
    date: mark?.date ?? start?.date ?? dayKey(new Date()),
    oral: mark?.oral ?? false
  })));
  // The test it was opened for gets the first mark only.
  let test = untrack(() => start?.test);
  let wrong = $state(false);
  let valueField = $state<HTMLInputElement>();

  const subjects = $derived(allSubjects().map((s) => s.name));
  const weights = $derived([...new Set([...WEIGHTS, draft.weight])].sort((a, b) => a - b));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const value = parseMark(draft.value, draft.scale);
    if (value === null) {
      wrong = true;
      valueField?.focus();
      return;
    }
    if (!draft.subject.trim()) return;
    const saved = { subject: draft.subject, name: draft.name, value, scale: draft.scale, weight: draft.weight, date: draft.date || dayKey(new Date()), ...(draft.oral ? { oral: true } : {}), ...(mark?.test ? { test: mark.test } : test ? { test } : {}) };
    if (mark) return onSave(saved);
    const typed = draft.value;
    // Before the save, or it would wipe what is typed while it runs.
    test = undefined;
    draft.name = '';
    draft.value = '';
    valueField?.focus();
    await onSave(saved).catch((error: unknown) => {
      draft.name ||= saved.name;
      draft.value ||= typed;
      throw error;
    });
  }
</script>

<form class="cf-gradeform" onsubmit={save}>
  <label class="cf-field cf-gradeform-wide"><span>{t('grades.subject')}</span><input type="text" maxlength="60" list="{uid}-subjects" autocomplete="off" bind:value={draft.subject} /></label>
  <datalist id="{uid}-subjects">{#each subjects as s (s)}<option value={s}></option>{/each}</datalist>
  <label class="cf-field"><span>{t('grades.mark')}</span><input type="text" autocomplete="off" maxlength="8" placeholder={t(`grades.example.${draft.scale}`)} bind:this={valueField} bind:value={draft.value} oninput={() => (wrong = false)} aria-invalid={wrong} aria-describedby={wrong ? `${uid}-wrong` : undefined} /></label>
  <label class="cf-field"><span>{t('grades.scale')}</span>
    <select bind:value={draft.scale} onchange={() => (wrong = false)}>{#each SCALES as s (s)}<option value={s}>{t(`grades.scale.${s}`)}</option>{/each}</select>
  </label>
  {#if wrong}<p class="cf-gradeform-wide cf-gradeform-wrong" id="{uid}-wrong" role="alert">{t(`grades.wrong.${draft.scale}`)}</p>{/if}
  <label class="cf-field"><span>{t('grades.weight')}</span>
    <select bind:value={draft.weight}>{#each weights as w (w)}<option value={w}>{w === 1 ? t('grades.once') : t('grades.times', { n: number(w) })}</option>{/each}</select>
  </label>
  <label class="cf-field"><span>{t('grades.date')}</span><input type="date" bind:value={draft.date} /></label>
  <label class="check cf-gradeform-wide"><input type="checkbox" bind:checked={draft.oral} />{t('grades.oral')}</label>
  <label class="cf-field cf-gradeform-wide"><span>{t('grades.name')}</span><input type="text" maxlength="80" autocomplete="off" placeholder={t('grades.nameExample')} bind:value={draft.name} /></label>
  <div class="cf-actions cf-gradeform-wide">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!draft.subject.trim() || !draft.value.trim()}>{mark ? t('common.save') : t('grades.add')}</button>
    {#if onCancel}<button type="button" class="cf-btn cf-btn-ghost" onclick={onCancel}>{t('common.cancel')}</button>{/if}
  </div>
</form>
