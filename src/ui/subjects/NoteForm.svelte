<script lang="ts">
  // A note for one lesson, written where the lesson is open.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { addNote, testFor } from '../../core/subjectNotes.ts';
  import { changeSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { taskName } from '../homework/plan.ts';
  import AddPhoto from '../photos/AddPhoto.svelte';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { subject, day, onDone }: { subject: string; day: string; onDone: () => void } = $props();

  const today = $derived(dayKey(new Date(clock.now)));
  let text = $state('');
  let photos = $state<string[]>([]);
  let shrinking = $state(false);
  let saving = $state(false);
  let link = $state(true);
  const found = $derived(text.trim() ? testFor({ subject, text }, homework.tasks, today) : null);
  const ready = $derived(!shrinking && !saving && (text.trim() !== '' || photos.length > 0));

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!ready) return;
    saving = true;
    try {
      // What is written about a lesson to come is from today.
      const note = { subject, text, date: day < today ? day : today, ...(link && found ? { test: found.id } : {}), ...(photos.length > 0 ? { photos: $state.snapshot(photos) } : {}) };
      await changeSubjectNotes((all) => addNote(all, note));
      showToast(t('snotes.saved'));
      onDone();
    } finally {
      saving = false;
    }
  }
</script>

<form class="cf-note-new" onsubmit={save}>
  <div class="cf-note-line">
    <textarea rows="3" maxlength="1000" {@attach (el) => el.focus({ preventScroll: true })} aria-label={t('snotes.text')} placeholder={t('snotes.example')} readonly={saving} bind:value={text}></textarea>
    <AddPhoto bind:ids={photos} bind:busy={shrinking} />
  </div>
  {#if photos.length > 0}<PhotoStrip ids={photos} onremove={(id) => (photos = photos.filter((x) => x !== id))} />{/if}
  {#if found}<label class="check"><input type="checkbox" bind:checked={link} />{t('snotes.about', { test: taskName(found), day: dateText(found.due) })}</label>{/if}
  <div class="cf-actions">
    <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready}>{t('snotes.add')}</button>
    <button type="button" class="cf-btn cf-btn-ghost" onclick={onDone}>{t('common.cancel')}</button>
  </div>
</form>
