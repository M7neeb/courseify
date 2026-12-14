<script lang="ts">
  // The public leaderboard: a board per game and mode, this week or all time, and the latest games.
  import { onMount } from 'svelte';
  import { app, navigate } from '../../core/state.svelte.ts';
  import { formatHash } from '../../core/router.ts';
  import { ALL_CHESS, GROUPS, boardDef, boardsOf, isViewable, weekStart, type BoardGroup } from '../../core/leaderboard/boards.ts';
  import { t } from '../../i18n/i18n.ts';
  import BoardList from './BoardList.svelte';
  import RecentFeed from './RecentFeed.svelte';
  import LbStatus from './LbStatus.svelte';
  import { aboutBoard, groupName, modeName, shortDate } from './labels.ts';
  import { account, fetchBoard, loadLeaderboard, LbError, type BoardPage } from './leaderboard.svelte.ts';

  let { board: asked }: { board?: string } = $props();

  const board = $derived(asked && isViewable(asked) ? asked : ALL_CHESS);
  const group = $derived<BoardGroup>(board === ALL_CHESS ? 'chess' : (boardDef(board)?.group ?? 'chess'));
  const modes = $derived(group === 'chess' ? [ALL_CHESS, ...boardsOf('chess').map((b) => b.id)] : boardsOf(group).map((b) => b.id));

  let period = $state<'week' | 'all'>('week');
  let page = $state<BoardPage | null>(null);
  let failed = $state('');
  let loading = $state(false);
  let asking = 0;

  onMount(() => void loadLeaderboard());

  async function load(b: string, p: 'week' | 'all') {
    const mine = ++asking;
    loading = true;
    failed = '';
    try {
      const next = await fetchBoard(b, p);
      if (mine === asking) page = next;
    } catch (e) {
      if (mine === asking) {
        page = null;
        failed = e instanceof LbError ? e.code : 'offline';
      }
    } finally {
      if (mine === asking) loading = false;
    }
  }

  $effect(() => {
    void load(board, period);
  });

  function pick(b: string) {
    navigate({ name: 'leaderboard', board: b });
  }

  function pickGroup(g: BoardGroup) {
    // The first mode of a game, or all of chess.
    pick(g === 'chess' ? ALL_CHESS : (boardsOf(g)[0]?.id ?? ALL_CHESS));
  }

  const me = $derived(account());
  const myId = $derived(me?.choice === 'joined' ? me.id : undefined);
</script>

<section class="cf-lb-page">
  <a class="cf-games-back" href={formatHash({ name: 'games' })}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" /></svg>{t('games.title')}
  </a>
  <h1 class="cf-games-title">{t('lb.title')}</h1>

  <div class="cf-lb-layout">
    <div class="cf-lb-main">
      <div class="cf-chips cf-lb-groups" role="group" aria-label={t('lb.boards')}>
        {#each GROUPS as g (g)}
          <button type="button" class="cf-chip" aria-pressed={g === group} onclick={() => pickGroup(g)}>{groupName(g)}</button>
        {/each}
      </div>
      {#if modes.length > 1}
        <div class="cf-chips cf-lb-modes" role="group" aria-label={t('lb.modes')}>
          {#each modes as m (m)}
            <button type="button" class="cf-chip" aria-pressed={m === board} onclick={() => pick(m)}>{modeName(m)}</button>
          {/each}
        </div>
      {/if}

      <div class="cf-lb-period" role="group" aria-label={t('lb.period')}>
        <button type="button" aria-pressed={period === 'week'} onclick={() => (period = 'week')}>{t('lb.week')}</button>
        <button type="button" aria-pressed={period === 'all'} onclick={() => (period = 'all')}>{t('lb.all')}</button>
      </div>

      <p class="cf-lb-about">
        {aboutBoard(board)}
        {#if period === 'week'}{t('lb.weekNote', { date: shortDate(weekStart(), app.settings.uiLanguage) })}{/if}
      </p>

      <LbStatus />

      <div class="cf-lb-board" aria-busy={loading}>
        {#if failed}
          <div class="cf-lb-problem">
            <p>{failed === 'offline' ? t('lb.offline') : t('lb.err.server_error')}</p>
            <button type="button" class="btn" onclick={() => void load(board, period)}>{t('lb.retry')}</button>
          </div>
        {:else if !page}
          <p class="cf-lb-loading">{t('lb.loading')}</p>
        {:else if page.entries.length === 0}
          <p class="cf-lb-empty">{period === 'week' ? t('lb.emptyWeek') : t('lb.empty')}</p>
        {:else}
          <BoardList {page} {board} {myId} />
        {/if}
      </div>
    </div>

    <aside class="cf-lb-side">
      <h2 class="cf-lb-h2">{t('lb.recent')}</h2>
      <RecentFeed />
    </aside>
  </div>
</section>
