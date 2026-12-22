<script lang="ts">
  // The next tests by the days that are left, with how ready the learner is.
  import { dayKey } from '../../core/activity.ts';
  import { daysBetween } from '../../core/goals.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { allPlans } from '../homework/plan.ts';
  import { dateText } from '../homework/days.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const SHOWN = 4;
  const FAR = 60;
  const today = $derived(dayKey(new Date(clock.now)));
  const tests = $derived(homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today && daysBetween(today, x.due) <= FAR).sort((a, b) => a.due.localeCompare(b.due)).slice(0, SHOWN));
  const ready = $derived(new Map(allPlans(homework.tasks, today).map((p) => [p.key, p.plan.ready])));
</script>

{#if tests.length > 0}
  <section class="cf-ahead" aria-labelledby="home-tests">
    <h2 id="home-tests">{t('calendar.tests')}</h2>
    <ul>
      {#each tests as x (x.id)}
        {@const days = daysBetween(today, x.due)}
        <li>
          <a href={x.study ? `#/homework/plan/${encodeURIComponent(x.id)}` : `#/calendar/${x.due}`} style={subjectColor(x.subject || x.text)} data-testid="test-ahead">
            <span class="cf-ahead-days">{#if days <= 1}<strong>{t(days === 0 ? 'homework.today' : 'homework.tomorrow')}</strong>{:else}<strong>{days}</strong><span>{t('tests.days')}</span>{/if}</span>
            <span class="cf-task-text"><strong>{x.subject || x.text}</strong><span class="cf-small">{[x.subject ? x.text : '', dateText(x.due)].filter(Boolean).join(', ')}</span><span class="cf-small">{ready.has(x.id) ? t('testplan.ready', { n: ready.get(x.id)! }) : t('tests.noPlan')}</span></span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
