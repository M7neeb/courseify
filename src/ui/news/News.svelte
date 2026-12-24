<script lang="ts">
  // Opens the news by itself, once after an update, when the learner is on Home and nothing else is going on.
  // The page and its texts load only when there is something to show.
  import { onMount } from 'svelte';
  import { focus } from '../../core/focusStore.svelte.ts';
  import { lastSeen, passNews } from '../../core/newsSeen.ts';
  import { app } from '../../core/state.svelte.ts';
  import { compareVersions, VERSION } from '../../core/version.ts';
  import { ask } from '../ask/ask.svelte.ts';
  import { quick } from '../quick/quick.svelte.ts';
  import { sync } from '../sync/sync.svelte.ts';
  import { news } from './news.svelte.ts';

  let { drawerOpen }: { drawerOpen: boolean } = $props();

  const isBehind = () => compareVersions(VERSION, lastSeen()) > 0;
  let waiting = $state(isBehind());
  /** Another device may have shown it already: the first sync gets a moment to say so. */
  let patient = $state(true);
  const syncing = $derived(patient && sync.account.connected && !sync.account.needsSignIn && (sync.status === 'idle' || sync.status === 'syncing'));
  const calm = $derived(app.route.name === 'home' && !app.focusMode && !app.storageFailed && !focus.run && !quick.open && !ask.open && !drawerOpen && !app.shortcutsOpen && !news.open);

  onMount(() => {
    const timer = setTimeout(() => (patient = false), 4000);
    return () => clearTimeout(timer);
  });

  /** Something open, or somebody typing. */
  const busy = () => document.hidden || document.querySelector('dialog[open], [role="dialog"], details.cf-user[open]') !== null || (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]') ?? false);

  $effect(() => {
    if (!waiting || !calm || syncing) return;
    let timer = setTimeout(look, 500);
    let gone = false;
    async function look() {
      if (busy()) {
        timer = setTimeout(look, 1000);
        return;
      }
      if (!isBehind()) {
        waiting = false;
        return;
      }
      const { newsSince } = await import('../../core/news.ts');
      await import('./WhatsNew.svelte');
      if (gone) return;
      waiting = false;
      if (newsSince(lastSeen()).length === 0) passNews();
      else news.open = 'new';
    }
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  });
</script>

{#if news.open}
  {#await import('./WhatsNew.svelte') then { default: WhatsNew }}<WhatsNew all={news.open === 'all'} />{/await}
{/if}
