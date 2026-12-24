// "Show me": from an entry in the news to the screen it is about, ready to use.

import { mostRecentlyOpened } from '../../core/home.ts';
import type { NewsTarget } from '../../core/news.ts';
import { deckList } from '../../core/ownCards.ts';
import { loadOwnCards, own } from '../../core/ownCardsStore.svelte.ts';
import { app, navigate } from '../../core/state.svelte.ts';
import type { Course, Route } from '../../core/types.ts';
import { parseHash } from '../../core/router.ts';
import { openAsk } from '../ask/ask.svelte.ts';
import { quick } from '../quick/quick.svelte.ts';

/** The course with this id if it is in the library, else the one opened last, else any. */
function courseFor(id?: string): Course | undefined {
  const active = app.courses.filter((c) => !app.meta[c.id]?.archived);
  if (id) return app.courses.find((c) => c.id === id);
  const last = mostRecentlyOpened(app.progress);
  return active.find((c) => c.id === last) ?? active[0];
}

async function routeFor(target: Exclude<NewsTarget, { open: unknown }>): Promise<Route> {
  if (typeof target === 'string') return parseHash(target);
  if ('deck' in target) {
    await loadOwnCards().catch(() => {});
    const deck = deckList(own.cards).sort((a, b) => b.total - a.total)[0]?.name;
    // Without a deck there is nothing to try yet: the way to a first one.
    if (deck === undefined) return { name: 'mycards', add: 'many' };
    return target.deck === 'deck' ? { name: 'mycards', deck } : { name: 'mycards', deck, way: target.deck };
  }
  const course = courseFor(target.id);
  if (!course) return { name: 'library' };
  if (target.course === 'exam') return { name: 'exam', courseId: course.id };
  if (target.course === 'sheet') return { name: 'sheet', courseId: course.id };
  return { name: 'player', courseId: course.id };
}

export async function goTo(target: NewsTarget): Promise<void> {
  if (typeof target === 'object' && 'open' in target) {
    if (target.open === 'quick') quick.open = true;
    else openAsk();
    return;
  }
  navigate(await routeFor(target));
}
