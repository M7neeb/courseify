<script lang="ts">
  // One calendar entry, new or being changed.
  import { onMount, untrack } from 'svelte';
  import { REPEATS, type CalendarEvent, type EventRepeat, type NewEvent } from '../../core/events.ts';
  import { t } from '../../i18n/i18n.ts';

  let { event, day, onSave, onCancel, onDelete, onSkip, start = '' }: { event?: CalendarEvent; day: string; start?: string; onSave: (event: NewEvent) => Promise<void>; onCancel: () => void; onDelete?: () => void; onSkip?: () => void } = $props();

  let draft = $state(
    untrack(() => ({ title: event?.title ?? '', date: event?.date ?? day, end: event?.end ?? '', start: event?.start ?? start, endTime: event?.endTime ?? '', note: event?.note ?? '', repeat: (event?.repeat ?? '') as EventRepeat | '', until: event?.until ?? '', free: event?.free ?? false }))
  );
  const more = untrack(() => !!(event?.end || event?.repeat || event?.note));
  let titleField = $state<HTMLInputElement>();
  onMount(() => titleField?.focus());

  const long = $derived(!!draft.end && draft.end > draft.date);
  const wrong = $derived.by(() => {
    if (draft.end && draft.end < draft.date) return t('calendar.endsBefore');
    if (draft.start && draft.endTime && !long && draft.endTime <= draft.start) return t('calendar.timeBefore');
    if (draft.repeat && draft.until && draft.until < draft.date) return t('calendar.endsBefore');
    return '';
  });
  const ready = $derived(!!draft.title.trim() && !!draft.date && !wrong);
  let busy = $state(false);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    busy = true;
    const { repeat, ...rest } = $state.snapshot(draft);
    await onSave({ ...rest, ...(repeat ? { repeat } : {}) }).finally(() => (busy = false));
  }
</script>

<form class="cf-gradeform cf-cal-form" onsubmit={save}>
  <label class="cf-field cf-gradeform-wide"><span>{t('calendar.what')}</span><input type="text" maxlength="120" autocomplete="off" placeholder={t('calendar.whatExample')} bind:this={titleField} bind:value={draft.title} /></label>
  <label class="cf-field cf-gradeform-wide"><span>{t('calendar.date')}</span><input type="date" required bind:value={draft.date} /></label>
  <label class="cf-field"><span>{t('calendar.starts')}</span><input type="time" bind:value={draft.start} /></label>
  <label class="cf-field"><span>{t('calendar.ends')}</span><input type="time" disabled={!draft.start} bind:value={draft.endTime} /></label>
  <p class="cf-gradeform-wide cf-muted cf-small">{t('calendar.timeHint')}</p>
  <label class="check cf-gradeform-wide"><input type="checkbox" bind:checked={draft.free} />{t('calendar.free')}</label>
  <details class="cf-gradeform-wide" open={more}>
    <summary>{t('calendar.more')}</summary>
    <div class="cf-gradeform">
      <label class="cf-field cf-gradeform-wide"><span>{t('calendar.lastDay')}</span><input type="date" min={draft.date} bind:value={draft.end} /></label>
      <label class="cf-field"><span>{t('calendar.repeat')}</span>
        <select bind:value={draft.repeat}>
          <option value="">{t('calendar.repeat.never')}</option>
          {#each REPEATS as r (r)}<option value={r}>{t(`calendar.repeat.${r}`)}</option>{/each}
        </select>
      </label>
      <label class="cf-field"><span>{t('calendar.until')}</span><input type="date" min={draft.date} disabled={!draft.repeat} bind:value={draft.until} /></label>
      <label class="cf-field cf-gradeform-wide"><span>{t('calendar.note')}</span><textarea rows="2" maxlength="1000" bind:value={draft.note}></textarea></label>
    </div>
  </details>
  {#if wrong}<p class="cf-gradeform-wide cf-gradeform-wrong" role="alert">{wrong}</p>{/if}
  <div class="cf-actions cf-gradeform-wide">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready || busy}>{event ? t('common.save') : t('homework.add')}</button>
    <button type="button" class="cf-btn cf-btn-ghost" onclick={onCancel}>{t('common.cancel')}</button>
  </div>
  {#if onDelete}
    <div class="cf-actions cf-gradeform-wide">
      {#if onSkip}<button type="button" class="cf-link" onclick={onSkip}>{t('calendar.deleteOne')}</button>{/if}
      <button type="button" class="cf-link" onclick={onDelete}>{t(onSkip ? 'calendar.deleteAll' : 'mycards.delete')}</button>
    </div>
  {/if}
</form>
