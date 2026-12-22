<script lang="ts">
  // The way back to the running session from every other page.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { isDone, leftOf, loadSession, session, workToday } from './session.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const today = $derived(dayKey(new Date(clock.now)));
  loadSession(dayKey(new Date()));
  const work = $derived(session.now?.day === today && homework.loaded ? workToday(today, clock.now) : null);
  const left = $derived(session.now && work ? leftOf(session.now, work) : []);
  const done = $derived(session.now && work ? session.now.items.filter((x) => isDone(work, x.key, today)).length : 0);
</script>

{#if work}
  <a class="cf-session-bar" href="#/session" data-testid="session-bar">
    <span>{left[0] ? left[0].title : t('session.barDone')}</span>
    <strong>{t('session.barCount', { n: done, total: done + left.length })}</strong>
  </a>
{/if}
