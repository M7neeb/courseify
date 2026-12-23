<script lang="ts">
  // Course rooms from Moodle with everything in them, by section, and a filter over all of it.
  import type { SchoolCourse } from '../../core/school/types.ts';
  import { subjectIn } from '../../core/subjects.ts';
  import NavIcon from '../NavIcon.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { allSubjects } from '../subjects/list.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `open`: a single room on a subject's page starts unfolded. */
  let { rooms, open = false }: { rooms: readonly SchoolCourse[]; open?: boolean } = $props();
  let query = $state('');
  const words = $derived(query.toLocaleLowerCase().split(/\s+/).filter(Boolean));
  const fits = (text: string) => words.every((w) => text.toLocaleLowerCase().includes(w));
  const shown = $derived(rooms.flatMap((c) => {
    if (words.length === 0) return [{ ...c, sections: sectionsOf(c.items) }];
    const items = fits(c.name) ? c.items : c.items.filter((x) => fits(`${c.name} ${x.section ?? ''} ${x.name}`));
    return items.length > 0 ? [{ ...c, sections: sectionsOf(items) }] : [];
  }));
  const ICON = { file: 'article', link: 'link', task: 'homework', page: 'notes' } as const;
  const color = (name: string) => subjectColor(subjectIn(name, allSubjects()) || name);
  const undone = (c: SchoolCourse) => c.items.filter((x) => x.kind === 'task' && !x.done).length;
  /** Up to here a room is short enough to show at once. */
  const SHORT = 12;
  const total = $derived(rooms.reduce((n, c) => n + c.items.length, 0));

  function sectionsOf(items: SchoolCourse['items']): { name: string; items: SchoolCourse['items'] }[] {
    const out: { name: string; items: SchoolCourse['items'] }[] = [];
    for (const x of items) {
      const last = out.at(-1);
      if (last && last.name === (x.section ?? '')) last.items.push(x);
      else out.push({ name: x.section ?? '', items: [x] });
    }
    return out;
  }
</script>

{#snippet things(items: SchoolCourse['items'])}
  <ul>
    {#each items as x, k (k)}<li class:done={x.done}><a href={x.link} target="_blank" rel="noreferrer"><NavIcon name={x.done ? 'check' : ICON[x.kind]} size={17} /><span><span class="sr-only">{t(`rooms.kind.${x.kind}`)}: </span>{x.name.replace(/_/g, '_\u200b')}</span></a>{#if x.done || x.mark}<span class="cf-muted cf-small">{[x.done ? t('rooms.done') : '', x.mark ?? ''].filter(Boolean).join(', ')}</span>{/if}</li>{/each}
  </ul>
{/snippet}

{#if total > 12}<label class="cf-field cf-rooms-find"><span>{t('rooms.find')}</span><input type="search" autocomplete="off" bind:value={query} /></label>{/if}
<ul class="cf-rooms">
  {#each shown as c (c.id)}
    <li data-testid="school-room" style={color(c.name)}>
      <details open={open || words.length > 0}>
        <summary><strong>{c.name}</strong><span class="cf-muted cf-small">{[t(c.items.length === 1 ? 'rooms.one' : 'rooms.many', { n: c.items.length }), undone(c) > 0 ? t(undone(c) === 1 ? 'rooms.undoneOne' : 'rooms.undone', { n: undone(c) }) : '', c.mark ? t('rooms.mark', { mark: c.mark }) : ''].filter(Boolean).join(', ')}</span></summary>
        {#if c.items.length > SHORT && c.sections.length > 1}
          {#each c.sections as s, i (i)}
            <details class="cf-room-part" open={words.length > 0}>
              <summary><span>{s.name || t('rooms.general')}</span><span class="cf-muted cf-small">{s.items.length}</span></summary>
              {@render things(s.items)}
            </details>
          {/each}
        {:else}{#each c.sections as s, i (i)}{#if s.name}<h4>{s.name}</h4>{/if}{@render things(s.items)}{/each}{/if}
        <p><a href={c.link} target="_blank" rel="noreferrer">{t('rooms.open')}</a></p>
      </details>
    </li>
  {/each}
</ul>
{#if shown.length === 0}<p class="cf-muted">{t('shell.searchNothing')}</p>{/if}
