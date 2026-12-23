<script lang="ts">
  // All notebooks: one per subject, in its colour.
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { isEmptyPage, notebooks, searchPages } from '../../core/pages.ts';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import { dayKey } from '../../core/activity.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import PageList from '../../ui/notebook/PageList.svelte';
  import { bookHref, startPage, startSummary, writtenOn } from '../../ui/notebook/start.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import { shortSubject, subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { allSubjects, loadSubjects } from '../../ui/subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadPages().catch(() => (blocked = true));
  void loadTasks().catch(() => {});
  loadSubjects();

  let query = $state('');
  let other = $state('');
  const today = $derived(dayKey(new Date(clock.now)));
  const pages = $derived(notePages.pages.filter((p) => !isEmptyPage(p)));
  const books = $derived(notebooks(pages));
  const without = $derived(allSubjects().filter((s) => !books.some((b) => b.key === s.key)));
  const found = $derived(query.trim() ? searchPages(pages, query) : null);
  /** The next test without a summary. */
  const next = $derived(homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today && !pages.some((p) => p.test === x.id)).sort((a, b) => a.due.localeCompare(b.due))[0]);
</script>

<section class="stack cf-notebooks">
  <div class="page-head"><div class="page-title-group"><h1>{t('pages.title')}</h1><p class="muted page-intro">{t('pages.intro')}</p></div></div>
  {#if blocked}
    <p role="alert">{t('pages.blocked')}</p>
  {:else if notePages.loaded}
    {#if pages.length > 3}
      <label class="library-search"><span class="sr-only">{t('pages.search')}</span><input type="search" bind:value={query} placeholder={t('pages.search')} /></label>
    {/if}
    {#if found}
      {#if found.length > 0}<PageList pages={found} named />{:else}<p role="status">{t('pages.none')}</p>{/if}
    {:else}
      {#if next}
        <p class="cf-pages-next"><span>{t('pages.nextTest', { test: taskName(next) })}</span> <button type="button" class="cf-btn cf-btn-secondary" onclick={() => void startSummary(next)}>{t('pages.summary')}</button></p>
      {/if}
      {#if books.length > 0}
        <ul class="cf-books">
          {#each books as b (b.key)}
            <li style={subjectColor(b.subject)}>
              <a href={bookHref(b.subject)} data-testid="notebook">
                <span class="cf-book-code" aria-hidden="true">{shortSubject(b.subject)}</span>
                <span class="cf-book-name">{b.subject}</span>
                <span class="cf-book-count">{t(b.pages.length === 1 ? 'pages.countOne' : 'pages.count', { n: b.pages.length })}, {writtenOn(b.pages[0]!, today)}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
      <section aria-labelledby="book-new">
        <h2 id="book-new">{t(books.length > 0 ? 'pages.newBook' : 'pages.firstBook')}</h2>
        {#if without.length > 0}
          <div class="cf-book-pick">{#each without as s (s.key)}<button type="button" style={subjectColor(s.name)} onclick={() => void startPage(s.name)}><span class="cf-dot" aria-hidden="true"></span>{s.name}</button>{/each}</div>
        {/if}
        <form class="cf-book-other" onsubmit={(e) => { e.preventDefault(); if (other.trim()) void startPage(other); }}>
          <label class="cf-field"><span>{t(without.length > 0 ? 'pages.otherSubject' : 'grades.subject')}</span><input type="text" maxlength="60" autocomplete="off" bind:value={other} /></label>
          <button type="submit" class="cf-btn cf-btn-secondary" disabled={!other.trim()}>{t('pages.start')}</button>
        </form>
      </section>
      {#if pages.length > 1}
        <section aria-labelledby="book-last"><h2 id="book-last">{t('pages.last')}</h2><PageList pages={books.flatMap((b) => b.pages).sort((a, b) => b.changedAt.localeCompare(a.changedAt)).slice(0, 5)} named /></section>
      {/if}
    {/if}
  {/if}
</section>
