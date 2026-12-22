<script lang="ts">
  // Every Tests page. App.svelte loads this file on demand, so the puzzle bank stays out of the
  // main bundle (it has to fit the offline cache).
  import type { TestId } from '../../core/iq/plans.ts';
  import type { OtherTest, TestView } from '../../core/types.ts';
  import { iq } from '../../core/iq/iqStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import TestsHub from './TestsHub.svelte';
  import IqIntro from './IqIntro.svelte';
  import IqAbout from './IqAbout.svelte';
  import IqRun from './IqRun.svelte';
  import IqResult from './IqResult.svelte';
  import ReactionTest from './ReactionTest.svelte';
  import TypingTest from './TypingTest.svelte';
  import SureTest from './SureTest.svelte';
  import SpeedTest from './SpeedTest.svelte';
  import Interests from './Interests.svelte';
  import Personality from './Personality.svelte';

  let { test, view, id }: { test?: TestId | OtherTest; view?: TestView; id?: string } = $props();
</script>

{#if iq.blocked && view !== 'run'}<p class="cf-tests cf-tests-blocked" role="alert">{t('tests.blocked')}</p>{/if}
{#if test === 'speed'}
  {#key `${view}/${id}`}<SpeedTest {view} {id} />{/key}
{:else if test === 'reaction'}
  {#key `${view}/${id}`}<ReactionTest {view} {id} />{/key}
{:else if test === 'typing'}
  {#key `${view}/${id}`}<TypingTest {view} {id} />{/key}
{:else if test === 'sure'}
  {#key `${view}/${id}`}<SureTest {view} {id} />{/key}
{:else if test === 'personality'}
  {#key `${view}/${id}`}<Personality {view} {id} />{/key}
{:else if test === 'interests'}
  {#key `${view}/${id}`}<Interests {view} {id} />{/key}
{:else if test && view === 'run'}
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
