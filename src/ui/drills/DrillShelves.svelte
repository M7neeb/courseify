<script lang="ts">
  // All drills to pick from: what fits a coming test and what was practised last on top, then by
  // topic, with a search.
  import { onMount, untrack } from 'svelte';
  import { DRILL_SHELVES, drillWords, languageDrillsFor, mixOf, type DrillShelf } from '../../core/places.ts';
  import { drillsFor } from '../../core/practiceTest.ts';
  import { dayKey } from '../../core/activity.ts';
  import { drillStats, statFor } from '../../core/drillsStore.svelte.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { taskName } from '../homework/plan.ts';
  import { t } from '../../i18n/i18n.ts';

  void loadTasks().catch(() => {});
  const SHELVES = Object.keys(DRILL_SHELVES) as DrillShelf[];
  let query = $state('');
  let { start = '' }: { /** The topic to begin with. */ start?: DrillShelf | '' } = $props();
  let only = $state<DrillShelf | ''>(untrack(() => start));
  let filter = $state<HTMLElement>();
  // On a phone the row of topics is wider than the screen.
  onMount(() => {
    if (!start) return;
    const show = () => filter?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    show();
    // The names get narrower or wider once the theme's own type is there.
    void document.fonts?.ready.then(show);
  });

  const name = (id: string) => t(id === 'graph' ? 'graph.plotter' : `drill.${id}.name`);
  const about = (id: string) => t(id === 'graph' ? 'graph.plotterDesc' : `drill.${id}.desc`);
  const words = $derived(query.toLocaleLowerCase().split(/\s+/).filter(Boolean));
  const fits = (id: string) => words.every((w) => `${name(id)} ${about(id)} ${drillWords(id)}`.toLocaleLowerCase().includes(w));
  const shelves = $derived(SHELVES.filter((s) => !only || s === only).map((shelf) => ({ shelf, ids: DRILL_SHELVES[shelf].filter(fits) })).filter((s) => s.ids.length > 0));

  const today = $derived(dayKey(new Date(clock.now)));
  /** The next test that some drill can help with. */
  const forTest = $derived.by(() => {
    for (const test of homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today).sort((a, b) => a.due.localeCompare(b.due))) {
      const ids = [...new Set([test.text, ...(test.topics ?? []).map((x) => x.name)].flatMap((x) => [...languageDrillsFor(x), ...drillsFor(x)]))].slice(0, 4);
      if (ids.length > 0) return { test, ids };
    }
    return null;
  });
  const recent = $derived(
    Object.entries(drillStats.stats)
      .filter(([id, s]) => s.last && SHELVES.some((x) => DRILL_SHELVES[x].includes(id)))
      .sort(([, a], [, b]) => b.last!.localeCompare(a.last!))
      .slice(0, 4)
      .map(([id]) => id)
  );
  const browsing = $derived(words.length === 0 && !only);
  /** While browsing a shelf shows its first few. */
  const FIRST = 4;
  let unfolded = $state<DrillShelf[]>([]);
  const short = (shelf: DrillShelf, ids: readonly string[]) => browsing && ids.length > FIRST + 1 && !unfolded.includes(shelf);
</script>

{#snippet row(id: string)}
  {@const s = statFor(id)}
  <li>
    <a class="drills-item" href={`#/drills/${id}`}>
      <span class="drills-name">{name(id)}</span>
      <span class="drills-desc muted small">{about(id)}</span>
      {#if s.solved > 0}<span class="drills-count small">{t(DRILL_SHELVES.mind.includes(id) ? 'drills.rounds' : 'drills.solved', { n: s.solved })}{#if s.best > 1}<span class="muted">, {t('drills.bestShort', { n: s.best })}</span>{/if}</span>{/if}
    </a>
  </li>
{/snippet}

<label class="library-search">
  <span class="sr-only">{t('drills.search')}</span>
  <input type="search" bind:value={query} placeholder={t('drills.search')} />
</label>
<div class="cf-note-filter drills-filter" bind:this={filter} role="group" aria-label={t('drills.topics')}>
  <button type="button" aria-pressed={only === ''} onclick={() => (only = '')}>{t('snotes.all')}</button>
  {#each SHELVES as s (s)}<button type="button" aria-pressed={only === s} onclick={() => (only = only === s ? '' : s)}>{t(`drills.shelf.${s}`)}</button>{/each}
</div>

{#if browsing && forTest}
  <section aria-labelledby="drills-test">
    <h2 id="drills-test" class="drills-group">{t('drills.forTest', { test: taskName(forTest.test) })}</h2>
    <ul class="drills-list">{#each forTest.ids as id (id)}{@render row(id)}{/each}</ul>
  </section>
{/if}
{#if browsing && recent.length > 0}
  <section aria-labelledby="drills-recent">
    <h2 id="drills-recent" class="drills-group">{t('drills.recent')}</h2>
    <ul class="drills-list">{#each recent as id (id)}{@render row(id)}{/each}</ul>
  </section>
{/if}
{#each shelves as { shelf, ids } (shelf)}
  <section aria-labelledby="drills-{shelf}">
    <div class="drills-shelf">
      <h2 id="drills-{shelf}" class="drills-group">{t(`drills.shelf.${shelf}`)}</h2>
      {#if mixOf(shelf).length > 2 && words.length === 0}<a class="cf-btn cf-btn-secondary cf-btn-small" href="#/drills/mix-{shelf}" aria-label={t('drills.mixOf', { shelf: t(`drills.shelf.${shelf}`) })}>{t('drills.mix')}</a>{/if}
    </div>
    <ul class="drills-list">{#each short(shelf, ids) ? ids.slice(0, FIRST) : ids as id (id)}{@render row(id)}{/each}</ul>
    {#if short(shelf, ids)}<button type="button" class="cf-link drills-more" aria-label={`${t('homework.more', { n: ids.length - FIRST })}: ${t(`drills.shelf.${shelf}`)}`} onclick={() => (unfolded = [...unfolded, shelf])}>{t('homework.more', { n: ids.length - FIRST })}</button>{/if}
  </section>
{:else}
  <p role="status">{t('drills.none')}</p>
{/each}
