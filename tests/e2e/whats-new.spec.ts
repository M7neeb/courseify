import { expect, test, type Page } from '@playwright/test';
import { layNews, NEWS, newsByDay, newsSince, type NewsItem } from '../../src/core/news.ts';
import { VERSION } from '../../src/core/version.ts';

const ALL = NEWS.flatMap((r) => r.items);
const dialogOf = (page: Page) => page.getByRole('dialog', { name: /^(What's new|Neuigkeiten)$/ });
const seenHere = (page: Page) => page.evaluate(() => localStorage.getItem('courseify.newsSeen'));

/** The app as it is after an update: last open with version `seen`. */
async function updatedFrom(page: Page, seen: string, at = './#/home') {
  await page.goto('./#/library');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate((v) => {
    localStorage.setItem('courseify.newsSeen', v);
    localStorage.removeItem('courseify.newsRead');
  }, seen);
  await page.goto(at);
  await page.reload();
}

async function speak(page: Page, language: 'en' | 'de') {
  await page.goto('./#/settings');
  await page.locator('#ui-lang, select').filter({ has: page.locator('option[value="de"]') }).first().selectOption(language);
  await expect(page.locator('html')).toHaveAttribute('lang', language);
}

test('it opens once after an update, on top, with what is newer than last time', async ({ page }) => {
  await updatedFrom(page, NEWS[2]!.version);
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  const items = newsSince(NEWS[2]!.version);
  await expect(dialog.getByText(`${items.length} new things since last time. They stay under Settings.`)).toBeVisible();
  await expect(dialog.locator('[data-news]')).toHaveCount(items.length);
  await expect(dialog.getByRole('heading', { name: 'What\'s new' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Got it' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(dialog).toHaveCount(0);
});

test.describe('somebody new', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test('sees nothing on the first visit, nor on the second', async ({ page }) => {
    await page.goto('./#/home');
    await expect.poll(() => seenHere(page)).toBe(VERSION);
    await expect(page.locator('.cf-quick-btn')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    await expect(dialogOf(page)).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.cf-quick-btn')).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(dialogOf(page)).toHaveCount(0);
  });
});

test('many missed updates come together, and every one of them is there once', async ({ page }) => {
  const from = NEWS[12]!.version;
  await updatedFrom(page, from);
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  const items = newsSince(from);
  const laid = layNews(items);
  expect(laid.cards.length).toBeGreaterThanOrEqual(3);
  await expect(dialog.getByRole('article')).toHaveCount(laid.cards.length);
  const shown = await dialog.locator('[data-news]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.news));
  expect(shown.sort()).toEqual(items.map((x) => x.id).sort());
  // A row opens its text and its way there.
  const row = laid.groups.flatMap((g) => g.items).find((x) => x.show)!;
  await dialog.getByText(row.title.en, { exact: true }).click();
  await expect(dialog.getByText(row.en[0]!)).toBeVisible();
  await expect(dialog.getByRole('button', { name: `Show me: ${row.title.en}` })).toBeVisible();
});

test('it waits: not in a course, a drill, a test or a game, and not over something open', async ({ page }) => {
  await updatedFrom(page, '1.100.0', './#/drills/verbs');
  const dialog = dialogOf(page);
  for (const at of ['drills/verbs', 'tests/iq', 'games/sudoku', 'library']) {
    await page.goto(`./#/${at}`);
    await page.waitForTimeout(900);
    await expect(dialog).toHaveCount(0);
  }
  expect(await seenHere(page)).toBe('1.100.0');
  await page.goto('./#/home');
  await page.locator('.cf-quick-btn').click();
  await page.waitForTimeout(1500);
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
});

test('closing it in any way counts as seen', async ({ page, isMobile }) => {
  const dialog = dialogOf(page);
  const ways: Record<string, () => Promise<unknown>> = {
    'the X': () => dialog.getByRole('button', { name: 'Close' }).click(),
    Escape: () => page.keyboard.press('Escape'),
    back: () => page.goBack(),
    'leaving the app': () => page.goto('about:blank'),
    ...(isMobile ? {} : { 'a click beside it': () => page.mouse.click(5, 300) })
  };
  for (const [name, close] of Object.entries(ways)) {
    await updatedFrom(page, '1.100.0');
    await expect(dialog, name).toBeVisible();
    await close();
    await expect(dialog, name).toHaveCount(0);
    await page.goto('./#/home');
    await page.reload();
    await expect(page.locator('.cf-quick-btn')).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(dialog, name).toHaveCount(0);
  }
});

test('the version number in Settings opens all of it again, by date, with the older ones behind a button', async ({ page }) => {
  await page.goto('./#/settings');
  const version = page.getByRole('button', { name: `Version ${VERSION}` });
  await version.click();
  const dialog = dialogOf(page);
  await expect(dialog.getByText('Everything that is new, the latest first.')).toBeVisible();
  const days = newsByDay();
  await expect(dialog.locator('[data-news]')).toHaveCount(days[0]!.cards.length + days[0]!.rows.length);
  for (let i = 1; i < days.length; i += 1) {
    await dialog.getByRole('button', { name: 'Show older news' }).click();
    // The new part takes the focus.
    await expect(dialog.getByRole('heading', { level: 3 }).nth(i)).toBeFocused();
  }
  await expect(dialog.getByRole('button', { name: 'Show older news' })).toHaveCount(0);
  await expect(dialog.locator('[data-news]')).toHaveCount(ALL.length);
  await dialog.getByRole('button', { name: 'Got it' }).click();
  await expect(version).toBeFocused();
  // The search leads there as well.
  await page.goto('./#/settings/section/whats-new');
  await expect(dialog).toBeVisible();
});

test('the German page has no English in it, and the other way round', async ({ page }) => {
  for (const [lang, other] of [['de', 'en'], ['en', 'de']] as const) {
    await speak(page, lang);
    await page.goto('./#/settings/section/whats-new');
    const dialog = dialogOf(page);
    await expect(dialog).toBeVisible();
    const older = dialog.getByRole('button', { name: lang === 'de' ? 'Ältere Neuigkeiten zeigen' : 'Show older news' });
    while (await older.count()) await older.click();
    for (const more of await dialog.locator('.cf-latest-more').all()) await more.click();
    const text = await dialog.evaluate((el) => el.textContent!);
    for (const x of ALL) {
      expect(text).toContain(x.title[lang]);
      expect(text, x.id).not.toContain(x.title[other]);
      for (const line of x[lang]) expect(text, x.id).toContain(line);
      for (const line of x[other]) expect(text, x.id).not.toContain(line);
    }
    expect(text).not.toMatch(/whatsnew\./);
    await page.keyboard.press('Escape');
  }
});

test('it works with the keyboard alone', async ({ page }) => {
  await updatedFrom(page, NEWS[2]!.version);
  const dialog = dialogOf(page);
  await expect(dialog.getByRole('heading', { name: 'What\'s new' })).toBeFocused();
  // What the pictures show is left out: nothing in them can be reached or is read out.
  await expect(dialog.locator('.cf-latest-art:not([aria-hidden="true"][inert])')).toHaveCount(0);
  const names: string[] = [];
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { inside: el === document.body || el.closest('.cf-latest') !== null, name: el.getAttribute('aria-label') ?? el.textContent!.trim() };
    });
    expect(at.inside).toBe(true);
    names.push(at.name);
    if (at.name === 'Got it') break;
  }
  expect(names).toContain('Close');
  const items = newsSince(NEWS[2]!.version);
  for (const x of items.filter((i) => i.show)) expect(names).toContain(`Show me: ${x.title.en}`);
  const more = dialog.locator('.cf-latest-more').first();
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(more).toBeFocused();
  const card = dialog.getByRole('article').filter({ has: page.locator('.cf-latest-more[aria-expanded="true"]') });
  await expect(card.getByRole('listitem').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a title never stands outside its picture, also on a small phone with large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['de', 'en'] as const) {
    await speak(page, lang);
    // Every entry that can be a card is one at some point.
    for (const from of [NEWS[3]!.version, NEWS[12]!.version, NEWS[NEWS.length - 1]!.version]) {
      await page.evaluate((v) => {
        localStorage.setItem('courseify.newsSeen', v);
        localStorage.removeItem('courseify.newsRead');
      }, from);
      await page.goto('./#/home');
      await page.reload();
      await expect(dialogOf(page)).toBeVisible();
      await page.addStyleTag({ content: '.cf-latest-pic > :is(h3, h4) { font-size: 2rem !important }' });
      const out = await dialogOf(page).locator('.cf-latest-pic').evaluateAll((pics) => pics.filter((pic) => {
        const p = pic.getBoundingClientRect();
        const h = pic.querySelector('h3, h4')!.getBoundingClientRect();
        return h.top < p.top - 1 || h.bottom > p.bottom + 1 || h.right > p.right + 1;
      }).length);
      expect(out).toBe(0);
      expect(await dialogOf(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
});

/** What stands on the screen an entry leads to. */
async function arrived(page: Page, item: NewsItem) {
  await expect(dialogOf(page), item.id).toHaveCount(0);
  if (typeof item.show === 'object' && 'open' in item.show) {
    await expect(page.locator(item.show.open === 'quick' ? '.cf-quick' : '.cf-ask').first(), item.id).toBeVisible();
    return;
  }
  // An address can grow: a worksheet adds its number.
  if (typeof item.show === 'string') await expect.poll(() => new URL(page.url()).hash.startsWith(item.show as string), item.id).toBe(true);
  else await expect.poll(() => new URL(page.url()).hash, item.id).not.toMatch(/^#\/(settings|home)?$/);
  await expect(page.getByRole('main').getByRole('heading').first(), item.id).toBeVisible();
  await expect(page.getByText(/not found|does not exist|no longer (here|exists)|isn't here/i), item.id).toHaveCount(0);
}

const WITH_SHOW = ALL.filter((x) => x.show);
const PARTS = 4;
for (let part = 0; part < PARTS; part += 1) {
  test(`every "Show me" leads to the thing itself, part ${part + 1}`, async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const item of WITH_SHOW.filter((_, i) => i % PARTS === part)) {
      await page.goto('./#/settings');
      await page.getByRole('button', { name: `Version ${VERSION}` }).click();
      const dialog = dialogOf(page);
      const entry = dialog.locator(`[data-news="${item.id}"]`);
      await expect(dialog).toBeVisible();
      while (!(await entry.count())) await dialog.getByRole('button', { name: 'Show older news' }).click();
      if (await entry.locator('summary').count()) await entry.locator('summary').click();
      await entry.getByRole('button', { name: `Show me: ${item.title.en}` }).click();
      await arrived(page, item);
      if (await page.locator('.cf-quick, .cf-ask').count()) await page.keyboard.press('Escape');
    }
    expect(errors).toEqual([]);
  });
}

test('"Show me" opens the right way to add cards, and a deck of your own', async ({ page }) => {
  await page.goto('./#/my-cards/new/many');
  const add = page.locator('.cf-add-cards');
  await expect(add.getByRole('button', { name: 'Many at once' })).toHaveAttribute('aria-pressed', 'true');
  await add.locator('textarea').last().fill('reliable - zuverlässig\nto avoid - vermeiden');
  await add.locator('> div:not([hidden])').getByLabel('Deck', { exact: true }).fill('Unit 4');
  await add.getByRole('button', { name: 'Add cards', exact: true }).click();
  await page.goto('./#/my-cards/new/picture');
  await expect(add.getByRole('button', { name: 'From a picture' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'New cards' })).toBeInViewport();

  await page.goto('./#/settings/section/whats-new');
  await dialogOf(page).locator('[data-news="learn-deck"] summary').click();
  await dialogOf(page).getByRole('button', { name: 'Show me: Learn a deck until it sticks' }).click();
  await expect(page).toHaveURL(/#\/my-cards\/learn\/Unit%204$/);
});

test.describe('without a connection', () => {
  test.use({ serviceWorkers: 'allow' });
  test('it opens too, pictures and all', async ({ page, context }) => {
    test.slow();
    await page.goto('./#/library');
    // The first visit puts the whole app aside.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(async () => {
      for (const name of await caches.keys()) if ((await (await caches.open(name)).keys()).some((r) => r.url.includes('WhatsNew'))) return true;
      return false;
    }), { timeout: 40_000 }).toBe(true);
    await page.reload();
    await page.evaluate(() => localStorage.setItem('courseify.newsSeen', '1.100.0'));
    await context.setOffline(true);
    await page.goto('./#/home');
    await page.reload();
    await expect(dialogOf(page)).toBeVisible();
    await expect(dialogOf(page).locator('.cf-latest-art svg').first()).toBeVisible();
  });
});
