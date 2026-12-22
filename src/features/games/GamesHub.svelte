<script lang="ts">
  // The Games page: chess first, then Minesweeper, Sudoku, 2048, Five letters and Blocky, then the study games, each with
  // its best result and a way back into an unfinished game.
  import { onMount } from 'svelte';
  import MiniBoard from '../../ui/chess/MiniBoard.svelte';
  import { START_FEN } from '../../core/chess.ts';
  import { botById } from '../../core/bots.ts';
  import { RATING_POOLS, ratingText, poolRating } from '../../core/rating.ts';
  import { chess, gameFens, loadChess, unfinishedGame } from '../play/chessStore.svelte.ts';
  import { dailyStreak, dayKey } from '../../core/puzzles.ts';
  import { t } from '../../i18n/i18n.ts';
  import { formatTime } from '../../core/arcade.ts';
  import { isOver } from '../../core/minesweeper.ts';
  import { isOver as isFiveOver, isWon as isFiveWon } from '../../core/fiveLetters.ts';
  import { canPlayBlocky } from '../../ui/blockyDevice.ts';
  import { score } from '../../core/dailyChallenge.ts';
  import { weekStart } from '../../core/goals.ts';

  onMount(() => void loadChess());

  const waiting = $derived(chess.loaded ? unfinishedGame() : undefined);
  const lastGame = $derived(waiting ?? chess.games.find((g) => g.result));
  const shownFen = $derived(lastGame ? (gameFens(lastGame).at(-1) ?? START_FEN) : START_FEN);
  const today = dayKey();
  const daily = $derived(chess.record.puzzles?.daily ?? {});
  const streak = $derived(dailyStreak(daily, today));
  const puzzleRating = $derived(chess.record.puzzles?.rating);
  const arc = $derived(chess.record.arcade);
  const minesWaiting = $derived(!!arc?.mines.current && arc.mines.current.board.mines.length > 0 && !isOver(arc.mines.current.board));
  const minesBest = $derived(arc ? (['hard', 'medium', 'easy'] as const).find((l) => arc.mines.best[l] !== undefined) : undefined);
  const sudokuBest = $derived(arc ? (['expert', 'hard', 'medium', 'easy'] as const).find((l) => arc.sudoku.best[l] !== undefined) : undefined);
  const sudokuToday = $derived(arc?.sudoku.daily[today]);
  const g2048Waiting = $derived((arc?.g2048.current?.score ?? 0) > 0);
  const study = $derived(arc?.study);
  /** Today's course challenge, the first course played. */
  const courseToday = $derived(Object.values(arc?.courseDaily?.[today] ?? {})[0]);
  const bossWeek = $derived((arc?.boss?.[weekStart(today)]?.length ?? 0) > 0);
  // Blocky needs a keyboard and mouse, so phones and tablets don't list it.
  const blocky = canPlayBlocky();
  const lastWorld = $derived(arc?.blocky?.worlds.reduce<{ name: string; at: string } | undefined>((a, w) => (!a || w.at > a.at ? w : a), undefined));
  /** Today's Five letters word in the language last played, once it is finished. */
  const fiveToday = $derived.by(() => {
    const five = arc?.five;
    const r = five?.daily[five.lang ?? 'en'];
    if (!r || r.day !== today || !isFiveOver(r)) return undefined;
    return { won: isFiveWon(r), tries: r.guesses.length, word: r.answer };
  });
  const studyGames = $derived([
    { id: 'memory', line: study?.memory.bestMoves !== undefined ? t('memory.best', { n: study.memory.bestMoves }) : t('memory.text'), waiting: !!study?.memory.current && (study.memory.current.memory?.moves ?? 0) > 0 },
    { id: 'wordsearch', line: study?.wordsearch.bestMs !== undefined ? t('arcade.best', { time: formatTime(study.wordsearch.bestMs) }) : t('words.text'), waiting: (study?.wordsearch.current?.search?.found.length ?? 0) > 0 },
    { id: 'wordguess', line: study?.wordguess.bestStreak ? t('guess.bestStreak', { n: study.wordguess.bestStreak }) : t('guess.text'), waiting: (study?.wordguess.current?.guesses?.length ?? 0) > 0 },
    { id: 'hangman', line: study?.hangman.won ? t('hangman.won', { n: study.hangman.won }) : t('hangman.text'), waiting: (study?.hangman.current?.tried?.length ?? 0) > 0 }
  ] as const);
  const titleKey = { memory: 'memory.title', wordsearch: 'words.title', wordguess: 'guess.title', hangman: 'hangman.title' } as const;
  const pools = $derived(RATING_POOLS.filter((p) => (chess.record.ratings?.[p]?.games ?? 0) > 0));
</script>

<section class="cf-games-hub">
  <div class="cf-games-hub-head">
    <h1 class="cf-games-title">{t('games.title')}</h1>
    <a class="btn" href="#/games/leaderboard" data-testid="leaderboard-link">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 17V10h4v7M8 17V4h4v13M13 17V7h4v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
      {t('lb.open')}
    </a>
  </div>

  <article class="cf-game-card" aria-labelledby="cf-card-chess">
    <a class="cf-game-card-board" href={waiting ? '#/play/game/' + encodeURIComponent(waiting.id) : '#/play'} tabindex="-1" aria-hidden="true">
      <MiniBoard fen={shownFen} orientation={lastGame?.color ?? 'w'} />
    </a>
    <div class="cf-game-card-head">
      <h2 id="cf-card-chess">{t('games.chess.title')}</h2>
      <p class="cf-game-card-text">{t('games.chess.text')}</p>
    </div>
    <div class="cf-game-card-body">

      {#if pools.length > 0}
        <dl class="cf-hub-ratings">
          {#each pools as pool (pool)}
            <div>
              <dt>{t('rating.pool.' + pool)}</dt>
              <dd>{ratingText(poolRating(chess.record, pool))}</dd>
            </div>
          {/each}
        </dl>
        {#if puzzleRating}
          <dl class="cf-hub-ratings">
            <div>
              <dt>{t('puzzles.rating')}</dt>
              <dd>{Math.round(puzzleRating.value)}</dd>
            </div>
          </dl>
        {/if}
      {:else if chess.loaded}
        <p class="cf-game-card-note">{t('games.chess.notRated')}</p>
      {/if}

      <div class="cf-game-card-actions">
        {#if waiting}
          <a class="btn primary" href={'#/play/game/' + encodeURIComponent(waiting.id)}>
            {t('games.chess.continue', { name: botById(waiting.botId)?.name ?? '' })}
          </a>
          <a class="btn" href="#/play">{t('games.chess.newGame')}</a>
        {:else}
          <a class="btn primary" href="#/play">{t('games.chess.play')}</a>
        {/if}
        <a class="btn" href="#/play/puzzles">{t('play.tab.puzzles')}</a>
        <a class="btn" href="#/play/friend">{t('friend.title')}</a>
        <a class="btn" href="#/play/analysis">{t('play.tab.analysis')}</a>
        <a class="btn" href="#/play/games">{t('play.tab.games')}</a>
        <a class="btn" href="#/play/endgames">{t('play.tab.endgames')}</a>
        <a class="btn" href="#/play/achievements">{t('achievements.title')}</a>
      </div>
    </div>
  </article>

  <a class="cf-daily-card" href="#/play/daily" data-testid="daily-card">
    <svg class="cf-daily-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2" /><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
    <span class="cf-daily-card-text">
      <strong>{t('daily.title')}</strong>
      <span>{daily[today] === 'solved' ? t('daily.solvedToday') : daily[today] === 'failed' ? t('daily.failedToday') : t('daily.text')}</span>
    </span>
    {#if streak > 0}<span class="cf-daily-card-streak">{t('daily.streak', { n: streak })}</span>{/if}
    <span class="btn" class:primary={!daily[today]}>{daily[today] ? t('daily.view') : t('daily.play')}</span>
  </a>
  <div class="cf-arcade-cards">
    <article class="cf-arcade-card" aria-labelledby="cf-card-mines" data-testid="card-minesweeper">
      <a class="cf-arcade-card-art" href="#/games/minesweeper" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-mines">{#each [0, 1, 2, 3] as r (r)}{#each [0, 1, 2, 3] as c (c)}<rect x={4 + c * 13.5} y={4 + r * 13.5} width="12" height="12" rx="2" class:open={(r + c) % 3 !== 0 || r === 3} />{/each}{/each}<path class="cf-art-flag" d="M21 21V9l7 3.2-7 3.2" /><text x="10" y="56">1</text><text x="37" y="29">2</text></g></svg>
      </a>
      {#if minesWaiting}<span class="cf-card-wait" aria-hidden="true">{t('arcade.continue')}</span>{/if}
        <div class="cf-arcade-card-text">
        <h2 id="cf-card-mines">{t('mines.title')}</h2>
        <p>{minesBest && arc ? t('arcade.bestAt', { level: t('mines.level.' + minesBest), time: formatTime(arc.mines.best[minesBest]!) }) : t('mines.text')}</p>
      </div>
      <a class="btn primary" href="#/games/minesweeper">{minesWaiting ? t('arcade.continue') : t('arcade.play')}</a>
    </article>

    <article class="cf-arcade-card" aria-labelledby="cf-card-sudoku" data-testid="card-sudoku">
      <a class="cf-arcade-card-art" href="#/games/sudoku" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-sudoku"><rect x="4" y="4" width="52" height="52" rx="3" /><path d="M21.3 4v52M38.6 4v52M4 21.3h52M4 38.6h52" /><text x="8" y="18">5</text><text x="43" y="18">3</text><text x="26" y="35">9</text><text x="8" y="52">7</text><text x="43" y="52">1</text></g></svg>
      </a>
      {#if arc?.sudoku.current}<span class="cf-card-wait" aria-hidden="true">{t('arcade.continue')}</span>{/if}
        <div class="cf-arcade-card-text">
        <h2 id="cf-card-sudoku">{t('sudoku.title')}</h2>
        <p>{sudokuBest && arc ? t('arcade.bestAt', { level: t('sudoku.level.' + sudokuBest), time: formatTime(arc.sudoku.best[sudokuBest]!) }) : t('sudoku.text')}</p>
      </div>
      <div class="cf-arcade-card-actions">
        <a class="btn primary" href="#/games/sudoku">{arc?.sudoku.current ? t('arcade.continue') : t('arcade.play')}</a>
        <a class="btn" href="#/games/sudoku/daily" data-testid="sudoku-daily-link">{sudokuToday ? t('sudoku.dailyDoneShort') : t('sudoku.dailyTitle')}</a>
      </div>
    </article>

    <article class="cf-arcade-card" aria-labelledby="cf-card-2048" data-testid="card-2048">
      <a class="cf-arcade-card-art" href="#/games/2048" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-2048"><rect class="t2" x="4" y="4" width="24" height="24" rx="3" /><rect class="t8" x="32" y="4" width="24" height="24" rx="3" /><rect class="t64" x="4" y="32" width="24" height="24" rx="3" /><rect class="t2048" x="32" y="32" width="24" height="24" rx="3" /><text x="16" y="21">2</text><text x="44" y="21">8</text><text x="16" y="49">64</text><text x="44" y="48" class="small">2048</text></g></svg>
      </a>
      {#if g2048Waiting}<span class="cf-card-wait" aria-hidden="true">{t('arcade.continue')}</span>{/if}
        <div class="cf-arcade-card-text">
        <h2 id="cf-card-2048">{t('g2048.title')}</h2>
        <p>{arc?.g2048.best ? t('g2048.bestLine', { score: arc.g2048.best, tile: arc.g2048.bestTile }) : t('g2048.text')}</p>
      </div>
      <a class="btn primary" href="#/games/2048">{g2048Waiting ? t('arcade.continue') : t('arcade.play')}</a>
    </article>

    <article class="cf-arcade-card" aria-labelledby="cf-card-five" data-testid="card-five">
      <a class="cf-arcade-card-art" href="#/games/five" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-five">{#each [0, 1, 2, 3, 4] as c (c)}<rect class={['none', 'place', 'none', 'right', 'none'][c]} x={2 + c * 11.6} y="14" width="9.6" height="9.6" rx="1.5" /><rect class="right" x={2 + c * 11.6} y="27" width="9.6" height="9.6" rx="1.5" /><rect x={2 + c * 11.6} y="40" width="9.6" height="9.6" rx="1.5" />{/each}</g></svg>
      </a>
      <div class="cf-arcade-card-text">
        <h2 id="cf-card-five">{t('five.title')}</h2>
        <p>{fiveToday && fiveToday.won ? t('five.card.done', { n: fiveToday.tries }) : fiveToday ? t('five.card.lost', { word: fiveToday.word }) : t('five.text')}</p>
      </div>
      <a class="btn primary" href="#/games/five">{t('arcade.play')}</a>
    </article>
    {#if blocky}
      <article class="cf-arcade-card cf-arcade-card-wide" aria-labelledby="cf-card-blocky" data-testid="card-blocky">
        <a class="cf-arcade-card-art" href="#/games/blocky" tabindex="-1" aria-hidden="true">
          <svg viewBox="0 0 60 60"><g class="cf-art-blocky"><path class="top" d="M30 8 50 19 30 30 10 19Z" /><path class="left" d="M10 19 30 30V52L10 41Z" /><path class="right" d="M50 19 30 30V52L50 41Z" /><path class="lip" d="M10 19 30 30 50 19V24L30 35 10 24Z" /></g></svg>
        </a>
        <div class="cf-arcade-card-text">
          <h2 id="cf-card-blocky">{t('blocky.title')}</h2>
          <p>{lastWorld ? t('blocky.card.last', { name: lastWorld.name }) : t('blocky.text')}</p>
        </div>
        <a class="btn primary" href="#/games/blocky">{lastWorld ? t('arcade.continue') : t('arcade.play')}</a>
      </article>
    {/if}
  </div>

  <h2 class="cf-games-sub">{t('study.title')}</h2>
  <p class="cf-games-sub-text">{t('study.text')}</p>
  <div class="cf-arcade-cards cf-study-cards">
    <article class="cf-arcade-card cf-arcade-card-wide" aria-labelledby="cf-card-course" data-testid="card-course">
      <a class="cf-arcade-card-art" href="#/games/course" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-daily">{#each ['r', 'r', 'h', 'r', 'w', 'r'] as m, i (i)}<rect class={m} x={4 + (i % 3) * 18} y={i < 3 ? 14 : 32} width="15" height="15" rx="2" />{/each}</g></svg>
      </a>
      <div class="cf-arcade-card-text">
        <h2 id="cf-card-course">{t('cday.title')}</h2>
        <p>{courseToday ? t('cday.card.done', { n: score(courseToday), of: courseToday.length }) : t('cday.text')}</p>
      </div>
      <a class="btn primary" href="#/games/course">{t('arcade.play')}</a>
    </article>
    <article class="cf-arcade-card" aria-labelledby="cf-card-boss" data-testid="card-boss">
      <a class="cf-arcade-card-art" href="#/games/boss" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-boss"><rect class="hp" x="8" y="6" width="44" height="6" rx="3" /><path class="body" d="M14 52V30a16 16 0 0 1 32 0v22l-6-5-5 5-5-5-5 5-5-5Z" /><circle class="eye" cx="24" cy="30" r="3" /><circle class="eye" cx="36" cy="30" r="3" /></g></svg>
      </a>
      <div class="cf-arcade-card-text">
        <h2 id="cf-card-boss">{t('boss.title')}</h2>
        <p>{bossWeek ? t('boss.card.beaten') : t('boss.text')}</p>
      </div>
      <a class="btn primary" href="#/games/boss">{t('arcade.play')}</a>
    </article>
    <article class="cf-arcade-card" aria-labelledby="cf-card-duel" data-testid="card-duel">
      <a class="cf-arcade-card-art" href="#/games/duel" tabindex="-1" aria-hidden="true">
        <svg viewBox="0 0 60 60"><g class="cf-art-duel"><rect class="a" x="6" y="14" width="20" height="32" rx="3" /><rect class="b" x="34" y="14" width="20" height="32" rx="3" /><path class="vs" d="M27 24l3 12 3-12" /></g></svg>
      </a>
      <div class="cf-arcade-card-text">
        <h2 id="cf-card-duel">{t('duel.title')}</h2>
        <p>{t('duel.text')}</p>
      </div>
      <a class="btn primary" href="#/games/duel">{t('arcade.play')}</a>
    </article>
    {#each studyGames as g (g.id)}
      <article class="cf-arcade-card" aria-labelledby={'cf-card-' + g.id} data-testid={'card-' + g.id}>
        <a class="cf-arcade-card-art" href={'#/games/' + g.id} tabindex="-1" aria-hidden="true">
          {#if g.id === 'memory'}
            <svg viewBox="0 0 60 60"><g class="cf-art-memory"><rect x="5" y="8" width="22" height="30" rx="3" /><rect class="up" x="33" y="8" width="22" height="30" rx="3" /><rect class="up match" x="5" y="43" width="22" height="13" rx="3" /><rect x="33" y="43" width="22" height="13" rx="3" /><path d="M38 17h12M38 23h9M38 29h11" /></g></svg>
          {:else if g.id === 'wordsearch'}
            <svg viewBox="0 0 60 60"><g class="cf-art-words"><rect x="4" y="4" width="52" height="52" rx="3" /><path class="hit" d="M14 14 46 46" /><text x="14" y="18">W</text><text x="30" y="18">K</text><text x="46" y="18">P</text><text x="14" y="34">A</text><text x="30" y="34">O</text><text x="46" y="34">E</text><text x="14" y="50">N</text><text x="30" y="50">S</text><text x="46" y="50">R</text></g></svg>
          {:else if g.id === 'wordguess'}
            <svg viewBox="0 0 60 60"><g class="cf-art-guess"><rect class="none" x="3" y="12" width="15" height="15" rx="2" /><rect class="place" x="22.5" y="12" width="15" height="15" rx="2" /><rect class="none" x="42" y="12" width="15" height="15" rx="2" /><rect class="right" x="3" y="33" width="15" height="15" rx="2" /><rect class="right" x="22.5" y="33" width="15" height="15" rx="2" /><rect class="right" x="42" y="33" width="15" height="15" rx="2" /></g></svg>
          {:else}
            <svg viewBox="0 0 60 60"><g class="cf-art-hangman"><path d="M8 54h30M16 54V7h26M16 17l10-10M42 7v8" /><circle cx="42" cy="21" r="6" /><path d="M42 27v14M42 31l-7 6M42 31l7 6" /><path class="line" d="M6 46h8M18 46h8M30 46h8" /></g></svg>
          {/if}
        </a>
        {#if g.waiting}<span class="cf-card-wait" aria-hidden="true">{t('arcade.continue')}</span>{/if}
        <div class="cf-arcade-card-text">
          <h2 id={'cf-card-' + g.id}>{t(titleKey[g.id])}</h2>
          <p>{g.line}</p>
        </div>
        <a class="btn primary" href={'#/games/' + g.id}>{g.waiting ? t('arcade.continue') : t('arcade.play')}</a>
      </article>
    {/each}
  </div>
</section>
