import { test, expect, type Page } from '@playwright/test';

// Blocky: making a world, digging and building in it, and finding all of it again after leaving,
// after the app is closed, and after leaving through the app's own navigation. Blocky is for computers
// only; blocky-phone.spec.ts checks that phones don't get it.

test.skip(({ isMobile }) => isMobile, 'Blocky is played with a keyboard and mouse');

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

/** Starts playing: clicking captures the mouse. */
async function play(page: Page) {
  await page.getByTestId('blocky-resume').click();
  await expect(page.getByTestId('blocky-resume')).toBeHidden();
}

async function act(page: Page, what: 'dig' | 'build') {
  const before = Number(await game(page).getAttribute('data-edits'));
  const box = (await page.locator('.cf-bk canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: what === 'dig' ? 'left' : 'right' });
  await expect(game(page)).toHaveAttribute('data-edits', String(before + 1));
}

/** Opens the menu the way a player does: Esc lets the mouse go (the test lets go of it directly). */
async function menu(page: Page) {
  await page.evaluate(() => document.exitPointerLock());
  await expect(page.getByTestId('blocky-leave')).toBeVisible();
}

test('a new world can be dug and built in, and keeps both after leaving and reopening the app', async ({ page }) => {
  await makeWorld(page, 'Hill house');
  await play(page);
  await act(page, 'dig');
  // Slot 7 holds glass.
  await page.keyboard.press('Digit7');
  await act(page, 'build');
  await menu(page);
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

test('leaving through the app instead of the menu still saves the world', async ({ page }) => {
  await makeWorld(page, 'Quick trip');
  await play(page);
  await act(page, 'dig');
  // The back button of the browser, with the world still open.
  await page.evaluate(() => {
    if (document.pointerLockElement) document.exitPointerLock();
    location.hash = '#/games';
  });
  await expect(page.getByTestId('card-blocky')).toBeVisible();
  await expect.poll(async () => Object.keys((await saved(page))?.worlds[0]?.edits ?? {}).length).toBe(1);
});

test('worlds can be renamed and deleted, and a deleted world stays gone', async ({ page }) => {
  await makeWorld(page, 'First');
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  await page.getByTestId('blocky-name').fill('Second');
  await page.getByTestId('blocky-create').click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await menu(page);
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
  await expect.poll(async () => (await saved(page))?.worlds.length).toBe(1);
  await page.reload();
  await expect(page.getByTestId('blocky-world')).toHaveCount(1);
  await expect(page.getByTestId('blocky-world')).toContainText('Castle');
  const rec = await saved(page);
  expect(rec.deleted).toHaveLength(1);
});

test('the same seed grows the same land, so both worlds start in the same spot', async ({ page }) => {
  await page.goto('#/games/blocky');
  for (const name of ['One', 'Two']) {
    await page.getByTestId('blocky-name').fill(name);
    await page.getByLabel(/Seed/).fill('river');
    await page.getByTestId('blocky-create').click();
    await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
    await menu(page);
    await page.getByTestId('blocky-leave').click();
  }
  const [a, b] = (await saved(page)).worlds;
  expect(a.seed).toBe(b.seed);
  expect([a.player.x, a.player.z]).toEqual([b.player.x, b.player.z]);
});

test('a jump of the cursor when the mouse is captured does not swing the view round', async ({ page }) => {
  await makeWorld(page, 'Steady');
  await page.getByTestId('blocky-leave').click();
  const before = (await saved(page)).worlds[0].player;
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await play(page);
  // Chrome can report the cursor's jump to the middle of the screen as one big movement right after the
  // capture (the test browser does not, so it is sent here), then ordinary moves follow.
  await page.evaluate(async () => {
    const move = (x: number, y: number) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y }));
    move(-640, -209);
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 50));
      move(100, 0);
    }
  });
  await page.waitForTimeout(300);
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  const after = (await saved(page)).worlds[0].player;
  // Two or three of the small moves (one may be taken for the jump): 0.24 radians each, to the right.
  const turned = before.yaw - after.yaw;
  expect(turned).toBeGreaterThan(0.4);
  expect(turned).toBeLessThan(0.8);
  expect(after.pitch).toBeCloseTo(before.pitch, 3);
});

/** Holds the dig button on the middle of the view until `until` is met. */
async function holdDig(page: Page, until: () => Promise<unknown>) {
  const box = (await page.locator('.cf-bk canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until();
  await page.mouse.up();
}

async function useHeld(page: Page) {
  const box = (await page.locator('.cf-bk canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
}

async function makeSurvival(page: Page, name: string) {
  await page.goto('#/games/blocky');
  await page.getByTestId('blocky-name').fill(name);
  await page.getByLabel(/Seed/).fill('meadow');
  await page.getByText('Survival', { exact: true }).click();
  await page.getByTestId('blocky-create').click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await expect(game(page)).toHaveAttribute('data-mode', 'survival');
}

test('survival: digging takes holding, and what is dug goes into the backpack', async ({ page }) => {
  await makeSurvival(page, 'Wild');
  await expect(page.getByTestId('blocky-vitals')).toHaveAttribute('data-health', '20');
  await play(page);
  // A short click is not enough to break grass.
  await holdDig(page, () => page.waitForTimeout(150));
  await expect(game(page)).toHaveAttribute('data-edits', '0');
  // Until it breaks, not a fixed time: with few frames a second, the game runs slower than the clock.
  await holdDig(page, () => expect(game(page)).not.toHaveAttribute('data-edits', '0', { timeout: 20_000 }));
  await expect(page.getByRole('radio', { name: /Slot 1: Dirt/ })).toBeVisible();
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  const w = (await saved(page)).worlds[0];
  expect(w.mode).toBe('survival');
  expect(w.survival.slots[0]).toMatchObject({ id: 2 });
  expect(w.survival.health).toBe(20);
});

test('survival: logs become planks, sticks and a workbench, and a pickaxe at the bench earns an achievement', async ({ page }) => {
  await makeSurvival(page, 'Camp');
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  // Three logs in the backpack, as if a tree had been cut down.
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
          const get = store.get('chess');
          get.onsuccess = () => {
            const rec = get.result;
            rec.arcade.blocky.worlds[0].survival.slots[0] = { id: 6, n: 3 };
            const put = store.put(rec, 'chess');
            put.onsuccess = () => done();
            put.onerror = () => fail(put.error);
          };
        };
      })
  );
  await page.reload();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await play(page);

  const open = async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('blocky-pack')).toBeVisible();
  };
  await open();
  await expect(page.getByTestId('make-110')).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.getByTestId('make-8').click();
  await expect(page.getByTestId('make-8')).toBeDisabled();
  await page.getByTestId('make-100').click();
  await page.getByTestId('make-20').click();
  await page.getByRole('button', { name: 'Done' }).click();

  // The workbench went into slot 3: put it down in front.
  await page.keyboard.press('Digit3');
  await useHeld(page);
  await expect(page.getByRole('radio', { name: /Slot 3: empty/ })).toBeVisible();

  await open();
  await expect(page.getByText("You're at a workbench.")).toBeVisible();
  await page.getByTestId('make-110').click();
  await expect(page.getByText('Handy')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  const w = (await saved(page)).worlds[0];
  expect(w.survival.made).toEqual(expect.arrayContaining([8, 100, 20, 110]));
  expect(w.survival.slots.find((s: any) => s?.id === 110)).toMatchObject({ n: 1, wear: 60 });
});

test('survival: a long fall ends the life, and starting again brings back full health and the backpack', async ({ page }) => {
  await makeSurvival(page, 'Cliff');
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  // Put the player high in the air, carrying some dirt.
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
          const get = store.get('chess');
          get.onsuccess = () => {
            const rec = get.result;
            const w = rec.arcade.blocky.worlds[0];
            w.player.y = 62;
            w.survival.slots[4] = { id: 2, n: 5 };
            store.put(rec, 'chess').onsuccess = () => done();
          };
        };
      })
  );
  await page.reload();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
  await play(page);
  await expect(page.getByText('You fell from too high.')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('blocky-again').click();
  await expect(page.getByTestId('blocky-vitals')).toHaveAttribute('data-health', '20');
  await expect(page.getByRole('radio', { name: /Slot 5: Dirt/ })).toBeVisible();
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  const w = (await saved(page)).worlds[0];
  expect(w.survival.health).toBe(20);
  expect(w.player.y).toBeLessThan(62);
});

/** Changes the first saved world, as if it had been played that far. */
async function edit(page: Page, change: string) {
  await page.evaluate(
    (src) =>
      new Promise<void>((done) => {
        const req = indexedDB.open('course-app');
        req.onsuccess = () => {
          const store = req.result.transaction('kv', 'readwrite').objectStore('kv');
          const get = store.get('chess');
          get.onsuccess = () => {
            const rec = get.result;
            new Function('w', src)(rec.arcade.blocky.worlds[0]);
            store.put(rec, 'chess').onsuccess = () => done();
          };
        };
      }),
    change
  );
}

async function reopen(page: Page) {
  await page.reload();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(game(page)).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
}

test('night: a bed sleeps through to the next morning, becomes the start point and earns an achievement', async ({ page }) => {
  await makeSurvival(page, 'Night camp');
  await page.getByTestId('blocky-leave').click();
  await edit(page, 'w.time = 700; w.survival.slots[0] = { id: 24, n: 1 };');
  await reopen(page);
  await expect(page.getByTestId('blocky-day')).toHaveText('Day 1, night');
  await play(page);
  await useHeld(page);
  await expect(page.getByRole('radio', { name: /Slot 1: empty/ })).toBeVisible();
  // Now the bed is in the aim.
  await useHeld(page);
  await expect(page.getByText('Sleeping…')).toBeVisible();
  await expect(page.getByText('Morning of day 2')).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('Good night')).toBeVisible();
  expect(Number(await game(page).getAttribute('data-time'))).toBeGreaterThanOrEqual(1200);
  await menu(page);
  await expect(page.getByTestId('blocky-day')).toHaveText('Day 2');
  await page.getByTestId('blocky-leave').click();
  const w = (await saved(page)).worlds[0];
  expect(w.time).toBeGreaterThanOrEqual(1200);
  expect(w.survival.feats).toEqual(['slept']);
  expect(w.survival.bed).toHaveLength(3);
  expect(w.edits[w.survival.bed.join(',')]).toBe(24);
});

test('night: glooms come out in the dark and go for the player', async ({ page }) => {
  // Where they appear is random, so the walk over can take a while.
  test.setTimeout(90_000);
  await makeSurvival(page, 'Dark meadow');
  await page.getByTestId('blocky-leave').click();
  await edit(page, 'w.time = 700;');
  await reopen(page);
  await play(page);
  await expect.poll(async () => Number(await game(page).getAttribute('data-glooms')), { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(async () => Number(await page.getByTestId('blocky-vitals').getAttribute('data-health')), { timeout: 45_000 }).toBeLessThan(20);
});

test('by day, mossbacks wander the grass, and the time of day is kept with the world', async ({ page }) => {
  await makeWorld(page, 'Grazing');
  await play(page);
  await expect.poll(async () => Number(await game(page).getAttribute('data-mossbacks')), { timeout: 30_000 }).toBeGreaterThan(0);
  // Building mode has no glooms.
  expect(await game(page).getAttribute('data-glooms')).toBe('0');
  await expect.poll(async () => Number(await game(page).getAttribute('data-time'))).toBeGreaterThanOrEqual(3);
  await menu(page);
  await page.getByTestId('blocky-leave').click();
  const w = (await saved(page)).worlds[0];
  expect(w.time).toBeGreaterThanOrEqual(3);
});
