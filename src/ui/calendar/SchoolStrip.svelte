<script lang="ts">
  // The lessons of a day as one thin line, each as long as it lasts, in the colour of its subject.
  import type { SchoolLesson } from '../../core/school/types.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';

  let { lessons }: { lessons: readonly SchoolLesson[] } = $props();
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
</script>

<span class="cf-strip" aria-hidden="true">{#each lessons as l, i (i)}<span class={l.state} style="{subjectColor(l.subject)}; flex-grow: {minutes(l.end) - minutes(l.start)}"></span>{/each}</span>
