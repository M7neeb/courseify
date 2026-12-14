<script lang="ts">
  // Someone's public page: name, bio, ratings with this week's change, best results, stats,
  // achievements and recent games. Exactly what the leaderboard holds, nothing from their courses.
  import { app } from '../../core/state.svelte.ts';
  import { formatHash } from '../../core/router.ts';
  import { ACHIEVEMENTS } from '../../core/achievements.ts';
  import { BOARDS } from '../../core/leaderboard/boards.ts';
  import Badge from '../../ui/chess/Badge.svelte';
  import { t } from '../../i18n/i18n.ts';
  import ResultRow from './ResultRow.svelte';
  import { formatValue, fullName, initials, modeName, shortDate, signed, whenAgo } from './labels.ts';
  import { fetchProfile, LbError, type Profile } from './leaderboard.svelte.ts';

  let { id }: { id: string } = $props();

  let profile = $state<Profile | null>(null);
  let failed = $state('');

  async function load(which: string) {
    profile = null;
    failed = '';
    try {
      const p = await fetchProfile(which);
      if (which === id) profile = p;
    } catch (e) {
      if (which === id) failed = e instanceof LbError ? e.code : 'offline';
    }
  }

  $effect(() => {
    void load(id);
  });

  const lang = $derived(app.settings.uiLanguage);
  const ratings = $derived(profile ? BOARDS.filter((b) => b.kind === 'rating' && profile!.ratings[b.id]) : []);
  const bests = $derived(profile ? BOARDS.filter((b) => b.kind !== 'rating' && profile!.bests[b.id]) : []);
  const earned = $derived(profile ? ACHIEVEMENTS.filter((a) => profile!.achievements[a.id]) : []);

  const stats = $derived.by(() => {
    const s = profile?.stats;
    if (!s) return [];
    const rows: [string, string][] = [];
    const n = (v: number | undefined) => (v ?? 0).toLocaleString();
    if (s.chess && s.chess.games > 0) {
      rows.push([t('lb.stat.chessGames'), n(s.chess.games)]);
      rows.push([t('lb.stat.chessRecord'), `${n(s.chess.won)} · ${n(s.chess.drawn)} · ${n(s.chess.lost)}`]);
    }
    if (s.puzzles?.solved) rows.push([t('lb.stat.puzzles'), n(s.puzzles.solved)]);
    if (s.mines?.cleared) rows.push([t('lb.stat.mines'), n(s.mines.cleared)]);
    if (s.sudoku?.solved) rows.push([t('lb.stat.sudoku'), n(s.sudoku.solved)]);
    if (s.g2048?.games) rows.push([t('lb.stat.g2048'), n(s.g2048.games)]);
    if (s.g2048?.bestTile) rows.push([t('lb.stat.bestTile'), n(s.g2048.bestTile)]);
    if (s.five?.won) rows.push([t('lb.stat.five'), n(s.five.won)]);
    if (s.five?.bestStreak) rows.push([t('lb.stat.fiveStreak'), n(s.five.bestStreak)]);
    if (s.study?.won) rows.push([t('lb.stat.study'), n(s.study.won)]);
    return rows;
  });
</script>

<section class="cf-lb-page cf-gamer">
  <a class="cf-games-back" href={formatHash({ name: 'leaderboard' })}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" /></svg>{t('lb.profile.back')}
  </a>

  {#if failed}
    <div class="cf-lb-problem">
      <p>{failed === 'not_found' ? t('lb.profile.notFound') : t('lb.offline')}</p>
      {#if failed !== 'not_found'}<button type="button" class="btn" onclick={() => void load(id)}>{t('lb.retry')}</button>{/if}
    </div>
  {:else if !profile}
    <p class="cf-lb-loading">{t('lb.loading')}</p>
  {:else}
    <header class="cf-gamer-head">
      <span class="cf-lb-avatar large" style:background={profile.color} aria-hidden="true">{initials(profile.name)}</span>
      <div>
        <h1>{profile.name}<span class="cf-lb-tag">#{profile.tag}</span></h1>
        {#if profile.bio}<p class="cf-gamer-bio">{profile.bio}</p>{/if}
        <p class="cf-gamer-dates">{t('lb.profile.joined', { date: shortDate(profile.joined, lang) })} · {t('lb.profile.seen', { when: whenAgo(profile.seen, lang) })}</p>
      </div>
    </header>

    {#if ratings.length > 0}
      <h2 class="cf-lb-h2">{t('lb.profile.ratings')}</h2>
      <ul class="cf-gamer-tiles">
        {#each ratings as b (b.id)}
          {@const r = profile.ratings[b.id]!}
          <li>
            <a href={formatHash({ name: 'leaderboard', board: b.id })}>
              <span class="cf-gamer-tile-label">{b.group === 'chess' ? modeName(b.id) : fullName(b.id)}</span>
              <span class="cf-gamer-tile-value">{r.value}</span>
              <span class="cf-gamer-tile-sub">
                {#if r.change !== undefined}<span class="cf-lb-change" class:up={r.change > 0} class:down={r.change < 0}>{t('lb.profile.weekChange', { change: signed(r.change) })}</span>{:else}{r.games === 1 ? t('lb.profile.games.one') : t('lb.profile.games', { n: r.games })}{/if}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    {#if bests.length > 0}
      <h2 class="cf-lb-h2">{t('lb.profile.bests')}</h2>
      <dl class="cf-gamer-list">
        {#each bests as b (b.id)}
          <div><dt><a href={formatHash({ name: 'leaderboard', board: b.id })}>{fullName(b.id)}</a></dt><dd>{formatValue(b.id, profile.bests[b.id]!.value)}</dd></div>
        {/each}
      </dl>
    {/if}

    {#if stats.length > 0}
      <h2 class="cf-lb-h2">{t('lb.profile.stats')}</h2>
      <dl class="cf-gamer-list">
        {#each stats as [label, value] (label)}
          <div><dt>{label}</dt><dd>{value}</dd></div>
        {/each}
      </dl>
    {/if}

    <div class="cf-gamer-h2row">
      <h2 class="cf-lb-h2">{t('lb.profile.achievements')}</h2>
      <span>{t('lb.profile.achCount', { n: earned.length, total: ACHIEVEMENTS.length })}</span>
    </div>
    {#if earned.length === 0}
      <p class="cf-lb-empty">{t('lb.profile.noAchievements')}</p>
    {:else}
      <ul class="cf-gamer-badges">
        {#each earned as a (a.id)}
          <li title={t('achievements.' + a.id + '.text')}>
            <Badge category={a.category} tier={a.tier} earned size={48} />
            <span>{t('achievements.' + a.id + '.name')}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <h2 class="cf-lb-h2">{t('lb.profile.recent')}</h2>
    {#if profile.recent.length === 0}
      <p class="cf-lb-empty">{t('lb.profile.noRecent')}</p>
    {:else}
      <ul class="cf-lb-results">
        {#each profile.recent as r, i (i)}
          <ResultRow board={r.board} value={r.value} at={r.at} detail={r.detail} {lang} />
        {/each}
      </ul>
    {/if}
  {/if}
</section>
