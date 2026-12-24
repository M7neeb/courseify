import { expect, test, type Page } from '@playwright/test';
import { listeningOf } from '../../src/core/listening.ts';

/** A voice that says nothing but writes down what it was asked to say. */
async function voice(page: Page) {
  await page.addInitScript(() => {
    const said: { text: string; rate: number; pitch: number }[] = [];
    class Utterance {
      lang = '';
      rate = 1;
      pitch = 1;
      voice = null;
      onstart?: () => void;
      onend?: () => void;
      constructor(public text: string) {}
    }
    Object.assign(window, { said });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    let at = 0;
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak(u: Utterance) {
          said.push({ text: u.text, rate: u.rate, pitch: u.pitch });
          at += 15;
          setTimeout(() => u.onstart?.(), at);
          setTimeout(() => u.onend?.(), at + 14);
        },
        cancel: () => (at = 0),
        getVoices: () => [{ name: 'Test', lang: 'en-GB', localService: true }]
      }
    });
  });
}
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: { text: string; rate: number; pitch: number }[] }).said);

test('listening: questions first, the whole text is read, marked answers, the spot can be heard, and the best result is kept', async ({ page }) => {
  await voice(page);
  const [text] = listeningOf(1);
  await page.goto('./#/drills/listening');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: new RegExp(`^${text!.title}`) }).click();
  await expect(main.getByRole('heading', { name: text!.title })).toBeFocused();
  // The text itself stays hidden until the answers are in.
  await expect(main.getByText(text!.lines[2]![1])).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Hand in' })).toBeDisabled();
  await main.getByRole('button', { name: 'Listen', exact: true }).click();
  expect((await said(page)).map((x) => x.text)).toEqual(text!.lines.map(([, line]) => line));
  await expect(main.getByRole('button', { name: 'Again', exact: true })).toBeVisible();

  // Everything right but the first.
  const items = main.locator('.cf-listening-questions > li');
  for (const [i, q] of text!.questions.entries()) {
    const item = items.nth(i);
    if (q.kind === 'gap') await item.getByRole('textbox').fill(q.answers[0]!);
    else if (q.kind === 'pick') await item.getByRole('radio', { name: q.options[i === 0 ? 1 : 0], exact: true }).check();
    else await item.getByRole('radio', { name: { true: 'True', false: 'False', open: 'Not in the text' }[q.answer], exact: true }).check();
  }
  await main.getByRole('button', { name: 'Hand in' }).click();
  await expect(main.getByText(`${text!.questions.length - 1} of ${text!.questions.length} right.`)).toBeVisible();
  await expect(items.first()).toHaveAttribute('data-state', 'wrong');
  await expect(items.nth(1)).toHaveAttribute('data-state', 'right');
  await expect(main.getByText(text!.lines[2]![1])).toBeVisible();
  await items.first().getByRole('button', { name: 'Hear the spot' }).click();
  const q = text!.questions[0]!;
  expect((await said(page)).at(-1)!.text).toBe(text!.lines[q.at!]![1]);

  await main.getByRole('button', { name: 'Next text' }).click();
  await expect(main.getByRole('button', { name: new RegExp(`^${text!.title}`) })).toContainText('Best: 83%');
  await page.reload();
  await expect(main.getByRole('button', { name: new RegExp(`^${text!.title}`) })).toContainText('Best: 83%');
});

test('like in the exam: twice at most and not slowly; two people sound different', async ({ page }) => {
  await voice(page);
  await page.goto('./#/drills/listening');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: /^The wrong delivery/ }).click();
  await main.getByLabel(/^Like in the exam/).check();
  await expect(main.getByRole('button', { name: 'Slowly' })).toHaveCount(0);
  await main.getByRole('button', { name: 'Listen', exact: true }).click();
  const [first, second] = await said(page);
  expect(first!.pitch).not.toBe(second!.pitch);
  await expect(main.getByText('1 left')).toBeVisible();
  await main.getByRole('button', { name: 'Again', exact: true }).click();
  await expect(main.getByText('0 left')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Again', exact: true })).toBeDisabled();
  // Open questions are asked about before handing in.
  let asked = '';
  page.once('dialog', (d) => ((asked = d.message()), void d.dismiss()));
  await main.getByRole('button', { name: 'Hand in' }).click();
  expect(asked).toBe('6 questions are still open. Hand in anyway?');
  await expect(main.getByRole('heading', { name: 'The text' })).toHaveCount(0);
});

test('every text fits the smallest phone, before and after', async ({ page }) => {
  await voice(page);
  await page.setViewportSize({ width: 320, height: 640 });
  page.on('dialog', (d) => void d.accept());
  await page.goto('./#/drills/listening');
  const main = page.getByRole('main');
  for (const [level, name] of [[1, 'Easy'], [3, 'Hard']] as const) {
    await main.getByRole('button', { name, exact: true }).click();
    for (const l of listeningOf(level)) {
      await main.getByRole('button', { name: new RegExp(`^${l.title}`) }).click();
      await main.getByRole('button', { name: 'Listen', exact: true }).click();
      await main.getByRole('button', { name: 'Hand in' }).click();
      await expect(main.getByRole('heading', { name: 'The text' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), l.id).toBeLessThanOrEqual(320);
      await main.getByRole('button', { name: 'All texts' }).click();
    }
  }
});
