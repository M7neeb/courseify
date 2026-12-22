<script lang="ts">
  // My notes: every note, own explanation and saved lesson from all courses, with a search.
  import { app, displayTitle, showToast, updateProgress } from '../../core/state.svelte.ts';
  import { collectNotes, filterNotes, notesText, type NoteKind } from '../../core/notes.ts';
  import { downloadText } from '../../core/download.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import SubjectNotes from '../../ui/subjects/SubjectNotes.svelte';
  import { t } from '../../i18n/i18n.ts';

  const KINDS: NoteKind[] = ['all', 'notes', 'saved'];
  let kind = $state<NoteKind>('all');
  let query = $state('');

  const all = $derived(collectNotes(app.courses, app.progress, displayTitle));
  const shown = $derived(filterNotes(all, kind, query));

  function unsave(courseId: string, lessonId: string) {
    void updateProgress(courseId, (p) => {
      p.bookmarks = (p.bookmarks ?? []).filter((id) => id !== lessonId);
    });
  }

  async function copy() {
    showToast((await copyText(notesText(shown, t('mynotes.savedTag')))) ? t('mynotes.copied') : t('mynotes.copyFailed'));
  }
</script>

<section class="stack">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('mynotes.title')}</h1>
      <p class="muted page-intro">{t('mynotes.intro')}</p>
    </div>
  </div>

  <SubjectNotes />

  {#if all.length === 0}
    <div class="empty-state">
      <p class="lead">{t('mynotes.empty')}</p>
      <p>{t('mynotes.emptyHint')}</p>
    </div>
  {:else}
    <div class="cf-mynotes-tools">
      <label class="library-search">
        <span class="sr-only">{t('mynotes.search')}</span>
        <input type="search" bind:value={query} placeholder={t('mynotes.search')} />
      </label>
      <div class="cf-segmented" role="group" aria-label={t('mynotes.show')}>
        {#each KINDS as k (k)}<button type="button" aria-pressed={kind === k} onclick={() => (kind = k)}>{t('mynotes.kind.' + k)}</button>{/each}
      </div>
    </div>

    {#each shown as group (group.courseId)}
      <section class="cf-mynotes-course" aria-labelledby="mynotes-{group.courseId}">
        <h2 id="mynotes-{group.courseId}">{group.title}</h2>
        <ul>
          {#each group.entries as e (e.lessonId)}
            <li data-testid="note-entry">
              <div class="cf-mynotes-head">
                <h3><a href="#/course/{encodeURIComponent(group.courseId)}/{encodeURIComponent(e.lessonId)}">{e.lesson}</a></h3>
                {#if e.saved}<button type="button" class="cf-link" aria-label={t('mynotes.unsaveLabel', { lesson: e.lesson })} onclick={() => unsave(group.courseId, e.lessonId)}>{t('mynotes.unsave')}</button>{/if}
              </div>
              <p class="muted small">{e.unit}</p>
              {#if e.note}<p class="cf-mynotes-text">{e.note}</p>{/if}
              {#if e.explain}<p class="muted small">{t('mynotes.explain')}</p><p class="cf-mynotes-text">{e.explain}</p>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {:else}
      <p role="status">{t('mynotes.none')}</p>
    {/each}

    {#if shown.length > 0}
      <div class="row">
        <button type="button" class="btn" onclick={copy}>{t('mynotes.copy')}</button>
        <button type="button" class="btn" onclick={() => downloadText('courseify-notes.md', notesText(shown, t('mynotes.savedTag')))}>{t('mynotes.download')}</button>
      </div>
    {/if}
  {/if}
</section>
