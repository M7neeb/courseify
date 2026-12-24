<script lang="ts">
  // Notes to read: those about a test, or whichever are handed in.
  import type { SubjectNote } from '../../core/subjectNotes.ts';
  import { byDate } from '../../core/subjectNotes.ts';
  import { loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { t } from '../../i18n/i18n.ts';

  /** `inLesson`: all of one subject, inside something with a heading of its own. */
  let { test, notes, title = false, inLesson = false }: { test?: string; notes?: SubjectNote[]; title?: boolean; inLesson?: boolean } = $props();
  void loadSubjectNotes().catch(() => {});
  const shown = $derived(notes ?? byDate(subjectNotes.notes.filter((n) => test !== undefined && n.test === test)));
</script>

{#if shown.length > 0}
  <div class="cf-notelines" data-testid="note-lines">
    {#if title}<svelte:element this={inLesson ? 'h4' : 'h2'}>{t('snotes.title')}</svelte:element>{/if}
    <ul>{#each shown as n (n.id)}<li><span>{n.text || t('photo.title')}</span> <span class="cf-muted cf-small">{notes && !inLesson ? `${n.subject}, ` : ''}{dateText(n.date)}</span>{#if title && n.photos}<PhotoStrip ids={n.photos} deck={n.subject} />{/if}</li>{/each}</ul>
  </div>
{/if}
