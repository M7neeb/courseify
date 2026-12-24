import { expect, test, type Page } from '@playwright/test';
import { dictationsOf } from '../../src/core/dictation.ts';

/** A voice that says nothing but writes down what it was asked to say. */
async function voice(page: Page) {
  await page.addInitScript(() => {
    const said: { text: string; lang: string; rate: number }[] = [];
    class Utterance {
      lang = '';
      rate = 1;
      voice = null;
      onend?: () => void;
      constructor(public text: string) {}
    }
    Object.assign(window, { said });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak(u: Utterance) {
          said.push({ text: u.text, lang: u.lang, rate: u.rate });
          setTimeout(() => u.onend?.(), 20);
        },
        cancel() {},
        getVoices: () => [{ name: 'Test', lang: 'en-GB', localService: true }, { name: 'Test DE', lang: 'de-DE', localService: true }]
      }
    });
  });
}
const last = (page: Page) => page.evaluate(() => (window as unknown as { said: { text: string; lang: string; rate: number }[] }).said.at(-1)!);

test('dictation: listen, slowly too, write, see what was wrong, and the next sentence is said by itself', async ({ page }) => {
  await voice(page);
  await page.goto('./#/drills/dictation');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'English', exact: true }).click();
  await expect(main.getByRole('button', { name: "I don't know" })).toBeDisabled();
  await main.getByRole('button', { name: 'Listen', exact: true }).click();
  const first = await last(page);
  expect(first.lang).toBe('en-GB');
  expect(dictationsOf('en', 1).map((x) => x.text)).toContain(first.text);
  await expect(main.getByRole('button', { name: 'Again', exact: true })).toBeVisible();
  await main.getByRole('button', { name: 'Slowly' }).click();
  expect((await last(page)).rate).toBeLessThan(first.rate);

  // The second word is wrong, the rest is written without capitals and full stop.
  const words = first.text.toLowerCase().replace(/[.?]/g, '').split(' ');
  const field = main.getByLabel('Write what you hear');
  await field.fill([words[0], 'xx', ...words.slice(2)].join(' '));
  await field.press('Enter');
  await expect(main.locator('.cf-dictation mark')).toHaveCount(1);
  await expect(main.locator('.cf-dictation .off small')).toHaveText('xx');
  await expect(main.getByRole('button', { name: 'Next problem' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await last(page)).text).not.toBe(first.text);
  await expect(field).toHaveValue('');
  await field.fill((await last(page)).text);
  await field.press('Enter');
  await expect(main.locator('.cf-dictation')).toHaveAttribute('data-state', 'right');
  await expect(main.getByText('1 solved')).toBeVisible();

  // The language is remembered.
  await page.reload();
  await expect(main.getByRole('button', { name: 'English', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('a deck is dictated: its language is asked once, a missed word comes again, and all are done in the end', async ({ page }) => {
  await voice(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/my-cards');
  await page.getByRole('button', { name: 'Many at once' }).click();
  await page.getByLabel('One card per line').fill('the advantage - der Vorteil\nreliable - zuverlässig');
  await page.locator('.cf-add-cards > div:not([hidden])').getByLabel('Deck').fill('Unit 4');
  await page.getByRole('button', { name: 'Add cards' }).click();
  await page.goto('./#/my-cards/deck/Unit%204');
  await page.getByRole('link', { name: /Dictation/ }).click();
  await page.getByLabel('Which language are the fronts in?').selectOption('en-GB');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Listen', exact: true }).click();
  await main.getByLabel('Write what you hear').fill('nonsense');
  await main.getByRole('button', { name: 'Check' }).click();
  await expect(main.getByText('Your answer: nonsense')).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await main.getByRole('button', { name: 'Next problem' }).click();
    await main.getByLabel('Write what you hear').fill((await last(page)).text);
    await main.getByRole('button', { name: 'Check' }).click();
    await expect(main.locator('.cf-dictation')).toHaveAttribute('data-state', 'right');
  }
  await main.getByRole('button', { name: 'Next problem' }).click();
  await expect(main.getByText('All 2 written correctly')).toBeVisible();
  await expect(main.locator('.cf-word-list li')).toHaveCount(1);
  // The language is kept with the deck.
  await page.goto('./#/my-cards/dictate/Unit%204');
  await page.reload();
  await expect(main.getByRole('button', { name: 'Listen', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
