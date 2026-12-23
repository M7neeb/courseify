<script lang="ts">
  // The notebooks, one of them, or a page in it.
  import { untrack } from 'svelte';
  import { loadPages, notePages } from '../../core/pagesStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import Notebook from './Notebook.svelte';
  import Notebooks from './Notebooks.svelte';
  import PageEditor from './PageEditor.svelte';

  let { subject, page }: { subject?: string; page?: string } = $props();
  let blocked = $state(false);
  void loadPages().catch(() => (blocked = true));
  /** The page as it was when it was opened; the editor keeps up with changes by itself. */
  const opened = $derived.by(() => {
    if (!page || !notePages.loaded) return null;
    return untrack(() => notePages.pages.find((p) => p.id === page) ?? null);
  });
</script>

{#if blocked}<h1>{t('pages.title')}</h1><p role="alert">{t('pages.blocked')}</p>
{:else if page}
  {#if opened}{#key opened.id}<PageEditor page={opened} />{/key}
  {:else if notePages.loaded}<h1>{t('pages.gone')}</h1><p><a href="#/notebook">{t('pages.all')}</a></p>{/if}
{:else if subject !== undefined}<Notebook subjectId={subject} />
{:else}<Notebooks />{/if}
