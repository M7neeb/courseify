<script lang="ts">
  // The latest games of everyone on the leaderboard.
  import { onMount } from 'svelte';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import ResultRow from './ResultRow.svelte';
  import { fetchRecent, type FeedEntry } from './leaderboard.svelte.ts';

  let entries = $state<FeedEntry[] | null>(null);
  let failed = $state(false);

  async function load() {
    failed = false;
    try {
      entries = (await fetchRecent()).entries;
    } catch {
      failed = true;
    }
  }

  onMount(() => void load());
</script>

{#if failed}
  <div class="cf-lb-problem">
    <p>{t('lb.offline')}</p>
    <button type="button" class="btn small" onclick={() => void load()}>{t('lb.retry')}</button>
  </div>
{:else if !entries}
  <p class="cf-lb-loading">{t('lb.loading')}</p>
{:else if entries.length === 0}
  <p class="cf-lb-empty">{t('lb.recentEmpty')}</p>
{:else}
  <ul class="cf-lb-results">
    {#each entries as e, i (i)}
      <ResultRow board={e.board} value={e.value} at={e.at} detail={e.detail} player={e.player} lang={app.settings.uiLanguage} />
    {/each}
  </ul>
{/if}
