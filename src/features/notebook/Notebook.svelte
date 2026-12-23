<script lang="ts">
  // One notebook: its pages, newest first.
  import { isEmptyPage, notebooks, searchPages, termsOf } from '../../core/pages.ts';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import { addOwnCards } from '../../core/ownCardsStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import PageList from '../../ui/notebook/PageList.svelte';
  import { startPage } from '../../ui/notebook/start.ts';
  import { shortSubject, subjectColor } from '../../ui/subjects/color.svelte.ts';
  import { allSubjects, loadSubjects } from '../../ui/subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  let { subjectId }: { subjectId: string } = $props();
  void loadPages().catch(() => {});
  loadSubjects();
  let query = $state('');
  const pages = $derived(notebooks(notePages.pages.filter((p) => !isEmptyPage(p))).find((b) => b.key === subjectId)?.pages ?? []);
  const name = $derived(allSubjects().find((s) => s.key === subjectId)?.name ?? pages[0]?.subject ?? subjectId);
  const terms = $derived(pages.flatMap(termsOf));

  async function toCards() {
    const { added } = await addOwnCards(terms, name);
    showToast(added === 0 ? t('formulas.cardsThere') : t(added === 1 ? 'formulas.cardsAddedOne' : 'formulas.cardsAdded', { n: added, deck: name }));
  }
</script>

<section class="stack cf-notebooks">
  <p class="cf-testplan-back"><a href="#/notebook">{t('pages.all')}</a></p>
  <div class="cf-book-head" style={subjectColor(name)}>
    <span class="cf-book-code" aria-hidden="true">{shortSubject(name)}</span>
    <div><h1>{name}</h1><p>{t(pages.length === 1 ? 'pages.countOne' : 'pages.count', { n: pages.length })}</p></div>
  </div>
  <div class="cf-actions">
    <button type="button" class="cf-btn cf-btn-primary" onclick={() => void startPage(name)}>{t('pages.new')}</button>
    {#if terms.length > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => void toCards()}>{t(terms.length === 1 ? 'pages.termsToCardsOne' : 'pages.termsToCards', { n: terms.length })}</button>{/if}
  </div>
  {#if pages.length > 6}
    <label class="library-search"><span class="sr-only">{t('pages.search')}</span><input type="search" bind:value={query} placeholder={t('pages.search')} /></label>
  {/if}
  {#if pages.length > 0}<PageList pages={query.trim() ? searchPages(pages, query) : pages} />
  {:else if notePages.loaded}<p>{t('pages.emptyBook')}</p>{/if}
</section>
