<script lang="ts">
  // A speaker button for one text: normal speed, and slower when tapped again straight away.
  import { onDestroy, type Snippet } from 'svelte';
  import { canSpeak, hush, sayAgainSlower, voice } from './voice.svelte.ts';
  import { t } from '../i18n/i18n.ts';

  let { text, lang, who, big = false, children }: { text: string; lang: string; who?: string; big?: boolean; children?: Snippet } = $props();

  const id = $props.id();
  const active = $derived(voice.id === id);
  onDestroy(() => hush(id));
</script>

{#if text && canSpeak()}
  <button type="button" class="cf-say-btn" class:big class:active title={t('say.hint')} aria-label={children ? undefined : t('say.listen')} onclick={() => sayAgainSlower(id, lang, text, who)}>
    <svg viewBox="0 0 24 24" width={big ? 26 : 20} height={big ? 26 : 20} aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5H4z" fill="currentColor" />
      <path class="wave" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    </svg>
    {@render children?.()}
  </button>
{/if}
