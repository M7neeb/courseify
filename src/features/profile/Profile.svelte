<script lang="ts">
  // The own profile: name and look, the leaderboard switch, and a summary of studying and games.
  import { onMount } from 'svelte';
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { computeStats, dayKey } from '../../core/activity.ts';
  import { ACHIEVEMENTS } from '../../core/achievements.ts';
  import { botById } from '../../core/bots.ts';
  import { seedResults } from '../../core/leaderboard/queue.ts';
  import { goals, syncMilestones } from '../../core/goalsStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import Milestones from '../../ui/Milestones.svelte';
  import YearSquares from '../../ui/YearSquares.svelte';
  import Badge from '../../ui/chess/Badge.svelte';
  import { chess, loadChess } from '../play/chessStore.svelte.ts';
  import LbMine from '../leaderboard/LbMine.svelte';
  import ResultRow from '../leaderboard/ResultRow.svelte';
  import { formatValue, fullName } from '../leaderboard/labels.ts';
  import { t } from '../../i18n/i18n.ts';

  onMount(() => {
    void loadChess();
    void syncMilestones('progress');
  });

  let editing = $state(false);

  const displayName = $derived(app.settings.profileName.trim() || t('profile.defaultName'));
  const initials = $derived(displayName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase());
  const handle = $derived([app.settings.username?.trim() ? '@' + app.settings.username.trim() : '', app.settings.bio?.trim() ?? ''].filter(Boolean).join(' · '));

  const today = $derived(dayKey(new Date(clock.now)));
  const stats = $derived(computeStats(app.activity, today, app.settings.restDays));
  const lessons = $derived(Object.values(app.progress).reduce((n, p) => n + (p.completedLessons?.length ?? 0), 0));

  // The same bests the leaderboard gets, so this list and the public page agree.
  const bests = $derived(
    chess.loaded
      ? seedResults(chess.record, chess.games, (id) => botById(id))
          .filter((r) => r.id.startsWith('seed-'))
          .sort((a, b) => a.board.localeCompare(b.board))
      : []
  );
  const earned = $derived(
    ACHIEVEMENTS.filter((a) => chess.record.achievements?.[a.id])
      .sort((a, b) => (chess.record.achievements![b.id]! < chess.record.achievements![a.id]! ? -1 : 1))
      .slice(0, 8)
  );
  const earnedCount = $derived(ACHIEVEMENTS.filter((a) => chess.record.achievements?.[a.id]).length);
  const recent = $derived(
    chess.games
      .filter((g) => g.result && g.botId !== 'friend' && botById(g.botId))
      .slice(0, 3)
      .map((g) => {
        const bot = botById(g.botId)!;
        return {
          id: g.id,
          board: 'chess.' + (g.ratingPool ?? 'untimed'),
          at: g.finishedAt ?? g.startedAt,
          detail: { bot: bot.name, elo: bot.elo, result: g.result!, ...(g.rated && g.ratingChange !== undefined ? { change: Math.round(g.ratingChange) } : {}) }
        };
      })
  );
</script>

<section class="stack profile-page">
  <header class="profile-hero">
    <span class="profile-avatar profile-avatar-large" style:background={app.settings.profileColor} aria-hidden="true">{initials}</span>
    <div>
      <h1>{displayName}</h1>
      {#if handle}<p class="muted">{handle}</p>{/if}
    </div>
    <button type="button" class="btn" aria-expanded={editing} aria-controls="profile-edit" onclick={() => (editing = !editing)}>{editing ? t('lb.me.done') : t('lb.me.edit')}</button>
  </header>

  {#if editing}
    <fieldset id="profile-edit">
      <legend>{t('profile.customize')}</legend>
      <p class="muted small">{t('profile.subtitle')}</p>
      <label>{t('profile.name')}
        <input type="text" maxlength="48" value={app.settings.profileName} placeholder={t('profile.nameHint')} oninput={(event) => updateSettings({ profileName: event.currentTarget.value })} />
      </label>
      <label class="profile-color-label">{t('profile.avatarColor')}
        <span class="profile-color-control"><input type="color" value={app.settings.profileColor} aria-label={t('profile.avatarColor')} onchange={(event) => updateSettings({ profileColor: event.currentTarget.value })} /></span>
      </label>
      <label>{t('profile.username')}
        <input type="text" maxlength="32" value={app.settings.username ?? ''} placeholder={t('profile.usernameHint')} oninput={(event) => updateSettings({ username: event.currentTarget.value })} />
      </label>
      <label>{t('profile.bio')}
        <input type="text" maxlength="160" value={app.settings.bio ?? ''} placeholder={t('profile.bioHint')} oninput={(event) => updateSettings({ bio: event.currentTarget.value })} />
      </label>
    </fieldset>
  {/if}

  <section aria-labelledby="profile-studying">
    <h2 id="profile-studying">{t('lb.me.studying')}</h2>
    <dl class="cf-ledger">
      <div><dt>{t('lb.me.streak')}</dt><dd>{stats.streak}</dd></div>
      <div><dt>{t('lb.me.level')}</dt><dd>{stats.level}</dd></div>
      <div><dt>{t('lb.me.lessons')}</dt><dd>{lessons.toLocaleString()}</dd></div>
      <div><dt>{t('lb.me.courses')}</dt><dd>{app.courses.length}</dd></div>
    </dl>
    <h3>{t('stats.dayView')}</h3>
    <YearSquares {today} />
  </section>

  {#if goals.milestones.length > 0}<Milestones states={goals.milestones} />{/if}

  <LbMine />

  {#if bests.length > 0}
    <section aria-labelledby="profile-games">
      <h2 id="profile-games">{t('lb.me.games')}</h2>
      <dl class="profile-list">
        {#each bests as b (b.id)}
          <div><dt>{fullName(b.board)}</dt><dd>{formatValue(b.board, b.value)}</dd></div>
        {/each}
      </dl>
    </section>
  {/if}

  {#if earnedCount > 0}
    <section aria-labelledby="profile-achievements">
      <div class="profile-h2row">
        <h2 id="profile-achievements">{t('lb.profile.achievements')}</h2>
        <a href="#/play/achievements">{t('lb.me.allAchievements')} ({t('lb.profile.achCount', { n: earnedCount, total: ACHIEVEMENTS.length })})</a>
      </div>
      <ul class="profile-badges">
        {#each earned as a (a.id)}
          <li><Badge category={a.category} tier={a.tier} earned size={44} /><span>{t('achievements.' + a.id + '.name')}</span></li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if recent.length > 0}
    <section aria-labelledby="profile-recent">
      <div class="profile-h2row">
        <h2 id="profile-recent">{t('lb.profile.recent')}</h2>
        <a href="#/play/games">{t('lb.me.allGames')}</a>
      </div>
      <ul class="cf-lb-results">
        {#each recent as r (r.id)}
          <ResultRow board={r.board} value={0} at={r.at} detail={r.detail} lang={app.settings.uiLanguage} />
        {/each}
      </ul>
    </section>
  {/if}
</section>
