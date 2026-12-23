import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Every style file is loaded on every page. A class that games.css or tests.css lays out must not be
// used outside of games or tests: the cheat sheet once shared a name with the pull-up menu of a game,
// and was pinned to the bottom of the screen.

const src = fileURLToPath(new URL('../', import.meta.url));
const pages = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.svelte'));
const used = new Map<string, Set<string>>();
for (const file of pages) {
  for (const [, list, one] of readFileSync(src + file, 'utf8').matchAll(/class="([^"]*)"|class:([\w-]+)/g)) {
    for (const name of (list ?? one ?? '').replace(/\{[^}]*\}/g, ' ').split(/\s+/)) if (name.startsWith('cf-')) used.set(name, (used.get(name) ?? new Set()).add(file));
  }
}

function strangers(sheet: string, home: RegExp): string[] {
  const css = readFileSync(`${src}styles/${sheet}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // Only the first name of a selector: what stands behind a scope such as [data-area='games'] stays in it.
  const own = new Set([...css.matchAll(/(?:^|[}{])\s*\.(cf-[\w-]+)(?!:has)(?![\w-])(?=[^{}]*\{)/g)].map((m) => m[1]!));
  return [...own].flatMap((name) => [...(used.get(name) ?? [])].filter((f) => !home.test(f)).map((f) => `${name} in ${f}`));
}

test('games and tests keep the names of their styles to themselves', () => {
  assert.ok(used.size > 500);
  assert.deepEqual(strangers('games.css', /play|games|chess|leaderboard|ShareResult/), []);
  assert.deepEqual(strangers('tests.css', /features\/tests/), []);
});
