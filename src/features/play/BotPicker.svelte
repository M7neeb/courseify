<script lang="ts">
  // Choose a bot (or make one at any strength), a colour, a clock and whether hints are allowed,
  // then start a game.
  import { onDestroy } from 'svelte';
  import { BOTS, CUSTOM_MAX, CUSTOM_MIN, botById, botGroup, customBot, type Bot, type BotGroup } from '../../core/bots.ts';
  import { START_FEN } from '../../core/chess.ts';
  import { TIME_CONTROLS, sameTime, timeCategory, timeLabel, type TimeControl } from '../../core/clock.ts';
  import { isProvisional, poolFor, poolRating, previewChanges, ratingText } from '../../core/rating.ts';
  import { openingOf } from '../../core/openings.ts';
  import { app, navigate } from '../../core/state.svelte.ts';
  import BotAvatar from '../../ui/chess/BotAvatar.svelte';
  import MiniBoard from '../../ui/chess/MiniBoard.svelte';
  import { newGame, watchEngineStatus, type EngineStatus } from '../../ui/chess/stockfish.ts';
  import { applyRating, chess, deleteGame, newGameId, saveGame, unfinishedGame } from './chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const PREF_KEY = 'courseify:chessBot';
  type ColorChoice = 'w' | 'random' | 'b';

  function readPref(): { bot: string; color: ColorChoice; assist: boolean; time: TimeControl | null; custom: number } {
    const fallback = { bot: 'mara', color: 'w' as ColorChoice, assist: true, time: null, custom: 1200 };
    try {
      const raw = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}');
      const time = TIME_CONTROLS.find((tc) => sameTime(tc, raw.time)) ?? null;
      return {
        bot: typeof raw.bot === 'string' && botById(raw.bot) ? raw.bot : fallback.bot,
        color: raw.color === 'b' || raw.color === 'random' ? raw.color : 'w',
        assist: raw.assist !== false,
        time,
        custom: typeof raw.custom === 'number' ? raw.custom : fallback.custom
      };
    } catch {
      return fallback;
    }
  }

  const pref = readPref();
  let selectedId = $state(pref.bot.startsWith('custom-') ? 'custom' : pref.bot);
  let customElo = $state(pref.custom);
  let colorChoice = $state<ColorChoice>(pref.color);
  let assist = $state(pref.assist);
  let time = $state<TimeControl | null>(pref.time);
  let engine = $state<EngineStatus>('idle');
  const stop = watchEngineStatus((s) => (engine = s));
  onDestroy(stop);

  const selected = $derived<Bot>(selectedId === 'custom' ? customBot(customElo) : (botById(selectedId) ?? BOTS[0]!));
  const waiting = $derived(unfinishedGame());
  const waitingBot = $derived(waiting ? botById(waiting.botId) : undefined);
  const groups: BotGroup[] = ['beginner', 'intermediate', 'advanced', 'master'];
  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  const pool = $derived(poolFor(time));
  const rating = $derived(poolRating(chess.record, pool));
  const preview = $derived(previewChanges(rating, selected.elo));
  const signed = (n: number) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0');

  /** Names of the openings a bot likes, from its book. */
  const favourites = $derived.by(() => {
    const names: string[] = [];
    for (const line of selected.book ?? []) {
      const name = openingOf(line.split(' ')).opening?.[lang];
      if (name && !names.includes(name)) names.push(name);
    }
    return names.slice(0, 3);
  });

  function choose(id: string) {
    selectedId = id;
    // On a phone the chosen bot is shown above the list: bring it into view.
    requestAnimationFrame(() => document.getElementById('cf-bot-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  async function start() {
    const color = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const bot = selected;
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ bot: bot.id, color: colorChoice, assist, time, custom: customElo }));
    } catch {
      /* only a convenience */
    }
    // An unfinished game is left behind: count it as given up, or drop it when it barely began.
    if (waiting) {
      if (waiting.moves.length < 2) await deleteGame(waiting.id);
      else {
        const given = { ...waiting, result: 'lost' as const, reason: 'resign', finishedAt: new Date().toISOString() };
        await saveGame(given);
        // A rated game given up this way counts like a resignation.
        if (given.rated) {
          const outcome = await applyRating(given);
          if (outcome) await saveGame({ ...given, ...outcome });
        }
      }
    }
    const id = newGameId();
    newGame();
    // A game from a position set up on the analysis board is never rated.
    const startFen = chess.startFen ?? START_FEN;
    chess.startFen = null;
    await saveGame({
      id,
      botId: bot.id,
      color,
      startFen,
      moves: [],
      startedAt: new Date().toISOString(),
      assist,
      rated: !assist && startFen === START_FEN,
      ...(time ? { time, clock: { w: time.base * 1000, b: time.base * 1000 } } : {})
    });
    navigate({ name: 'play', view: 'game', id });
  }
</script>

{#if waiting && waitingBot}
  <div class="cf-continue">
    <BotAvatar bot={waitingBot} size={40} />
    <p>{t('bots.unfinished', { name: waitingBot.name, n: Math.ceil(waiting.moves.length / 2) })}</p>
    <a class="btn primary" href={'#/play/game/' + encodeURIComponent(waiting.id)}>{t('bots.continue')}</a>
  </div>
{/if}

{#if chess.startFen}
  <div class="cf-continue cf-from-position" data-testid="from-position">
    <span class="cf-from-board"><MiniBoard fen={chess.startFen} orientation={chess.startFen.split(' ')[1] === 'b' ? 'b' : 'w'} /></span>
    <p>{t('bots.fromPosition', { side: t(chess.startFen.split(' ')[1] === 'b' ? 'chess.black' : 'chess.white') })}</p>
    <button type="button" class="btn" onclick={() => (chess.startFen = null)}>{t('bots.fromStart')}</button>
  </div>
{/if}

<a class="cf-friend-link" href="#/play/friend">
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3.2" /><circle cx="16.5" cy="9" r="2.6" /><path d="M2.5 19c.6-3.3 2.9-5 5.5-5s4.9 1.7 5.5 5M13.5 15.2c.9-.8 1.9-1.2 3-1.2 2.2 0 4 1.5 4.5 4.5" /></svg>
  <span><strong>{t('friend.title')}</strong><span>{t('friend.short')}</span></span>
</a>

<div class="cf-bots-layout">
  <section class="cf-bot-stage" id="cf-bot-detail" aria-live="polite" aria-labelledby="cf-bot-stage-name">
    <BotAvatar bot={selected} size={76} />
    <div class="cf-bot-stage-text">
      <p class="cf-bot-bubble">{t('bots.greet.' + (selected.custom ? 'custom' : selected.style))}</p>
      <h2 id="cf-bot-stage-name">{selected.custom ? t('bots.customName') : selected.name} <span class="cf-bot-stage-elo">{selected.elo}</span></h2>
      {#if !selected.custom}
        <p class="cf-bot-style">{t('bots.style.' + selected.id)}</p>
        <p class="cf-bot-tags">
          <span class="cf-tag">{t('bots.styleName.' + selected.style)}</span>
          {#each favourites as name (name)}<span class="cf-tag soft">{name}</span>{/each}
        </p>
      {:else}
        <p class="cf-bot-style">{t('bots.style.custom')}</p>
      {/if}
    </div>
  </section>

  <div class="cf-bot-groups">
    {#each groups as group (group)}
      <section class="cf-bot-group" aria-labelledby={'cf-bots-' + group}>
        <h2 id={'cf-bots-' + group}>{t('bots.group.' + group)}</h2>
        <div class="cf-bot-grid">
          {#each BOTS.filter((b) => botGroup(b) === group) as bot (bot.id)}
            <button type="button" class="cf-bot-card" aria-pressed={selectedId === bot.id} onclick={() => choose(bot.id)}>
              <BotAvatar {bot} size={48} />
              <span class="cf-bot-name">{bot.name}</span>
              <span class="cf-bot-elo">{bot.elo}</span>
            </button>
          {/each}
        </div>
      </section>
    {/each}
    <section class="cf-bot-group" aria-labelledby="cf-bots-custom">
      <h2 id="cf-bots-custom">{t('bots.group.custom')}</h2>
      <div class="cf-bot-grid">
        <button type="button" class="cf-bot-card" aria-pressed={selectedId === 'custom'} onclick={() => choose('custom')}>
          <BotAvatar bot={customBot(customElo)} size={48} />
          <span class="cf-bot-name">{t('bots.customName')}</span>
          <span class="cf-bot-elo">{CUSTOM_MIN}-{CUSTOM_MAX}</span>
        </button>
      </div>
    </section>
  </div>

  <aside class="cf-bot-detail" aria-label={t('bots.optionsLabel')}>
    {#if selected.custom}
      <label class="cf-custom-elo">
        <span>{t('bots.customStrength', { elo: selected.elo })}</span>
        <input type="range" min={CUSTOM_MIN} max={CUSTOM_MAX} step="50" bind:value={customElo} />
      </label>
    {/if}

    <fieldset class="cf-time-pick">
      <legend>{t('bots.time')}</legend>
      <div class="cf-time-grid">
        {#each TIME_CONTROLS as tc (tc ? tc.base + '+' + tc.inc : 'none')}
          <button type="button" class="cf-time" aria-pressed={sameTime(tc, time)} onclick={() => (time = tc)}>
            <span class="cf-time-main">{tc ? timeLabel(tc) : t('bots.noTimer')}</span>
            {#if tc}<span class="cf-time-kind">{t('bots.timeKind.' + timeCategory(tc))}</span>{/if}
          </button>
        {/each}
      </div>
    </fieldset>

    <fieldset class="cf-color-pick">
      <legend>{t('bots.playAs')}</legend>
      {#each ['w', 'random', 'b'] as c (c)}
        <label class:on={colorChoice === c}>
          <input type="radio" name="cf-color" value={c} bind:group={colorChoice} />
          <span class="cf-color-dot" data-c={c} aria-hidden="true"></span>
          {t('bots.color.' + c)}
        </label>
      {/each}
    </fieldset>

    <label class="cf-check cf-help-switch">
      <input type="checkbox" role="switch" bind:checked={assist} />
      <span>{t('bots.assist')}</span>
    </label>
    <p class="muted small">{assist ? t('bots.assistOn') : t('bots.assistOff')}</p>

    <div class="cf-my-rating">
      {#if chess.startFen}
        <p class="muted small">{t('bots.positionUnrated')}</p>
      {:else if assist}
        <p class="muted small">{t('rating.casual')}</p>
      {:else}
        <p>{t('rating.preview', { pool: t('rating.pool.' + pool), rating: ratingText(rating) })}</p>
        <p class="cf-rating-preview">
          <span>{t('rating.win')} <b class="up">{signed(preview.win)}</b></span>
          <span>{t('rating.draw')} <b>{signed(preview.draw)}</b></span>
          <span>{t('rating.loss')} <b class="down">{signed(preview.loss)}</b></span>
        </p>
        {#if isProvisional(rating)}<p class="muted small">{t('rating.provisional')}</p>{/if}
      {/if}
    </div>

    {#if engine === 'loading'}
      <p class="muted small" role="status">{t('bots.engineLoading')}</p>
    {:else if engine === 'failed'}
      <p class="muted small" role="status">{t('bots.engineFailed')}</p>
    {/if}

    <div class="cf-play-bar">
      <button type="button" class="btn primary cf-bot-play" onclick={start}>{t('bots.play', { name: selected.custom ? t('bots.customName') : selected.name })}</button>
    </div>
  </aside>
</div>
