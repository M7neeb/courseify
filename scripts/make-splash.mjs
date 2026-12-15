// Draws the start-up pictures iPhones show while the home-screen app opens, one per screen size,
// into public/splash/, and prints the <link> tags for index.html.
// Run: node scripts/make-splash.mjs   (needs the Playwright browser the tests use)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

// CSS width × height and pixel ratio of each iPhone screen, portrait.
const SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2],
  [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3], [375, 667, 2], [320, 568, 2]
];

const font = readFileSync(new URL('../node_modules/@fontsource/source-sans-3/files/source-sans-3-latin-600-normal.woff2', import.meta.url)).toString('base64');
const icon = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');

const page = (w, h) => `<!doctype html><html><head><style>
@font-face { font-family: S; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 600; }
html, body { margin: 0; width: ${w}px; height: ${h}px; background: #302e2b; }
body { display: grid; place-items: center; font-family: S, sans-serif; }
.mark { display: grid; justify-items: center; gap: 18px; margin-top: -6vh; }
.mark svg { width: 88px; height: 88px; border-radius: 20px; display: block; }
.mark p { margin: 0; color: #ece8df; font-size: 22px; font-weight: 600; letter-spacing: 0.01em; }
</style></head><body><div class="mark">${icon}<p>Courseify</p></div></body></html>`;

mkdirSync(new URL('../public/splash/', import.meta.url), { recursive: true });
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const links = [];
for (const [w, h, r] of SCREENS) {
  const tab = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: r });
  await tab.setContent(page(w, h));
  await tab.evaluate(() => document.fonts.ready);
  const name = `splash-${w * r}x${h * r}.png`;
  await tab.screenshot({ path: new URL(`../public/splash/${name}`, import.meta.url).pathname });
  await tab.close();
  links.push(`    <link rel="apple-touch-startup-image" href="./splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" />`);
}
await browser.close();
console.log(links.join('\n'));
