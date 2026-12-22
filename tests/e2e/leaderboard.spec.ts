import { test, expect, type Page } from '@playwright/test';
import { handle, type Env } from '../../server/leaderboard/worker.ts';
import { memoryDb } from '../../server/leaderboard/memoryDb.ts';

// The leaderboard against the real server code, running here on an in-memory database: the app's
// requests to the live address are answered by it, so nothing reaches the internet.

const LIVE = 'https://courseify-leaderboard.muneebmussawer.workers.dev';

interface Fake {
  env: Env;
  /** Ask the server directly, as another player would. */
  call(method: string, path: string, data?: unknown, auth?: string): Promise<{ status: number; body: any }>;
  offline: boolean;
  requests: string[];
}

async function fakeServer(page: Page): Promise<Fake> {
  const env: Env = { DB: memoryDb(), ORIGINS: 'http://localhost:4173' };
  let ip = 0;
  const fake: Fake = {
    env,
    offline: false,
    requests: [],
    async call(method, path, data, auth) {
      const headers: Record<string, string> = { Origin: 'http://localhost:4173', 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.9.0.${ip++}` };
      if (auth) headers.Authorization = `Bearer ${auth}`;
      const res = await handle(new Request(LIVE + path, { method, headers, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) }), env);
      return { status: res.status, body: await res.json().catch(() => null) };
    }
  };
  await page.route(LIVE + '/**', async (route) => {
    const r = route.request();
    if (fake.offline) return route.abort('internetdisconnected');
    fake.requests.push(`${r.method()} ${new URL(r.url()).pathname}`);
    const res = await handle(new Request(r.url(), { method: r.method(), headers: { ...r.headers(), 'CF-Connecting-IP': '10.1.1.1' }, body: r.postData() ?? undefined }), env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  return fake;
}

/** Someone else on the board, with one result. */
async function otherPlayer(fake: Fake, name: string, board: string, value: number) {
  const key = 'x'.repeat(43);
  const joined = await fake.call('POST', '/players', { name, key });
  expect(joined.status).toBe(200);
  const auth = `${joined.body.id}.${key}`;
  const sent = await fake.call('POST', '/results', { results: [{ id: 'r-' + name, board, value, at: new Date().toISOString() }] }, auth);
  expect(sent.body.saved).toHaveLength(1);
  return { id: joined.body.id as string, tag: joined.body.tag as string, auth };
}

async function savedAccount(page: Page): Promise<any> {
  return page.evaluate(
    () =>
      new Promise((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.leaderboard ?? null);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

/** Wins an Easy Minesweeper board without help. */
async function winMinesweeper(page: Page) {
  await page.goto('./#/games/minesweeper');
  await expect(page.locator('[data-i="40"]')).toBeVisible();
  // The last board stays on screen once it is won.
  const again = page.getByTestId('mines-result').getByRole('button', { name: 'New game' });
  if (await again.isVisible()) await again.click();
  await page.locator('[data-i="40"]').click();
  const savedBoard = () =>
    page.evaluate(
      () =>
        new Promise<{ mines: number[]; open: boolean[] } | null>((done) => {
          const req = indexedDB.open('course-app');
          req.onsuccess = () => {
            const get = req.result.transaction('kv').objectStore('kv').get('chess');
            get.onsuccess = () => done(get.result?.arcade?.mines?.current?.board ?? null);
          };
        })
    );
  // The save after the first tap is not instant: wait for this board, not the last one or an empty one.
  const fresh = (b: { mines: number[]; open: boolean[] } | null) =>
    !!b && b.mines.length > 0 && b.open[40] === true && b.open.filter(Boolean).length < b.open.length - b.mines.length;
  await expect.poll(async () => fresh(await savedBoard())).toBe(true);
  const mines = new Set<number>((await savedBoard())!.mines);
  for (let i = 0; i < 81; i++) {
    if (mines.has(i)) continue;
    const cell = page.locator(`[data-i="${i}"]`);
    if (!(await cell.evaluate((el) => el.classList.contains('open')))) await cell.click();
  }
  await expect(page.getByTestId('mines-result')).toContainText('Cleared in');
}

test('after a won game the app asks once; joining puts the result on the board and the player page', async ({ page }) => {
  const fake = await fakeServer(page);
  const lena = await otherPlayer(fake, 'Lena', 'mines.easy', 9000);

  await winMinesweeper(page);
  const sheet = page.getByRole('dialog', { name: 'Put your results on the leaderboard?' });
  await expect(sheet).toBeVisible();

  // A name that is too short is caught before anything is sent.
  const field = sheet.getByLabel('Name on the leaderboard');
  await field.fill('ab');
  await sheet.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(sheet.getByRole('alert')).not.toBeEmpty();
  expect(fake.requests.filter((r) => r.startsWith('POST /players'))).toHaveLength(0);

  await field.fill('Muneeb');
  await sheet.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(sheet).toBeHidden();
  const account = await savedAccount(page);
  expect(account).toMatchObject({ choice: 'joined', name: 'Muneeb' });
  expect(account.key).toHaveLength(43);

  // The win went up: the board shows both players, the faster time first.
  await expect.poll(() => fake.requests.filter((r) => r === 'POST /results').length).toBeGreaterThan(0);
  await page.goto('./#/games/leaderboard/mines.easy');
  const rows = page.locator('.cf-lb-list:not(.cf-lb-pinned) .cf-lb-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('You · Muneeb');
  await expect(rows.nth(1)).toContainText(`Lena#${lena.tag}`);

  // A reload asks nothing again and keeps the place.
  await page.reload();
  await expect(rows).toHaveCount(2);
  await page.waitForTimeout(1200);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Lena's page, from her row.
  await rows.nth(1).getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`#/games/players/${lena.id}$`));
  await expect(page.getByRole('heading', { name: `Lena#${lena.tag}` })).toBeVisible();
  await expect(page.locator('.cf-gamer-list')).toContainText('Minesweeper');
});

test('"Not now" is remembered: no question after the next game, and the board offers joining', async ({ page }) => {
  const fake = await fakeServer(page);
  await otherPlayer(fake, 'Lena', 'mines.easy', 9000);

  await winMinesweeper(page);
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Not now' }).click();
  await expect(sheet).toBeHidden();
  expect(await savedAccount(page)).toMatchObject({ choice: 'declined' });

  await winMinesweeper(page);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(fake.requests.filter((r) => r.startsWith('POST'))).toHaveLength(0);

  await page.goto('./#/games/leaderboard/mines.easy');
  await expect(page.locator('.cf-lb-row')).toHaveCount(1);
  await page.locator('.cf-lb-status').getByRole('button').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('results played offline wait and go up once the app is back online', async ({ page }) => {
  const fake = await fakeServer(page);
  await winMinesweeper(page);
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Name on the leaderboard').fill('Muneeb');
  await sheet.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect.poll(() => fake.requests.filter((r) => r === 'POST /results').length).toBeGreaterThan(0);

  fake.offline = true;
  await winMinesweeper(page);
  await page.goto('./#/games/leaderboard/mines.easy');
  await expect(page.locator('.cf-lb-status')).toContainText('1 result');

  fake.offline = false;
  await page.reload();
  await expect(page.locator('.cf-lb-status')).toHaveCount(0);
  const board = await fake.call('GET', '/boards/mines.easy?period=all');
  expect(board.body.entries).toHaveLength(1);
});

test('the board pages switch games and modes; an unknown player says so', async ({ page }) => {
  const fake = await fakeServer(page);
  await otherPlayer(fake, 'Lena', 'chess.blitz', 1310);
  await otherPlayer(fake, 'Tobi', 'chess.rapid', 1250);

  await page.goto('./#/games');
  await page.getByTestId('leaderboard-link').click();
  await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible();
  // All of chess ranks each player by their best speed.
  await page.getByRole('button', { name: 'All time' }).click();
  const rows = page.locator('.cf-lb-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Lena');
  await expect(rows.nth(0)).toContainText('Blitz');

  await page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: 'Rapid' }).click();
  await expect(page).toHaveURL(/#\/games\/leaderboard\/chess\.rapid$/);
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).toContainText('Tobi');

  await page.goto('./#/games/players/nobody-here');
  await expect(page.locator('.cf-lb-problem')).toBeVisible();
});

test('on a big screen the game shows its board beside it, falling back to all of chess', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const fake = await fakeServer(page);
  await otherPlayer(fake, 'Lena', 'chess.blitz', 1310);
  await page.goto('./#/play');
  await page.getByRole('button', { name: 'Pip 250' }).click();
  await page.getByRole('button', { name: 'Play Pip' }).click();
  const panel = page.locator('.cf-lb-panel');
  // Nobody has an untimed rating, so the panel shows all of chess and says why.
  await expect(panel.locator('.cf-lb-row')).toHaveCount(1);
  await expect(panel.locator('.cf-lb-row')).toContainText('Lena');
  await expect(panel.getByText('Nobody has a rating at this speed yet')).toBeVisible();
  await panel.getByRole('button', { name: 'No timer' }).click();
  await expect(panel.locator('.cf-lb-empty')).toBeVisible();
  await expect(panel.getByRole('link', { name: 'See the whole leaderboard' })).toHaveAttribute('href', '#/games/leaderboard/chess.untimed');

  // A smaller screen has no room beside the game: no panel there.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(panel).toHaveCount(0);
});

test('the profile joins, hides, renames and leaves, and the server follows each step', async ({ page }) => {
  const fake = await fakeServer(page);
  await page.goto('./#/profile');
  const mine = page.locator('.cf-lb-mine');
  await mine.getByTestId('lb-join').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Name on the leaderboard').fill('Muneeb');
  await sheet.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(sheet).toBeHidden();
  const { id, tag } = await savedAccount(page);
  await expect(mine).toContainText(`Others see you as Muneeb#${tag}`);
  expect((await fake.call('GET', `/players/${id}`)).status).toBe(200);

  // Hidden: the public page is gone, and so is the link to it.
  const show = mine.getByRole('switch', { name: 'Show me on the leaderboard' });
  await show.uncheck();
  await expect(mine).toContainText("You're hidden from the leaderboard");
  await expect(mine.getByRole('link', { name: 'See it as others do' })).toHaveCount(0);
  expect((await fake.call('GET', `/players/${id}`)).status).toBe(404);
  // A reload keeps the choice.
  await page.reload();
  await expect(show).not.toBeChecked();
  await show.check();
  await expect(mine.getByRole('link', { name: 'See it as others do' })).toBeVisible();

  // A new name keeps the four numbers.
  await mine.getByRole('button', { name: 'Change name' }).click();
  await mine.getByLabel('Name on the leaderboard').fill('Muneeb K');
  await mine.getByRole('button', { name: 'Save' }).click();
  await expect(mine).toContainText(`Muneeb K#${tag}`);
  expect((await fake.call('GET', `/players/${id}`)).body).toMatchObject({ name: 'Muneeb K', tag });

  // Leaving deletes everything on the server and asks first.
  await mine.getByRole('button', { name: 'Leave the leaderboard' }).click();
  await mine.getByRole('alertdialog').getByRole('button', { name: 'Leave the leaderboard' }).click();
  await expect(mine.getByTestId('lb-join')).toBeVisible();
  expect((await fake.call('GET', `/players/${id}`)).status).toBe(404);
  expect(await savedAccount(page)).toMatchObject({ choice: 'declined' });
});
