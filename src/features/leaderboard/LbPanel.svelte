<script lang="ts">
  // The board of the game being played, beside it on wide screens and as a link on small ones.
  // A chess speed nobody has played yet falls back to all of chess; both stay one tap apart.
  import { formatHash } from '../../core/router.ts';
  import { t } from '../../i18n/i18n.ts';
  import BoardList from './BoardList.svelte';
  import LbStatus from './LbStatus.svelte';
  import { fullName, modeName } from './labels.ts';
  import { account, fetchBoard, lb, loadLeaderboard, type BoardPage } from './leaderboard.svelte.ts';

  let { board, fallback, link = true }: { board: string; fallback?: string; link?: boolean } = $props();

  // Same width as in leaderboard.css: only there is the margin beside the page wide enough.
  const WIDE = '(min-width: 1790px)';
  let wide = $state(typeof matchMedia === 'function' && matchMedia(WIDE).matches);
  $effect(() => {
    const media = matchMedia(WIDE);
    const change = () => (wide = media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  });

  let picked = $state<string | null>(null);
  let shown = $state('');
  let page = $state<BoardPage | null>(null);
  let failed = $state(false);
  let fellBack = $state(false);

  const myId = $derived(account()?.choice === 'joined' ? account()?.id : undefined);

  async function load(want: string | null, mode: string) {
    failed = false;
    try {
      await loadLeaderboard();
      let next = want ?? mode;
      let p = await fetchBoard(next, 'all');
      let fell = false;
      if (!want && fallback && p.total === 0) {
        next = fallback;
        p = await fetchBoard(next, 'all');
        fell = true;
      }
      if (mode !== board || want !== picked) return;
      shown = next;
      page = p;
      fellBack = fell;
    } catch {
      if (mode === board) failed = true;
    }
  }

  $effect(() => {
    void lb.sent;
    if (wide) void load(picked, board);
  });

  function pick(which: string) {
    picked = which;
    page = null;
  }
</script>

{#if wide}
  <aside class="cf-lb-panel" aria-labelledby="cf-lb-panel-title">
    <h2 id="cf-lb-panel-title" class="cf-lb-h2">{t('lb.panel.title')}</h2>
    {#if fallback}
      <div class="cf-chips" role="group" aria-label={t('lb.panel.show')}>
        <button type="button" class="cf-chip" aria-pressed={shown === board} onclick={() => pick(board)}>{modeName(board)}</button>
        <button type="button" class="cf-chip" aria-pressed={shown === fallback} onclick={() => pick(fallback!)}>{fullName(fallback)}</button>
      </div>
      {#if fellBack && shown === fallback}<p class="cf-lb-panel-note">{t('lb.panel.fallback')}</p>{/if}
    {/if}
    <LbStatus compact />
    {#if failed}
      <div class="cf-lb-problem">
        <p>{t('lb.offline')}</p>
        <button type="button" class="btn small" onclick={() => void load(picked, board)}>{t('lb.retry')}</button>
      </div>
    {:else if !page}
      <p class="cf-lb-loading">{t('lb.loading')}</p>
    {:else if page.entries.length === 0}
      <p class="cf-lb-empty">{t('lb.empty')}</p>
    {:else}
      <BoardList {page} board={shown} {myId} compact max={10} />
    {/if}
    <a class="cf-lb-panel-more" href={formatHash({ name: 'leaderboard', board: shown || board })}>{t('lb.panel.more')}</a>
  </aside>
{:else if link}
  <a class="cf-lb-panel-link" href={formatHash({ name: 'leaderboard', board })}>
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M3 17V10h4v7M8 17V4h4v13M13 17V7h4v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
    {t('lb.panel.title')}
  </a>
{/if}
