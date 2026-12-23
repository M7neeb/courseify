<script lang="ts">
  // What is to be handed in at school, with the page to do it on, and what was missed.
  import { dayKey } from '../../core/activity.ts';
  import { daysBetween } from '../../core/goals.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { handIns } from '../../core/school/handIns.ts';
  import type { SchoolTask } from '../../core/school/types.ts';
  import { schoolTasks } from '../../core/schoolStore.svelte.ts';
  import { subjectIn } from '../../core/subjects.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText, dayName } from '../homework/days.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { allSubjects } from '../subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  const KEY = 'courseify.handInSettled';
  const SHOWN = 5;
  function read(): string[] {
    try {
      const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  let settled = $state(read());
  function settle(...ids: string[]) {
    settled = [...settled, ...ids].slice(-300);
    try {
      localStorage.setItem(KEY, JSON.stringify(settled));
    } catch {
      /* it is listed again next time */
    }
  }

  const today = $derived(dayKey(new Date(clock.now)));
  const list = $derived(handIns(schoolTasks(), homework.tasks, today, settled));
  let all = $state(false);
  const subjectOf = (x: SchoolTask) => subjectIn(x.subject, allSubjects()) || subjectIn(x.text, allSubjects()) || x.subject;
  const soon = (due: string) => daysBetween(today, due) <= 1;
</script>

{#snippet row(x: SchoolTask, late: boolean)}
  <li style={subjectColor(subjectOf(x) || x.text)} data-testid={late ? 'hand-in-late' : 'hand-in'}>
    <a href={x.link} target="_blank" rel="noreferrer"><strong>{x.text.replace(/_/g, '_\u200b')}</strong><span class="cf-small">{subjectOf(x)}</span></a>
    {#if late}<span class="cf-handin-when">{dateText(x.due)}</span><button type="button" class="cf-link" aria-label={t('handin.settleOne', { task: x.text })} onclick={() => settle(x.id)}>{t('handin.settle')}</button>
    {:else}<span class="cf-handin-when" class:soon={soon(x.due)}>{dayName(x.due, today)}</span>{/if}
  </li>
{/snippet}

{#if list.open.length + list.late.length > 0}
  <section class="cf-handins" aria-labelledby="hand-ins">
    <h2 id="hand-ins">{t('handin.title')}</h2>
    {#if list.open.length > 0}<ul>{#each all ? list.open : list.open.slice(0, SHOWN) as x (x.id)}{@render row(x, false)}{/each}</ul>
    {:else}<p class="cf-muted">{t('handin.none')}</p>{/if}
    {#if list.open.length > SHOWN}<button type="button" class="cf-link" onclick={() => (all = !all)}>{all ? t('home.showLess') : t('homework.more', { n: list.open.length - SHOWN })}</button>{/if}
    {#if list.late.length > 0}
      <details class="cf-grades-next">
        <summary>{t(list.late.length === 1 ? 'handin.lateOne' : 'handin.late', { n: list.late.length })}</summary>
        <ul>{#each list.late as x (x.id)}{@render row(x, true)}{/each}</ul>
        {#if list.late.length > 2}<button type="button" class="cf-link all" onclick={() => settle(...list.late.map((x) => x.id))}>{t('handin.settleAll')}</button>{/if}
      </details>
    {/if}
  </section>
{/if}
