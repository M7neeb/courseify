// Builds src/assets/words/five-en.json and five-de.json for the Five letters game.
//
//   npm install --no-save wordlist-english an-array-of-german-words
//   node scripts/build-words.mjs
//
// English answers are the common five-letter words of SCOWL (sizes 10 and 20, via wordlist-english,
// MIT) without plain plurals and past tenses; any word up to size 55 is accepted as a guess.
// German answers are picked by hand (five-letters-de.txt); an-array-of-german-words (MIT) adds
// the accepted guesses. Answers are shuffled once with a fixed seed so day N is the same word
// on every device.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const here = new URL('.', import.meta.url);

// Common words that make a poor or unkind daily word.
const SKIP_EN = new Set(['abuse', 'whore', 'bitch', 'slave', 'nazis', 'rapes', 'raped', 'rapist', 'penis', 'pubic', 'semen', 'sperm', 'porno', 'kinky', 'horny', 'boobs', 'drunk', 'dildo', 'gonna', 'wanna', 'gotta',
  'bigot', 'idiot', 'moron', 'vomit', 'dying', 'naked', 'cried', 'cries', 'dries', 'flies', 'flied', 'fries', 'spies', 'tries', 'tried', 'dried', 'fried',
  'pends', 'fiver', 'unset', 'goody', 'circa', 'ditto', 'owing', 'suing', 'tying', 'undid', 'inter', 'prise', 'appal']);

function shuffled(list, seed) {
  const out = [...list].sort();
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function english() {
  const level = (n) => ['english', 'american', 'british'].flatMap((v) => require(`wordlist-english/${v}-words-${n}.json`));
  const five = (words) => [...new Set(words.filter((w) => /^[a-z]{5}$/.test(w)))];
  const known = new Set([10, 20, 35].flatMap(level).filter((w) => /^[a-z]+$/.test(w)));
  const inflected = (w) =>
    (w.endsWith('s') && known.has(w.slice(0, -1))) ||
    (w.endsWith('es') && known.has(w.slice(0, -2))) ||
    (w.endsWith('ed') && (known.has(w.slice(0, -2)) || known.has(w.slice(0, -1))));
  const answers = five([...level(10), ...level(20)]).filter((w) => !inflected(w) && !SKIP_EN.has(w));
  const guesses = five([10, 20, 35, 40, 50, 55].flatMap(level));
  return { answers: answers.map((w) => w.toUpperCase()), guesses: guesses.map((w) => w.toUpperCase()) };
}

function german() {
  const text = readFileSync(new URL('five-letters-de.txt', here), 'utf8');
  const answers = [...new Set(text.split('\n').filter((l) => !l.startsWith('#')).flatMap((l) => l.split(/\s+/)).filter(Boolean))];
  for (const w of answers) if (!/^[A-ZÄÖÜ]{5}$/.test(w)) throw new Error(`not five letters: ${w}`);
  const all = require('an-array-of-german-words');
  const guesses = [...new Set(all.map((w) => w.replace(/ß/g, 'ss').toLocaleUpperCase('de-DE')).filter((w) => /^[A-ZÄÖÜ]{5}$/.test(w)))];
  return { answers, guesses };
}

mkdirSync(new URL('../src/assets/words/', here), { recursive: true });
for (const [lang, { answers, guesses }] of [['en', english()], ['de', german()]]) {
  const answerSet = new Set(answers);
  const extra = guesses.filter((w) => !answerSet.has(w)).sort();
  const file = { answers: shuffled(answers, lang === 'en' ? 20261210 : 20261211), guesses: extra.join('') };
  writeFileSync(new URL(`../src/assets/words/five-${lang}.json`, here), JSON.stringify(file) + '\n');
  console.log(lang, answers.length, 'answers,', extra.length, 'more guesses');
}
