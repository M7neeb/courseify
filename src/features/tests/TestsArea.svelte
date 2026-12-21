<script lang="ts">
  // Every Tests page. App.svelte loads this file on demand, so the puzzle bank stays out of the
  // main bundle (it has to fit the offline cache).
  import type { TestId } from '../../core/iq/plans.ts';
  import type { TestView } from '../../core/types.ts';
  import TestsHub from './TestsHub.svelte';
  import IqIntro from './IqIntro.svelte';
  import IqAbout from './IqAbout.svelte';
  import IqRun from './IqRun.svelte';
  import IqResult from './IqResult.svelte';

  let { test, view, id }: { test?: TestId; view?: TestView; id?: string } = $props();
</script>

{#if test && view === 'run'}
  <IqRun {test} />
{:else if test && view === 'result'}
  <IqResult {test} {id} />
{:else if test === 'iq' && view === 'about'}
  <IqAbout />
{:else if test}
  {#key test}<IqIntro {test} />{/key}
{:else}
  <TestsHub />
{/if}
