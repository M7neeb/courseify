import { test, expect, type Page } from '@playwright/test';
import { skipLeaderboardQuestion } from './leaderboardQuestion.ts';

test.beforeEach(({ page }) => skipLeaderboardQuestion(page));

/** Resign, Abort and Offer draw sit in the side panel on wide screens and in the game menu on phones. */
async function gameButton(page: Page, name: string) {
  const side = page.locator('.cf-game-side').getByRole('button', { name, exact: true });
  if (await side.isVisible()) return side;
  const menu = page.getByRole('dialog', { name: 'Menu' });
  if (!(await menu.isVisible())) await page.locator('.cf-action-bar').getByRole('button', { name: 'Menu' }).click();
  return menu.getByRole('button', { name, exact: true });
}

// Playing the bots like on chess.com: drawing on the board, clocks, a custom bot, board settings,
// aborting, and a rated game.

async function startGame(page: Page, opts: { bot?: string; time?: string; rated?: boolean } = {}) {
  await page.goto('./#/play');
  await page.getByRole('button', { name: opts.bot ?? 'Pip 250' }).click();
  if (opts.time) await page.getByRole('button', { name: opts.time }).click();
  if (opts.rated) await page.getByLabel('Help mode').uncheck();
  await page.locator('.cf-bot-play').click();
  await expect(page.locator('.cf-board')).toBeVisible();
}

/** Holds the right button down on one square and lets go on another. */
async function rightDrag(page: Page, from: string, to: string) {
  await page.locator('.cf-board').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const a = (await page.locator(`[data-square="${from}"]`).boundingBox())!;
  const b = (await page.locator(`[data-square="${to}"]`).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up({ button: 'right' });
}

test('right-click draws arrows and coloured squares; a left click clears them', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'a mouse right-click is a desktop thing; touch uses press and hold');
  await startGame(page);
  await expect(page.locator('.cf-chat-bubble')).toBeVisible();
  const e2 = page.locator('[data-square="e2"]');
  const e4 = page.locator('[data-square="e4"]');

  await e4.click({ button: 'right' });
  await expect(e4).toHaveAttribute('data-user', 'plan');
  // A knight jump bends like an L, drawn as one solid shape.
  await rightDrag(page, 'b1', 'c3');
  const arrow = page.locator('.cf-arrows path.user');
  await expect(arrow).toHaveCount(1);
  expect((await arrow.getAttribute('d'))!.split('L').length).toBe(9);
  // Shift draws green; drawing the same arrow again removes it.
  await page.keyboard.down('Shift');
  await rightDrag(page, 'g1', 'f3');
  await page.keyboard.up('Shift');
  await expect(page.locator('.cf-arrows path.user.good')).toHaveCount(1);
  await rightDrag(page, 'b1', 'c3');
  await expect(page.locator('.cf-arrows path.user')).toHaveCount(1);

  await page.locator('[data-square="a5"]').click();
  await expect(page.locator('.cf-arrows path.user')).toHaveCount(0);
  await expect(e4).not.toHaveAttribute('data-user', /.*/);
  // Drawing never gets in the way of a move.
  await e2.click();
  await e4.click();
  await expect(page.locator('.cf-score-sheet li').first()).toHaveText(/1\.\s*e4/);
});

test('a game on the clock: both clocks show, and yours runs once both sides have moved', async ({ page }) => {
  test.setTimeout(90_000);
  await startGame(page, { time: '3 min Blitz' });
  await expect(page.getByText('3 min', { exact: true })).toBeVisible();
  const clocks = page.locator('.cf-clock');
  await expect(clocks).toHaveCount(2);
  await expect(clocks.first()).toHaveText('3:00');
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect(page.locator('.cf-score-sheet li').first()).toHaveText(/1\.\s*e4\s*\S+/, { timeout: 30_000 });
  // Now it is White's turn with both first moves made: White's clock counts down.
  const mine = page.locator('.cf-clock[data-color="w"]');
  await expect(mine).toHaveClass(/active/);
  await expect(mine).not.toHaveText('3:00', { timeout: 5_000 });
});

test('a premove plays itself as soon as the bot has moved', async ({ page }) => {
  test.setTimeout(90_000);
  await startGame(page, { time: '10 min Rapid' });
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  // While the bot thinks: queue d2-d4.
  await page.locator('[data-square="d2"]').click();
  await page.locator('[data-square="d4"]').click();
  await expect(page.locator('.cf-score-sheet li').nth(1)).toHaveText(/2\.\s*d4/, { timeout: 30_000 });
});

test('a custom bot at any strength', async ({ page }) => {
  await page.goto('./#/play');
  await page.getByRole('button', { name: /Custom bot/ }).click();
  await page.locator('.cf-custom-elo input').fill('1450');
  await expect(page.getByText('Strength: 1450')).toBeVisible();
  await page.locator('.cf-bot-play').click();
  await expect(page.getByText('Bot 1450 (1450)')).toBeVisible();
  await expect(page.getByText('A bot at 1450. Good luck!')).toBeVisible();
});

test('board settings change the colours and stay after a reload', async ({ page }) => {
  await page.goto('./#/play/analysis');
  await page.locator('.cf-board-settings summary').click();
  await page.getByRole('button', { name: 'Brown' }).click();
  await expect(page.locator('.cf-board-wrap').first()).toHaveAttribute('data-board-theme', 'brown');
  await page.getByLabel('Show coordinates').uncheck();
  await expect(page.locator('.cf-coord')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.cf-board-wrap').first()).toHaveAttribute('data-board-theme', 'brown');
  await expect(page.locator('.cf-coord')).toHaveCount(0);
});

test('a game can be aborted before your first move, and a rated game changes your rating', async ({ page }) => {
  test.setTimeout(90_000);
  await startGame(page);
  await (await gameButton(page, 'Abort')).click();
  await expect(page.locator('.cf-bot-play')).toBeVisible();
  await page.goto('./#/play/games');
  await expect(page.getByText('No games yet', { exact: false })).toBeVisible();

  await startGame(page, { rated: true });
  await expect(page.getByText('Rated', { exact: true })).toBeVisible();
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect(page.locator('.cf-score-sheet li').first()).toHaveText(/1\.\s*e4\s*\S+/, { timeout: 30_000 });
  await (await gameButton(page, 'Resign')).click();
  await (await gameButton(page, 'Yes, resign')).click();
  // No clock: the game counts for the "No timer" rating, and the loss takes points off.
  const over = page.locator('.cf-over-pop');
  await expect(over.locator('.cf-over-pool')).toHaveText('No timer');
  await expect(over.locator('.cf-rating-change.down')).toBeVisible();
  const change = Number((await over.locator('.cf-rating-change').textContent())!.replace('−', '-'));
  expect(change).toBeLessThan(0);
  // The number counts down to the new rating.
  await expect(over.locator('.cf-rating-count')).toHaveText(String(800 + change));

  // "My games" shows the rating by speed, and it is still there after a reload.
  await page.goto('./#/play/games');
  await expect(page.locator('.cf-pool[aria-pressed="true"] .cf-pool-name')).toHaveText('No timer');
  await expect(page.locator('.cf-pool-big')).toHaveText(`${800 + change}?`);
  await expect(page.getByText('1 rated game', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.locator('.cf-pool-big')).toHaveText(`${800 + change}?`);

  // Before the next rated game the picker shows what a win, draw or loss would do.
  await page.goto('./#/play');
  await page.getByLabel('Help mode').uncheck();
  await expect(page.getByText(`counts for your No timer rating (${800 + change}?)`)).toBeVisible();
  await expect(page.locator('.cf-rating-preview .up')).toHaveText(/^\+\d+$/);
  await expect(page.locator('.cf-rating-preview .down')).toHaveText(/^−\d+$/);
});

test('during a game you can step back through the moves and return to the game', async ({ page }) => {
  test.setTimeout(60_000);
  await startGame(page);
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect(page.locator('.cf-score-sheet li').first()).toHaveText(/1\.\s*e4\s*\S+/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'e4', exact: true }).click();
  await expect(page.getByText('Looking at an earlier move: 1. e4')).toBeVisible();
  // The board shows the position after 1. e4, and nothing can be moved on it.
  await expect(page.locator('.cf-pieces .cf-piece[data-on="e4"]')).toHaveCount(1);
  await expect(page.locator('.cf-sq.movable')).toHaveCount(0);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.cf-pieces .cf-piece[data-on="e2"]')).toHaveAttribute('data-piece', 'wp');
  await expect(page.getByText('Looking at an earlier move: the start')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the game' }).click();
  await expect(page.locator('.cf-viewing')).toHaveCount(0);
  await expect(page.locator('.cf-sq.movable').first()).toBeVisible();
});

test('pieces slide to their new square instead of jumping, and the piece style can be changed', async ({ page }) => {
  await page.goto('./#/play/analysis');
  // Let the engine finish starting up first, so its loading doesn't take the frames being counted.
  await expect(page.locator('.cf-engine-line')).toHaveCount(3, { timeout: 60_000 });
  const pawn = page.locator('.cf-pieces .cf-piece[data-piece="wp"]').nth(4);
  await expect(pawn).toHaveAttribute('data-on', 'e2');
  await expect(pawn).toHaveAttribute('data-set', 'classic');
  // Sample the pawn's position on every frame while it moves from e2 to e4.
  const sampling = page.evaluate(() => new Promise<number>((done) => {
    const seen = new Set<string>();
    const start = performance.now();
    const tick = () => {
      const el = document.querySelector('.cf-pieces .cf-piece.moving');
      if (el) seen.add(getComputedStyle(el).transform);
      if (performance.now() - start < 500) requestAnimationFrame(tick);
      else done(seen.size);
    };
    requestAnimationFrame(tick);
  }));
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  expect(await sampling).toBeGreaterThan(3);
  await expect(pawn).toHaveAttribute('data-on', 'e4');

  await page.locator('.cf-board-settings > summary').click();
  await page.getByRole('button', { name: 'Simple' }).click();
  await expect(pawn).toHaveAttribute('data-set', 'simple');
  await page.reload();
  await expect(page.locator('.cf-pieces .cf-piece').first()).toHaveAttribute('data-set', 'simple');
});

test('a move plays the recorded piece on a wooden board, and the board sound switch turns it off', async ({ page }) => {
  // Note the length of every sound buffer the page starts (the move sound is 0.113 s long).
  await page.addInitScript(() => {
    const w = window as unknown as { __played: number[] };
    w.__played = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      if (this.buffer && this.buffer.length > 1) w.__played.push(Math.round(this.buffer.duration * 1000));
      return start.apply(this, args);
    };
  });
  const played = () => page.evaluate(() => (window as unknown as { __played: number[] }).__played);
  await page.goto('./#/play/analysis');
  // No switch in the app's Settings is needed: the board's own one is on by default.
  await page.locator('[data-square="e2"]').click();
  await page.locator('[data-square="e4"]').click();
  await expect.poll(played).toContain(113);
  // Switch the sounds off and play Black's reply.
  await page.locator('.cf-board-settings > summary').click();
  await page.getByRole('checkbox', { name: 'Sounds' }).uncheck();
  await page.locator('.cf-board-settings > summary').click();
  const before = (await played()).length;
  await page.locator('[data-square="e7"]').click();
  await page.locator('[data-square="e5"]').click();
  await page.waitForTimeout(400);
  expect((await played()).length).toBe(before);
});

test('new board colours and the modern pieces are kept after a reload', async ({ page }) => {
  await page.goto('./#/play/analysis');
  await page.locator('.cf-board-settings > summary').click();
  await page.getByRole('button', { name: 'Wood', exact: true }).click();
  await page.getByRole('button', { name: 'Modern', exact: true }).click();
  await page.reload();
  await expect(page.locator('.cf-board-wrap').first()).toHaveAttribute('data-board-theme', 'wood');
  await expect(page.locator('.cf-pieces .cf-piece').first()).toHaveAttribute('data-set', 'modern');
});

test('restoring a backup shows its games even when the chess pages were already open', async ({ page }) => {
  await page.goto('./#/play/games');
  await expect(page.getByText('No games yet.', { exact: false })).toBeVisible();
  const backup = {
    kind: 'course-app-backup',
    schemaVersion: 2,
    courses: [],
    progress: [],
    courseMeta: [],
    settings: {},
    games: [{ id: 'restored-1', botId: 'pip', color: 'w', startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: ['e2e4', 'e7e5'], result: 'won', reason: 'resign', startedAt: '2026-01-02T10:00:00.000Z', finishedAt: '2026-01-02T10:05:00.000Z' }]
  };
  await page.goto('./#/import');
  await page.getByLabel('Or paste it here').fill(JSON.stringify(backup));
  await page.getByRole('button', { name: 'Check' }).click();
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await expect(page.getByRole('main').getByText('Backup restored.')).toBeVisible();
  await page.goto('./#/play/games');
  await expect(page.getByText('vs Pip (250)')).toBeVisible();
});
