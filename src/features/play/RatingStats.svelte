<script lang="ts">
  // Your ratings against the bots, one per speed: the number, a graph of the last games, your
  // record and best win. Sits on top of "My games".
  import { RATING_POOLS, isProvisional, mainPool, poolRating, ratingText } from '../../core/rating.ts';
  import { botById } from '../../core/bots.ts';
  import type { RatingPool } from '../../core/types.ts';
  import { chess } from './chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let pool = $state<RatingPool>(mainPool(chess.record) ?? 'blitz');
  const r = $derived(chess.record.ratings?.[pool]);
  const poolName = $derived(t('rating.pool.' + pool));

  const W = 320;
  const H = 96;
  const PAD = 6;
  /** The line of the last 60 ratings, scaled into the chart box with a little air above and below. */
  const chart = $derived.by(() => {
    const points = (r?.history ?? []).slice(-60);
    if (points.length < 2) return null;
    const values = points.map((p) => p.value);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (hi - lo < 40) {
      const mid = (hi + lo) / 2;
      lo = mid - 20;
      hi = mid + 20;
    }
    const x = (i: number) => PAD + (i / (points.length - 1)) * (W - 2 * PAD);
    const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
    const area = `${line} L${x(points.length - 1).toFixed(1)} ${H} L${x(0).toFixed(1)} ${H} Z`;
    return { line, area, end: { x: x(points.length - 1), y: y(values.at(-1)!) }, from: values[0]!, to: values.at(-1)!, n: points.length };
  });
  const best = $derived(r?.bestWin ? botById(r.bestWin.botId) : undefined);
</script>

<section class="cf-ratings" aria-labelledby="cf-ratings-title">
  <h2 id="cf-ratings-title" class="cf-ratings-title">{t('rating.title')}</h2>
  <div class="cf-pool-tabs" role="group" aria-label={t('rating.poolsLabel')}>
    {#each RATING_POOLS as p (p)}
      {@const pr = chess.record.ratings?.[p]}
      <button type="button" class="cf-pool" aria-pressed={pool === p} onclick={() => (pool = p)}>
        <span class="cf-pool-name">{t('rating.pool.' + p)}</span>
        <span class="cf-pool-value">{pr ? ratingText(pr) : '–'}</span>
      </button>
    {/each}
  </div>

  {#if r}
    <div class="cf-pool-body">
      <div class="cf-pool-numbers">
        <p class="cf-pool-big">
          {Math.round(r.value)}{#if isProvisional(r)}<abbr title={t('rating.provisional')}>?</abbr>{/if}
        </p>
        <p class="muted small">{r.games === 1 ? t('rating.gamesOne') : t('rating.games', { n: r.games })} · {t('rating.peak', { n: r.peak })}</p>
        <p class="small">{t('rating.record', { won: r.won, drawn: r.drawn, lost: r.lost })}</p>
        {#if r.games > 0}
          <div class="cf-wdl" aria-hidden="true">
            <span class="won" style:flex-grow={r.won}></span><span class="drawn" style:flex-grow={r.drawn}></span><span class="lost" style:flex-grow={r.lost}></span>
          </div>
        {/if}
        {#if r.bestWin && best}<p class="muted small">{t('rating.bestWin', { name: best.name, elo: r.bestWin.elo })}</p>{/if}
      </div>
      {#if chart}
        <svg class="cf-rating-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('rating.chartLabel', { pool: poolName, n: chart.n, from: chart.from, to: chart.to })}>
          <path class="area" d={chart.area} />
          <path class="line" d={chart.line} />
          <circle class="dot" cx={chart.end.x} cy={chart.end.y} r="3" />
        </svg>
      {:else}
        <p class="muted small cf-rating-chart-empty">{t('rating.chartFew')}</p>
      {/if}
    </div>
  {:else}
    <p class="muted small">{t('rating.none', { pool: poolName, rating: Math.round(poolRating(chess.record, pool).value) })}</p>
  {/if}
</section>
