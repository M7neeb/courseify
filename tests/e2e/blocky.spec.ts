import { test, expect, type Page } from '@playwright/test';

// Blocky: making a world, digging and building in it, and finding all of it again after leaving,
// after the app is closed, and after leaving through the app's own navigation.

async function saved(page: Page): Promise<any> {
  return page.evaluate(
    () =>
      new Promise((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onerror = () => fail(req.error);
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get('chess');
          get.onsuccess = () => done(get.result?.arcade?.blocky ?? null);
          get.onerror = () => fail(get.error);
        };
      })
  );
}

const game = (page: Page) => page.getByTestId('blocky-game');

async function makeWorld(page: Page, name: string, seed = 'meadow') {
  await page.goto('#/games/blocky');
  await page.getByTestId('blocky-name').fill(name);
  await page.getByLabel(/Seed/).fill(seed);
  await page.getByTestId('blocky-create').click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
}

/** Starts playing: on a computer that means capturing the mouse; a phone plays at once. */
async function play(page: Page, phone: boolean) {
  if (!phone) {
    await page.getByTestId('blocky-resume').click();
    await expect(page.getByTestId('blocky-resume')).toBeHidden();
  }
}

async function act(page: Page, phone: boolean, what: 'dig' | 'build') {
  const before = Number(await game(page).getAttribute('data-edits'));
  if (phone) {
    const tool = page.getByTestId('blocky-tool');
    if ((await tool.getAttribute('aria-pressed')) !== String(what === 'dig')) await tool.click();
    const vp = page.viewportSize()!;
    await page.touchscreen.tap(vp.width / 2, vp.height / 2);
  } else {
    const box = (await page.locator('.cf-bk canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: what === 'dig' ? 'left' : 'right' });
  }
  await expect(game(page)).toHaveAttribute('data-edits', String(before + 1));
}

/** Opens the menu the way a player does: Esc lets the mouse go on a computer, a phone has a button. */
async function menu(page: Page, phone: boolean) {
  if (phone) await page.getByTestId('blocky-menu').click();
  else await page.evaluate(() => document.exitPointerLock());
  await expect(page.getByTestId('blocky-leave')).toBeVisible();
}

test('a new world can be dug and built in, and keeps both after leaving and reopening the app', async ({ page, isMobile }) => {
  await makeWorld(page, 'Hill house');
  await play(page, isMobile);
  await act(page, isMobile, 'dig');
  // Slot 7 holds glass.
  if (isMobile) await page.getByRole('radio', { name: /Slot 7/ }).click();
  else await page.keyboard.press('Digit7');
  await act(page, isMobile, 'build');
  await menu(page, isMobile);
  await page.getByTestId('blocky-leave').click();

  const list = page.getByTestId('blocky-world');
  await expect(list).toHaveCount(1);
  await expect(list).toContainText('Hill house');
  const rec = await saved(page);
  const edits = rec.worlds[0].edits as Record<string, number>;
  expect(Object.values(edits)).toContain(10);
  expect(rec.worlds[0].player).toBeTruthy();
  expect(rec.worlds[0].slot).toBe(6);

  await page.reload();
  await expect(page.getByTestId('blocky-world')).toContainText('Hill house');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await expect(game(page)).toHaveAttribute('data-edits', String(Object.keys(edits).length));
  await expect(page.getByRole('radio', { name: /Slot 7: Glass/ })).toHaveAttribute('aria-checked', 'true');

  await page.goto('#/games');
  await expect(page.getByTestId('card-blocky')).toContainText('Last played: Hill house');
});

test('leaving through the app instead of the menu still saves the world', async ({ page, isMobile }) => {
  await makeWorld(page, 'Quick trip');
  await play(page, isMobile);
  await act(page, isMobile, 'dig');
  // The back button of the browser, with the world still open.
  await page.evaluate(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    location.hash = '#/games';
  });
  await expect(page.getByTestId('card-blocky')).toBeVisible();
  await expect.poll(async () => Object.keys((await saved(page))?.worlds[0]?.edits ?? {}).length).toBe(1);
});

test('worlds can be renamed and deleted, and a deleted world stays gone', async ({ page, isMobile }) => {
  await makeWorld(page, 'First');
  await menu(page, isMobile);
  await page.getByTestId('blocky-leave').click();
  await page.getByTestId('blocky-name').fill('Second');
  await page.getByTestId('blocky-create').click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await menu(page, isMobile);
  await page.getByTestId('blocky-leave').click();
  await expect(page.getByTestId('blocky-world')).toHaveCount(2);

  const first = page.getByTestId('blocky-world').filter({ hasText: 'First' });
  await first.getByRole('button', { name: 'Rename' }).click();
  await page.getByLabel('Name', { exact: true }).first().fill('Castle');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('blocky-world').filter({ hasText: 'Castle' })).toHaveCount(1);

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('blocky-world').filter({ hasText: 'Second' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('blocky-world')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('blocky-world')).toHaveCount(1);
  await expect(page.getByTestId('blocky-world')).toContainText('Castle');
  const rec = await saved(page);
  expect(rec.deleted).toHaveLength(1);
});

test('the same seed grows the same land, so both worlds start in the same spot', async ({ page, isMobile }) => {
  await page.goto('#/games/blocky');
  for (const name of ['One', 'Two']) {
    await page.getByTestId('blocky-name').fill(name);
    await page.getByLabel(/Seed/).fill('river');
    await page.getByTestId('blocky-create').click();
    await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await menu(page, isMobile);
    await page.getByTestId('blocky-leave').click();
  }
  const [a, b] = (await saved(page)).worlds;
  expect(a.seed).toBe(b.seed);
  expect([a.player.x, a.player.z]).toEqual([b.player.x, b.player.z]);
});
