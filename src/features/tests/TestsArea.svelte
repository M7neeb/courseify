<script lang="ts">
  // Every Tests page. App.svelte loads this file on demand, so the puzzle bank stays out of the
  // main bundle (it has to fit the offline cache).
  import type { TestView } from '../../core/types.ts';
  import TestsHub from './TestsHub.svelte';
  import IqIntro from './IqIntro.svelte';
  import IqAbout from './IqAbout.svelte';

  let { test, view }: { test?: 'iq'; view?: TestView; id?: string } = $props();
</script>

{#if test && view === 'about'}
  <IqAbout />
{:else if test}
  <IqIntro />
{:else}
  <TestsHub />
{/if}
