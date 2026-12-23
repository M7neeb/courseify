<script lang="ts">
  // Home: the latest from school. Only what is new, so an old letter doesn't sit here for weeks.
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { school } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { schoolFeed } from './feed.ts';
  import Feed from './Feed.svelte';
  import { t } from '../../i18n/i18n.ts';

  const SHOWN = 3;
  const today = $derived(dayKey(new Date(clock.now)));
  const recent = $derived(schoolFeed(school.seen).filter((e) => e.day >= dayAfter(today, e.fresh ? -14 : -3)));
  // Mails only after everything else, and only the unread ones.
  const news = $derived([...recent.filter((e) => !e.mail), ...recent.filter((e) => e.mail && e.fresh)]);
</script>

{#if news.length > 0}
  <section class="cf-coming" aria-labelledby="home-news">
    <h2 id="home-news">{t('news.title')}</h2>
    <Feed entries={news.slice(0, SHOWN)} />
    <p class="cf-small"><a href="#/school">{news.length > SHOWN ? t('homework.more', { n: news.length - SHOWN }) : t('news.all')}</a></p>
  </section>
{/if}
