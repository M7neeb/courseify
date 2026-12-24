import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';

// A course that teaches German in Urdu: its German can be heard everywhere it is shown.
const quiz = (id: string, questions: object[]) => ({ id, type: 'quiz', questions });
const course = {
  schemaVersion: 2,
  id: 'say-demo',
  title: 'جرمن زبان',
  language: 'ur',
  languages: ['ur'],
  voice: 'de-DE',
  modules: [
    {
      id: 'm1',
      title: 'پہلا قدم',
      lessons: [
        {
          id: 'm1-l1',
          title: 'سلام',
          blocks: [
            { id: 'b1', type: 'text', markdown: 'صبح کو \u2066Guten **Morgen**, Frau Khan!\u2069 کہیں۔\n\n- \u2066-en\u2069 جمع ہے' },
            {
              id: 'b2',
              type: 'dialogue',
              title: 'بیکری میں',
              lines: [
                { who: 'Ali', text: 'Guten Tag!', translation: 'سلام!' },
                { who: 'Sara', text: 'Was möchten Sie?', translation: 'آپ کیا چاہتے ہیں؟' },
                { who: 'Ali', text: 'Ein Brot, bitte.', translation: 'ایک روٹی۔' }
              ]
            },
            { id: 'b3', type: 'flashcards', cards: [{ front: 'das Brot, -e', back: 'روٹی' }] },
            quiz('b4', [
              { id: 'q1', kind: 'short-answer', prompt: 'سنیں اور لکھیں۔', say: 'Ein Brot, bitte.', answer: ['Ein Brot bitte'], explanation: '**Brot** = روٹی' },
              { id: 'q2', kind: 'multiple-choice', prompt: 'دن کا سلام؟', options: ['Gute Nacht!', 'Guten Tag!'], answer: 1, explanation: 'دن میں **Guten Tag**۔' }
            ])
          ]
        }
      ]
    }
  ]
};

type Said = { text: string; lang: string; rate: number; voice: string | null };

async function start(page: Page, content: object = course) {
  await page.addInitScript(() => {
    const said: unknown[] = [];
    let queue: { onend?: () => void; onerror?: () => void }[] = [];
    class Utterance {
      lang = ''; rate = 1; pitch = 1; voice: { name: string } | null = null; onend?: () => void; onerror?: () => void; onstart?: () => void;
      constructor(public text: string) {}
    }
    Object.assign(window, { said });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true });
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak(u: Utterance) { said.push({ text: u.text, lang: u.lang, rate: u.rate, voice: u.voice?.name ?? null }); queue.push(u); },
        cancel() { const q = queue; queue = []; q.forEach((u) => u.onerror?.()); },
        getVoices: () => [{ name: 'Eddy (Deutsch)', lang: 'de-DE', localService: true }, { name: 'Anna', lang: 'de-DE', localService: true }],
        finish() { const q = queue; queue = []; q.forEach((u) => u.onend?.()); }
      }
    });
  });
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(content)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/say-demo/m1-l1');
}
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: Said[] }).said);
const finish = (page: Page) => page.evaluate(() => (window.speechSynthesis as unknown as { finish(): void }).finish());

test('a tapped word says its whole sentence in German, and slowly the second time', async ({ page }) => {
  await start(page);
  const word = page.locator('.block.text .cf-say', { hasText: 'Morgen' });
  await word.click();
  await expect(word).toHaveClass(/speaking/);
  await finish(page);
  await expect(word).not.toHaveClass(/speaking/);
  await word.click();
  const [one, two] = await said(page);
  expect(one).toMatchObject({ text: 'Guten Morgen, Frau Khan!', lang: 'de-DE', voice: 'Anna' });
  expect(two!.text).toBe(one!.text);
  expect(two!.rate).toBeLessThan(one!.rate);
  // The ending "-en" is no word, and Urdu is never tappable.
  expect(await page.locator('.block.text li .cf-say').count()).toBe(0);
  // Nothing reads the Urdu with a foreign voice.
  await expect(page.getByRole('button', { name: 'Read aloud' })).toHaveCount(0);
});

test('a conversation is heard first, read after, and then played with one part of your own', async ({ page }) => {
  await start(page);
  const talk = page.locator('.block.dialogue');
  await expect(talk.getByText('Was möchten Sie?')).toHaveCount(0);
  await talk.getByRole('button', { name: 'Listen', exact: true }).first().click();
  expect((await said(page)).map((s) => s.text)).toEqual(['Guten Tag!', 'Was möchten Sie?', 'Ein Brot, bitte.']);
  await finish(page);
  await talk.getByLabel('Text').check();
  await talk.getByLabel('Translation').check();
  await expect(talk.getByText('Was möchten Sie?')).toBeVisible();
  await expect(talk.getByText('آپ کیا چاہتے ہیں؟')).toBeVisible();

  await talk.getByRole('button', { name: 'Ali', exact: true }).click();
  await expect(talk.getByText('Your turn')).toBeVisible();
  await expect(talk.getByText('Guten Tag!')).toHaveCount(0);
  await talk.getByRole('button', { name: 'Listen and compare' }).click();
  await expect(talk.getByText('Guten Tag!')).toBeVisible();
  await talk.getByRole('button', { name: 'Go on' }).click();
  expect((await said(page)).at(-1)!.text).toBe('Was möchten Sie?');
  await finish(page);
  await talk.getByRole('button', { name: 'Listen and compare' }).click();
  await talk.getByRole('button', { name: 'Go on' }).click();
  await expect(talk.getByText('Done.')).toBeVisible();
  await talk.getByRole('button', { name: 'Back to the whole conversation' }).click();
  await expect(talk.getByRole('button', { name: 'Listen', exact: true }).first()).toBeVisible();
});

test('flashcards, listening questions and answers can be heard; bold text is bold', async ({ page }) => {
  await start(page);
  await page.locator('.flashcard').getByRole('button', { name: 'Listen' }).click();
  expect((await said(page)).at(-1)!.text).toBe('das Brot');
  await page.locator('.flashcard-swap input').check();
  await expect(page.locator('.flashcard')).toContainText('روٹی');
  await expect(page.locator('.flashcard').getByRole('button', { name: 'Listen' })).toHaveCount(0);

  const quizBlock = page.locator('.block.quiz').last();
  await expect(quizBlock.getByText('Ein Brot, bitte.')).toHaveCount(0);
  await quizBlock.getByRole('button', { name: 'Listen' }).click();
  expect((await said(page)).at(-1)!.text).toBe('Ein Brot, bitte.');
  await quizBlock.getByRole('button', { name: "Can't hear it?" }).click();
  await expect(quizBlock.getByText('Ein Brot, bitte.')).toBeVisible();
  await quizBlock.getByRole('textbox').first().fill('ein brot, bitte');
  await quizBlock.getByRole('button', { name: 'Check' }).click();
  await expect(quizBlock.locator('.explanation strong')).toHaveText('Brot');
  await expect(quizBlock.locator('.explanation')).not.toContainText('**');
  await quizBlock.getByRole('button', { name: 'Next question' }).click();
  await quizBlock.getByRole('radio', { name: 'Guten Tag!' }).click();
  expect((await said(page)).at(-1)!.text).toBe('Guten Tag!');

  await page.goto('./#/cards/say-demo');
  await page.locator('.cf-cards-say').getByRole('button', { name: 'Listen' }).click();
  expect((await said(page)).at(-1)!.text).toBe('das Brot');
});

test('a better version of a course keeps what was learned', async ({ page }) => {
  const old = structuredClone(course) as typeof course & { voice?: string };
  delete old.voice;
  old.modules[0].lessons[0].blocks = [quiz('b4', [(course.modules[0].lessons[0].blocks[3] as unknown as { questions: object[] }).questions[1]!])] as never;
  await start(page, old);
  const quizBlock = page.locator('.block.quiz').last();
  await quizBlock.getByRole('radio', { name: 'Guten Tag!' }).click();
  await quizBlock.getByRole('button', { name: 'Check' }).click();
  await expect(quizBlock.locator('.question')).toHaveAttribute('data-state', 'right');
  await page.locator('#lesson-notes').fill('میرا نوٹ');
  await page.getByRole('button', { name: 'Mark done', exact: true }).click();

  page.on('dialog', (d) => void d.accept());
  await page.goto('./#/import');
  // The lesson has fields for pictures of its own; it has to be gone first.
  await expect(page.locator('input[type="file"]')).toHaveCount(1);
  await page.locator('input[type="file"]').setInputFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/say-demo/m1-l1');
  await page.reload();
  await expect(page.locator('.block.dialogue')).toBeVisible();
  await expect(page.locator('#lesson-notes')).toHaveValue('میرا نوٹ');
  await expect(page.getByRole('button', { name: 'Mark not done' })).toBeVisible();
  await expect(quizBlock.locator('.quiz-running-score')).toContainText('1');
});

test('a narrow table never cuts a word in two', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('./');
  const cut = await page.evaluate(() => {
    const box = document.createElement('div');
    box.className = 'lesson-content';
    box.style.width = '300px';
    box.innerHTML = '<div class="prose"><table><tr><td>immer</td><td><b>Wiedersehen</b></td><td>Entschuldigung</td><td>formell, im Amt und im Laden</td></tr></table></div>';
    document.body.append(box);
    const word = box.querySelector('b')!;
    const lines = word.getClientRects().length;
    box.remove();
    return lines;
  });
  expect(cut).toBe(1);
});

// Two short tones: which one was played shows in its length.
const SHORT = '//MYxAAFIALeYUMAAbayBSasPDw8PfA+s93mfuOHh//4hUkv//MYxAIFeGrEAZAwAS8Y12HJBvAM4FsSHAri0ZN3iN40/9Ip//MYxAMFqF6IAdQAABWHJAcJA4QID+igAQAYlC+I+yq1/mTh//MYxAMFcGJwAAG4JDAS+RGFDGXKNHiJcsWLqu3IrPW1upK3//MYxAQF+GJsAAB4IEFVwYGjJ/4NiCwDANU4IAzWovY691Jw//MYxAMFoF5oAAJ4Jfwhi5EEANUhOCBgfSrIBEn9Q3KqzGCh//MYxAMFIFp4AAC4JaUukIgOYtpJn4ItelKNz6ToytXakTbg//MYxAUE0Fp4AAY4RSqzEFfMxhdMRyEh4dnFqv9bTM+TAXoA//MYxAgE+FqQAVQAANUFA7IMQDH2H7kqb6Skqyn/sSt9Yl/s//MYxAsHoGasAZlgAKzhAk6VP+DJfdpcumCEFQl5Y8AVTEFN//MYxAMAAANIAcAAAEUzLjEwMFVVVVVVVVVVVVVVVVVVVVVV';
const LONG = '//MYxAAFIALeYUMAAbayBSasPDw8PfA+s93mfuOHh//4hUkv//MYxAIFeGrEAZAwAS8Y12HJBvAM4FsSHAri0ZN3iN40/9Ip//MYxAMFqF6IAdQAABWHJAcJA4QID+igAQAYlC+I+yq1/mTh//MYxAMFcGJwAAG4JDAS+RGFDGXKNHiJcsWLqu3IrPW1upK3//MYxAQF+GJsAAB4IEFVwYGjJ/4NiCwDANU4IAzWovY691Jw//MYxAMFoF5oAAJ4Jfwhi5EEANUhOCBgfSrIBEn9Q3KqzGCh//MYxAMFIFp4AAC4JaUukIgOYtpJn4ItelKNz6ToytXakTbg//MYxAUE0Fp4AAY4RSqzEFfMxhdMRyEh4dnFquUhxEXdREc2//MYxAgE+Fp0AAD2JWTQ33EgBgA6HtFqVfVWCypwRCBDG0uN//MYxAsFCFp4AAD4JSoOZLNF9X3nhardyvHG5jCjCdsMjBhQ//MYxA0E0Fp4AAY4RTctQSHp9Wqt2FxRxy+BssYB+gOA1zjA//MYxBAE6Fp0AAC2JWM+r034yhqV2kBJmvaccCs2kqM0AWcl//MYxBMEoF58AAD2JN0GhUfZ4Og0wFdzE4ZVsdxXcVollaWO//MYxBcFEFp4AAF4JQEba4W3NgxT7QUOAFyCoa3WkLLiqwDG//MYxBkFKFp0AAC2JZyQaADKkWNqghPGCBQEtzlwuof///////MYxBsFYFp0AAD4JTPO2+i5DAAwK9Ba6Vu+7sWd8fX/pKSr//MYxBwF2FqEIVsAAyn6tiVvrEkOxiisrOECTpUmEcgyX3aX//MYxBsJIHKsAZlgAC6ZQ4VBVnljwBVjiRIlRoKAdIhKLVpp//MYxA0FQE44AcYAABrLA0oGolOrTEFNRTMuMTAwVVVVVVVV';
type Played = { length: 'short' | 'long'; rate: number };
const played = (page: Page) => page.evaluate(() => (window as unknown as { played: Played[] }).played);

async function startRecorded(page: Page, clips: Record<string, string>) {
  await page.addInitScript(() => {
    const list: Played[] = [];
    Object.assign(window, { played: list });
    const NativeAudio = window.Audio;
    window.Audio = function () {
      const audio = new NativeAudio();
      audio.addEventListener('ended', () => {
        if (audio.src.startsWith('blob:')) list.push({ length: audio.duration > 0.5 ? 'long' : 'short', rate: audio.playbackRate });
      });
      return audio;
    } as unknown as typeof Audio;
  });
  await start(page, { ...course, clips });
}

test('a course with recorded voices plays them, slower the second time, and still after a restart', async ({ page }) => {
  await startRecorded(page, { 'guten morgen, frau khan': LONG });
  const word = page.locator('.block.text .cf-say', { hasText: 'Morgen' });
  await word.click();
  await expect(word).toHaveClass(/speaking/);
  await expect.poll(() => played(page)).toEqual([{ length: 'long', rate: 1 }]);
  await expect(word).not.toHaveClass(/speaking/);
  await word.click();
  await expect.poll(() => played(page)).toEqual([{ length: 'long', rate: 1 }, { length: 'long', rate: 0.7 }]);
  expect(await said(page)).toEqual([]);
  // The course itself stays small: its recordings lie beside it and no backup or sync carries them.
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('course-app'); r.onsuccess = () => ok(r.result); });
    const c = await new Promise<Record<string, unknown>>((ok) => { const r = db.transaction('courses').objectStore('courses').get('say-demo'); r.onsuccess = () => ok(r.result); });
    db.close();
    return { clips: 'clips' in c, count: c.clipCount };
  });
  expect(saved).toEqual({ clips: false, count: 1 });

  await page.reload();
  await page.locator('.block.text .cf-say', { hasText: 'Morgen' }).click();
  await expect.poll(() => played(page)).toEqual([{ length: 'long', rate: 1 }]);
});

test('each person of a conversation has their own recording, and a missing one is read by the device', async ({ page }) => {
  await startRecorded(page, { 'guten tag': SHORT, 'ali> guten tag': LONG, 'was möchten sie?': SHORT });
  const talk = page.locator('.block.dialogue');
  await talk.getByRole('button', { name: 'Listen', exact: true }).first().click();
  await expect.poll(async () => (await said(page)).map((s) => s.text)).toEqual(['Ein Brot, bitte.']);
  expect(await played(page)).toEqual([{ length: 'long', rate: 1 }, { length: 'short', rate: 1 }]);
  await expect(talk.getByRole('button', { name: 'Stop' })).toBeVisible();
  await finish(page);
  await expect(talk.getByRole('button', { name: 'Listen', exact: true }).first()).toBeVisible();

  // Stopping halfway stays stopped, and the next one is not cut off by it.
  await talk.getByRole('button', { name: 'Listen', exact: true }).first().click();
  await talk.getByRole('button', { name: 'Stop' }).click();
  const quizBlock = page.locator('.block.quiz').last();
  await page.locator('.block.text .cf-say', { hasText: 'Morgen' }).click();
  expect((await said(page)).at(-1)!.text).toBe('Guten Morgen, Frau Khan!');
  await expect(quizBlock).toBeVisible();
  await page.waitForTimeout(900);
  expect((await played(page)).length).toBe(2);
});

test('a course file sent on carries its voices, and a deleted course leaves none behind', async ({ page }) => {
  await startRecorded(page, { 'guten tag': SHORT });
  await page.evaluate(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); });
  const names = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('course-app'); r.onsuccess = () => ok(r.result); });
    const keys = await new Promise<unknown[]>((ok) => { const r = db.transaction('clips').objectStore('clips').getAllKeys(); r.onsuccess = () => ok(r.result); });
    db.close();
    return keys;
  });
  expect(await names()).toEqual([['say-demo', 'guten tag']]);
  await page.goto('./#/settings/say-demo');
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Share course', exact: true }).click();
  const sent = JSON.parse(await readFile(await (await file).path(), 'utf8'));
  expect(sent.clips).toEqual({ 'guten tag': SHORT });
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('course-app'); r.onsuccess = () => ok(r.result); });
    await new Promise<void>((ok) => { const tx = db.transaction('courses', 'readwrite'); tx.objectStore('courses').delete('say-demo'); tx.oncomplete = () => ok(); });
    db.close();
  });
  await page.reload();
  await expect.poll(names).toEqual([]);
});
