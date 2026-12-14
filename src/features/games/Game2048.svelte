<script lang="ts">
  // 2048: swipe (or use the arrow keys) to slide every tile; equal tiles merge. The game is saved
  // after every move, and the best score and tile update as you go.
  import { onDestroy, onMount, untrack } from 'svelte';
  import ArcadeHead from './ArcadeHead.svelte';
  import { typingIn } from '../../ui/keys.ts';
  import { canMove, fromGrid, highest, move, newTiles, spawn, toGrid, type Direction, type Tile } from '../../core/game2048.ts';
  import { report } from '../leaderboard/leaderboard.svelte.ts';
  import LbPanel from '../leaderboard/LbPanel.svelte';
  import { record2048, takeBack2048, type Save2048 } from '../../core/arcade.ts';
  import { arcadeRecord, chess, saveArcade } from '../play/chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  function startFrom(save: Save2048 | undefined) {
    return save ? fromGrid(save.grid) : newTiles();
  }

  const first = untrack(() => arcadeRecord().g2048.current);
  let tiles = $state<Tile[]>(startFrom(first));
  let gone = $state<Tile[]>([]);
  let score = $state(first?.score ?? 0);
  let help = $state(first?.help ?? false);
  let helpOffNext = $state(false);
  let goingOn = $state(first?.goingOn ?? false);
  let at = first?.at ?? '';
  let nextId = 100;
  let prev: { tiles: Tile[]; score: number } | null = $state(null);
  let over = $state(untrack(() => !canMove(tiles)));
  let ended = false;

  const best = $derived(chess.record.arcade?.g2048.best ?? 0);
  const won = $derived(highest(tiles) >= 2048 && !goingOn);

  onMount(() => {
    if (!first) void persist();
    window.addEventListener('keydown', onKey);
  });
  onDestroy(() => window.removeEventListener('keydown', onKey));

  async function persist() {
    at = new Date().toISOString();
    let rec = arcadeRecord();
    // A new best counts straight away, so it is kept even if the game is never finished.
    if (!help && (score > rec.g2048.best || highest(tiles) > rec.g2048.bestTile)) rec = record2048(rec, score, highest(tiles), false, false);
    const current: Save2048 = { grid: toGrid(tiles), score, help, at, ...(goingOn ? { goingOn: true } : {}) };
    const check = rec !== arcadeRecord();
    await saveArcade({ ...rec, g2048: { ...rec.g2048, current } }, check);
  }

  let goneTimer: ReturnType<typeof setTimeout> | undefined;
  function go(dir: Direction) {
    if (over || won) return;
    const res = move(tiles, dir);
    if (!res.moved) return;
    prev = { tiles: tiles.map((x) => ({ ...x, merged: false, fresh: false })), score };
    score += res.gained;
    tiles = spawn(res.tiles, nextId++);
    gone = res.gone;
    clearTimeout(goneTimer);
    goneTimer = setTimeout(() => (gone = []), 130);
    if (!canMove(tiles)) void finish();
    else void persist();
  }

  async function finish() {
    over = true;
    if (ended) return;
    ended = true;
    const rec = record2048(arcadeRecord(), score, highest(tiles), help, true);
    await saveArcade(rec, true);
    if (!help && score > 0) void report('2048', score, { score, tile: highest(tiles) });
  }

  async function undo() {
    if (!help || !prev) return;
    const counted = ended;
    tiles = prev.tiles;
    score = prev.score;
    prev = null;
    over = false;
    ended = false;
    if (counted) await saveArcade(takeBack2048(arcadeRecord()));
    await persist();
  }

  function newGame() {
    if (!over && score > 0 && !ended) {
      // A game left unfinished still counts as played.
      const rec = record2048(arcadeRecord(), score, highest(tiles), help, true);
      void saveArcade(rec);
      if (!help) void report('2048', score, { score, tile: highest(tiles) });
    }
    tiles = newTiles();
    score = 0;
    prev = null;
    over = false;
    ended = false;
    goingOn = false;
    help = false;
    helpOffNext = false;
    void persist();
  }

  function keepGoing() {
    goingOn = true;
    void persist();
  }

  function setHelp(on: boolean) {
    if (on) {
      help = true;
      helpOffNext = false;
    } else if (score === 0) help = false;
    else helpOffNext = true;
    void persist();
  }

  function onKey(e: KeyboardEvent) {
    if (typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const dir: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
    const d = dir[e.key];
    if (!d) return;
    e.preventDefault();
    go(d);
  }

  // Swipes on the board.
  let start: { x: number; y: number } | null = null;
  function down(e: PointerEvent) {
    start = { x: e.clientX, y: e.clientY };
  }
  function up(e: PointerEvent) {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  }

  const tier = (v: number) => (v > 4096 ? 'big' : String(v));
</script>

<section class="cf-arcade cf-2048" data-testid="game-2048">
  <ArcadeHead title={t('g2048.title')} />

  <div class="cf-arcade-stats">
    <span class="cf-2048-score"><span class="cf-2048-score-label">{t('g2048.score')}</span><strong data-testid="g2048-score">{score}</strong></span>
    <span class="cf-2048-score"><span class="cf-2048-score-label">{t('g2048.best')}</span><strong data-testid="g2048-best">{Math.max(best, help ? 0 : score)}</strong></span>
  </div>

  <div
    class="cf-2048-board"
    role="application"
    aria-label={t('g2048.boardLabel')}
    aria-describedby="cf-2048-help"
    data-testid="g2048-board"
    onpointerdown={down}
    onpointerup={up}
    onpointercancel={() => (start = null)}
  >
    {#each Array(16) as _, i (i)}<span class="cf-2048-slot" style:--r={Math.floor(i / 4)} style:--c={i % 4}></span>{/each}
    {#each gone as tile (tile.id + '-gone')}
      <span class="cf-2048-tile" data-v={tier(tile.value)} style:--r={tile.row} style:--c={tile.col}><span>{tile.value}</span></span>
    {/each}
    {#each tiles as tile (tile.id)}
      <span class="cf-2048-tile" class:merged={tile.merged} class:fresh={tile.fresh} data-v={tier(tile.value)} data-value={tile.value} style:--r={tile.row} style:--c={tile.col}><span>{tile.value}</span></span>
    {/each}

    {#if over || won}
      <div class="cf-2048-over" role="status" data-testid="g2048-over">
        <p class="cf-arcade-result-title">{won ? t('g2048.won') : t('g2048.over')}</p>
        <p>{t('g2048.final', { score })}</p>
        <div class="cf-arcade-result-actions">
          {#if won}<button type="button" class="btn primary" onclick={keepGoing}>{t('g2048.keepGoing')}</button>{/if}
          {#if over && help && prev}<button type="button" class="btn" onclick={undo}>{t('g2048.undo')}</button>{/if}
          <button type="button" class="btn" class:primary={!won} onclick={newGame}>{t('arcade.newGame')}</button>
        </div>
      </div>
    {/if}
  </div>

  <p class="muted small" id="cf-2048-help">{t('g2048.howto')}</p>

  <div class="cf-arcade-controls">
    {#if help}<button type="button" class="btn" onclick={undo} disabled={!prev}>{t('g2048.undo')}</button>{/if}
    <button type="button" class="btn" onclick={newGame}>{t('arcade.newGame')}</button>
  </div>

  <label class="cf-check cf-help-switch">
    <input type="checkbox" role="switch" checked={help && !helpOffNext} onchange={(e) => setHelp(e.currentTarget.checked)} />
    <span>{t('arcade.help')}</span>
  </label>
  <p class="muted small">{helpOffNext ? t('arcade.helpOffNext') : help ? t('g2048.helpOn') : t('g2048.helpOff')}</p>
  <LbPanel board="2048" />
</section>
