<script lang="ts">
  // The lessons of a day, each in the colour of its subject.
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { subjectKey } from '../../core/subjects.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `time` marks the lesson that is on and greys out the ones before; leave it out for other days. Without `onLesson` each leads to its subject. */
  let { lessons, time = '', onLesson }: { lessons: readonly SchoolLesson[]; time?: string; onLesson?: (lesson: SchoolLesson) => void } = $props();
  const about = (l: SchoolLesson) => [l.state ? t(`times.${l.state}`) : '', l.room ? t('timetable.inRoom', { room: l.room }) : '', l.teacher ?? ''].filter(Boolean).join(', ');
</script>

{#snippet what(l: SchoolLesson)}
  <span class="cf-times-subject">{l.subject}</span>
  {#if about(l)}<span class="cf-small">{about(l)}</span>{/if}
  {#if l.note}<span class="cf-small">{l.note}</span>{/if}
{/snippet}

<ol class="cf-lessons" data-testid="lessons">
  {#each lessons as l, i (i)}
    <li class={l.state} class:past={time !== '' && l.end <= time} class:on={time !== '' && l.start <= time && l.end > time} style={subjectColor(l.subject)}>
      <span class="cf-lesson-time">{l.start}<span class="sr-only">{t('timetable.until')}</span><span>{l.end}</span></span>
      {#if onLesson}<button type="button" class="cf-lesson" onclick={() => onLesson(l)}>{@render what(l)}</button>
      {:else}<a class="cf-lesson" href="#/subjects/{encodeURIComponent(subjectKey(l.subject))}">{@render what(l)}</a>{/if}
    </li>
  {/each}
</ol>
