<script lang="ts">
  // The way into today's study session, with how long it takes.
  import { sessionMinutes } from '../../core/session.ts';
  import { timeOf } from '../../core/school/text.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { duration, schoolOn } from '../calendar/day.ts';
  import { itemsToday, leftOf, session, workToday } from './session.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { today }: { today: string } = $props();
  const work = $derived(workToday(today, clock.now));
  const items = $derived(session.now ? leftOf(session.now, work) : itemsToday(work));
  /** While there is school it stays in the background. */
  const atSchool = $derived(schoolOn(today, today).some((l) => l.state !== 'cancelled' && l.end > timeOf(new Date(clock.now))));
</script>

{#if items.length > 0}
  <p class="cf-session-start"><a class="cf-btn" class:cf-btn-primary={!atSchool || !!session.now} class:cf-btn-secondary={atSchool && !session.now} href="#/session">{t(session.now ? 'session.goOnStudying' : 'session.now', { time: duration(sessionMinutes(items)) })}</a></p>
{/if}
