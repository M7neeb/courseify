<script lang="ts">
  // Notes to read: those about a test, or whichever are handed in.
  import type { SubjectNote } from '../../core/subjectNotes.ts';
  import { byDate } from '../../core/subjectNotes.ts';
  import { loadSubjectNotes, subjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  let { test, notes, title = false }: { test?: string; notes?: SubjectNote[]; title?: boolean } = $props();
  void loadSubjectNotes().catch(() => {});
  const shown = $derived(notes ?? byDate(subjectNotes.notes.filter((n) => test !== undefined && n.test === test)));
</script>

{#if shown.length > 0}
  <div class="cf-notelines" data-testid="note-lines">
    {#if title}<h2>{t('snotes.title')}</h2>{/if}
    <ul>{#each shown as n (n.id)}<li><span>{n.text}</span> <span class="cf-muted cf-small">{notes ? `${n.subject}, ` : ''}{dateText(n.date)}</span></li>{/each}</ul>
  </div>
{/if}
