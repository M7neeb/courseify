<script lang="ts">
  // Pages of a notebook as rows: title, the first words, and when it was written.
  import { dayKey } from '../../core/activity.ts';
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { pageText, type NotePage } from '../../core/pages.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { taskName } from '../homework/plan.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { pageHref, writtenOn } from './start.ts';

  let { pages, named = false }: { pages: readonly NotePage[]; /** With the subject, where pages of several are mixed. */ named?: boolean } = $props();
  const today = $derived(dayKey(new Date(clock.now)));
  const testOf = (p: NotePage) => homework.tasks.find((x) => x.id === p.test);
  const words = (p: NotePage) => pageText({ title: '', blocks: p.blocks }).replace(/^(## |- |> |\d+\. )/gm, '').replace(/\s+/g, ' ').slice(0, 140);
</script>

<ul class="cf-pagelist">
  {#each pages as p (p.id)}
    {@const test = testOf(p)}
    <li style={subjectColor(p.subject)} data-testid="page-row">
      <a href={pageHref(p)}>
        <strong>{p.title.trim() || t('pages.untitled')}</strong>
        {#if words(p)}<span class="cf-pagelist-words">{words(p)}</span>{/if}
        <span class="cf-muted cf-small">{[named ? p.subject : '', test && !test.done ? t('pages.forTest', { test: named ? test.text || test.subject : taskName(test) }) : '', writtenOn(p, today)].filter(Boolean).join(', ')}</span>
      </a>
    </li>
  {/each}
</ul>
