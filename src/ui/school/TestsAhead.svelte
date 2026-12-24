<script lang="ts">
  // The next tests by the days that are left, with how ready the learner is.
  import { dayKey } from '../../core/activity.ts';
  import { daysBetween } from '../../core/goals.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { loadSheets } from '../../core/sheetsStore.svelte.ts';
  import { loadPages } from '../../core/pagesStore.svelte.ts';
  import { loadSubjectNotes } from '../../core/subjectNotesStore.svelte.ts';
  import { allPlans } from '../homework/plan.ts';
  import { openFinds } from '../homework/scope.ts';
  import { dateText } from '../homework/days.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `tiles`: three next to each other, for a phone. */
  let { tiles = false }: { tiles?: boolean } = $props();
  const FAR = 60;
  const today = $derived(dayKey(new Date(clock.now)));
  const tests = $derived(homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today && daysBetween(today, x.due) <= FAR).sort((a, b) => a.due.localeCompare(b.due)).slice(0, tiles ? 3 : 4));
  void loadPages().catch(() => {});
  void loadSheets().catch(() => {});
  void loadSubjectNotes().catch(() => {});
  /** Tests nobody has picked topics for, with how many were found. */
  const finds = $derived(new Map(tests.flatMap((x) => { const n = openFinds(x).length; return n > 0 ? [[x.id, n] as const] : []; })));
  const ready = $derived(new Map(allPlans(homework.tasks, today).map((p) => [p.key, p.plan.ready])));
</script>

{#if tests.length > 0}
  <section class="cf-ahead" class:tiles aria-labelledby="home-tests">
    <h2 id="home-tests">{t('calendar.tests')}</h2>
    <ul>
      {#each tests as x (x.id)}
        {@const days = daysBetween(today, x.due)}
        <li>
          <a href="#/homework/plan/{encodeURIComponent(x.id)}" style={subjectColor(x.subject || x.text)} data-testid="test-ahead">
            <span class="cf-ahead-days">{#if days <= 1}<strong>{t(days === 0 ? 'homework.today' : 'homework.tomorrow')}</strong>{:else}<strong>{days}</strong><span>{t('tests.days')}</span>{/if}</span>
            {#if tiles}
              <span class="cf-ahead-what"><strong>{x.subject || x.text}</strong><span class="sr-only">{[x.subject ? x.text : '', dateText(x.due)].filter(Boolean).join(', ')}</span></span>
              {#if finds.has(x.id)}<span class="cf-small">{t('scope.found', { n: finds.get(x.id)! })}</span>{:else if ready.has(x.id)}<span class="cf-ahead-ready"><span class="cf-progress" aria-hidden="true"><span style:width={ready.get(x.id) + '%'}></span></span><span class="cf-small">{t('testplan.ready', { n: ready.get(x.id)! })}</span></span>{:else}<span class="cf-small">{t('tests.makePlan')}</span>{/if}
            {:else}
            <span class="cf-task-text"><strong>{x.subject || x.text}</strong><span class="cf-small">{[x.subject ? x.text : '', dateText(x.due)].filter(Boolean).join(', ')}</span><span class="cf-small">{finds.has(x.id) ? t('scope.found', { n: finds.get(x.id)! }) : ready.has(x.id) ? t('testplan.ready', { n: ready.get(x.id)! }) : t('tests.makePlan')}</span></span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
