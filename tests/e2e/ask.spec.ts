import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const sampleCourse = fileURLToPath(new URL('../../examples/sample-course.json', import.meta.url));

const KEY = 'sk-ant-api03-made-up-for-the-tests';
const claude = (...pieces: string[]) =>
  [...pieces.map((text) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })), { type: 'message_delta', delta: { stop_reason: 'end_turn' } }].map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

/** Answers in place of the real service and keeps what was sent. */
async function answers(page: Page, replies: { status?: number; body: string }[]) {
  const sent: { headers: Record<string, string>; body: any }[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
    sent.push({ headers: route.request().headers(), body: route.request().postDataJSON() });
    const reply = replies[Math.min(sent.length, replies.length) - 1]!;
    return route.fulfill({ status: reply.status ?? 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body: reply.body });
  });
  return sent;
}
const panel = (page: Page) => page.getByLabel('Ask', { exact: true });
const openChat = async (page: Page) => {
  await page.getByRole('button', { name: 'Ask a question', exact: true }).click();
  await expect(panel(page)).toBeVisible();
};
async function withKey(page: Page) {
  await openChat(page);
  await panel(page).getByRole('button', { name: 'Set up a key' }).click();
  await panel(page).getByLabel('Your key for Claude').fill(KEY);
  await panel(page).getByRole('button', { name: 'Save key' }).click();
  await expect(panel(page).getByRole('button', { name: 'Send', exact: true })).toBeVisible();
}
const LESSON = './#/course/networking-basics/m1-l1';
async function importSample(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles(sampleCourse);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported “Networking basics”.')).toBeVisible();
}

test('asks about the open lesson, shows the answer and still has it after a restart', async ({ page }) => {
  const sent = await answers(page, [{ body: claude('Voltage **pushes**', ' the current: $U = R$.\n\n![x](https://example.com/spy.png) <b style="background:url(https://example.com/spy2)">bold</b>') }, { body: claude('Sure.') }]);
  await importSample(page);
  await page.goto(LESSON);
  await withKey(page);
  const chat = panel(page);
  await expect(chat.getByText('Goes along:')).toBeVisible();
  await chat.getByLabel('Your question').fill('What does voltage do?');
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  const reply = chat.getByRole('article', { name: 'Answer' });
  await expect(reply).toContainText('Voltage pushes the current');
  await expect(reply.locator('strong')).toHaveText('pushes');
  // Nothing in an answer may call another address.
  await expect(reply.locator('img')).toHaveCount(0);
  await expect(reply.locator('b')).not.toHaveAttribute('style');
  // A formula shows once: its second copy is only for screen readers.
  await expect(reply.locator('.katex-mathml')).toHaveCSS('position', 'absolute');
  expect(sent[0]!.headers['x-api-key']).toBe(KEY);
  expect(sent[0]!.body.system).toContain('<open_page>');
  expect(sent[0]!.body.messages).toEqual([{ role: 'user', content: 'What does voltage do?' }]);

  await page.reload();
  await openChat(page);
  await expect(chat.getByRole('article', { name: 'Answer' })).toContainText('Voltage pushes the current');
  await chat.getByRole('button', { name: 'Leave it out' }).click();
  await chat.getByLabel('Your question').fill('And now?');
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(chat.getByRole('article', { name: 'Answer' }).last()).toContainText('Sure.');
  expect(sent[1]!.body.messages).toHaveLength(3);
  expect(sent[1]!.body.system).not.toContain('<open_page>\n');

  await chat.getByRole('button', { name: 'New chat' }).click();
  await expect(chat.getByRole('article', { name: 'Answer' })).toHaveCount(0);
});

test('a refused key and a lost connection say what to do, and the question is not lost', async ({ page }) => {
  const sent = await answers(page, [{ status: 401, body: '{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}' }, { body: claude('Here you go.') }]);
  await page.goto('./#/home');
  await withKey(page);
  const chat = panel(page);
  await chat.getByLabel('Your question').fill('Hello?');
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(chat.getByText('Claude did not accept the key.')).toBeVisible();
  await chat.getByRole('button', { name: 'Try again' }).click();
  await expect(chat.getByRole('article', { name: 'Answer' })).toContainText('Here you go.');
  expect(sent[1]!.body.messages).toEqual([{ role: 'user', content: 'Hello?' }]);

  await page.unroute('https://api.anthropic.com/**');
  await page.route('https://api.anthropic.com/**', (route) => route.abort());
  await chat.getByLabel('Your question').fill('Still there?');
  await chat.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(chat.getByText('No connection. Your question is still here.')).toBeVisible();
});

test('without a key the question is copied for the chat of ones own', async ({ page, context }, info) => {
  test.skip(!info.project.name.includes('chromium'), 'only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.route('https://chatgpt.com/**', (route) => route.fulfill({ body: 'chat' }));
  await importSample(page);
  await page.goto(LESSON);
  await openChat(page);
  const chat = panel(page);
  await expect(chat.getByRole('button', { name: 'Send', exact: true })).toHaveCount(0);
  await chat.getByLabel('Your question').fill('What is this about?');
  const popup = page.waitForEvent('popup');
  await chat.getByRole('link', { name: 'Open ChatGPT' }).click();
  await (await popup).close();
  await expect(chat.getByText('Copied. Now paste it into ChatGPT.')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/^What is this about\?\n\nThis is open in my study app:\n\nCourse: /);
});

test('a key for the wrong company is not sent anywhere, and a key can be removed', async ({ page }) => {
  const sent = await answers(page, [{ body: claude('x') }]);
  await page.goto('./#/settings/section/ask');
  const part = page.locator('#settings-ask');
  await part.getByLabel('Your key for Claude').fill('sk-proj-this-is-from-openai');
  await part.getByRole('button', { name: 'Save key' }).click();
  await expect(part.getByRole('alert')).toContainText('It starts with sk-ant-');
  await part.getByLabel('Your key for Claude').fill(KEY);
  await part.getByRole('button', { name: 'Save key' }).click();
  await expect(part.getByText('A key for Claude is saved on this device.')).toBeVisible();
  await part.getByRole('button', { name: 'Remove key' }).click();
  await expect(part.getByLabel('Your key for Claude')).toBeVisible();
  await page.reload();
  await expect(page.locator('#settings-ask').getByLabel('Your key for Claude')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('a question from an exercise goes along without its solution, and tests have no chat', async ({ page }) => {
  const sent = await answers(page, [{ body: claude('Look at the unit.') }]);
  await importSample(page);
  await page.goto('./#/home');
  await withKey(page);
  await panel(page).getByRole('button', { name: 'Close' }).click();
  await page.goto('./#/exercise/networking-basics/m1-l1');
  await page.getByRole('button', { name: 'Ask about this question' }).click();
  await panel(page).getByRole('button', { name: 'Give me a hint' }).click();
  await expect(panel(page).getByRole('article', { name: 'Answer' })).toContainText('Look at the unit.');
  expect(sent[0]!.body.system).toContain('Not answered yet.');
  expect(sent[0]!.body.system).not.toContain('Right answer:');
  await page.goto('./#/tests');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ask a question', exact: true })).toHaveCount(0);
});
