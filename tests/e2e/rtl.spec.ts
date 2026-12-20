import { test, expect, type Page } from '@playwright/test';

// A course written in Urdu: its paragraphs, title and options must start on the right, while a
// German example line inside it still reads left to right.
const course = {
  schemaVersion: 2,
  id: 'rtl-demo',
  title: 'جرمن زبان — اردو میں',
  language: 'ur',
  languages: ['ur'],
  modules: [
    {
      id: 'm1',
      title: 'پہلا قدم',
      lessons: [
        {
          id: 'm1-l1',
          title: 'سلام اور الوداع',
          goal: 'آپ دن کے ہر وقت صحیح سلام کر سکیں۔',
          blocks: [
            { id: 'b1', type: 'text', markdown: 'جرمنی میں لوگ ملتے وقت سلام کرتے ہیں: **Guten Tag**۔\n\nGuten Morgen! Wie geht es Ihnen?\n\n**ihr** کے تین مطلب ہیں: «تم سب»، «اس عورت کا» اور «آپ کا»۔\n\n- صبح سویرے یہ کہیں: Morgen\n- شام کے وقت یہ کہیں: Abend' },
            {
              id: 'b2',
              type: 'quiz',
              questions: [
                { id: 'q1', kind: 'multiple-choice', prompt: 'شام کو کیا کہیں گے؟', options: ['صبح بخیر کا جملہ', 'شام بخیر کا جملہ', 'شب بخیر کا جملہ', 'الوداع کا جملہ'], answer: 1 }
              ]
            }
          ]
        }
      ]
    }
  ]
};

async function openLesson(page: Page) {
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'rtl.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(course)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/rtl-demo/m1-l1');
}

/** Distance from the text's right end to its box's right edge, and from its left end to the box's left edge. */
async function gaps(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return { right: Math.round(box.right - text.right), left: Math.round(text.left - box.left) };
  });
}

test('an Urdu lesson reads right to left, with German lines left to right', async ({ page }) => {
  await openLesson(page);
  const urdu = page.locator('.block.text .prose p', { hasText: 'جرمنی میں لوگ' });
  const german = page.locator('.block.text .prose p', { hasText: 'Wie geht es Ihnen' });
  const startsGerman = page.locator('.block.text .prose p', { hasText: 'کے تین مطلب' });
  expect(await urdu.evaluate((el) => el.matches(':dir(rtl)'))).toBe(true);
  expect(await startsGerman.evaluate((el) => el.matches(':dir(rtl)'))).toBe(true);
  expect(await german.evaluate((el) => el.matches(':dir(ltr)'))).toBe(true);
  expect(await page.locator('.block.text .prose ul').first().evaluate((el) => el.matches(':dir(rtl)'))).toBe(true);

  // The title is not Markdown: it starts on the right because of its first letter.
  const title = await gaps(page, 'h1:has-text("سلام اور الوداع")');
  expect(title.right).toBeLessThan(4);
  expect(title.left).toBeGreaterThan(20);
});

test('a German course keeps its text left to right', async ({ page }) => {
  const german = structuredClone(course);
  german.id = 'ltr-demo';
  german.title = 'Begrüßung';
  german.language = 'de';
  german.languages = ['de'];
  german.modules[0].lessons[0].title = 'Hallo und Tschüss';
  (german.modules[0].lessons[0].blocks[0] as { markdown: string }).markdown = 'In Deutschland grüßt man oft: **Guten Tag**.';
  await page.goto('./#/import');
  await page.locator('input[type="file"]').setInputFiles({ name: 'ltr.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(german)) });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('main').getByText('Imported', { exact: false })).toBeVisible();
  await page.goto('./#/course/ltr-demo/m1-l1');
  const para = page.locator('.block.text .prose p', { hasText: 'In Deutschland' });
  expect(await para.evaluate((el) => el.matches(':dir(ltr)'))).toBe(true);
  const title = await gaps(page, 'h1:has-text("Hallo und Tschüss")');
  expect(title.left).toBeLessThan(4);
});
