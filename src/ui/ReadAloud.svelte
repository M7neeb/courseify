<script lang="ts">
  import { onDestroy } from 'svelte';
  import { speechChunks, speechLang, speechText } from '../core/speech.ts';
  import { hush, speak, voice } from './voice.svelte.ts';
  import { t } from '../i18n/i18n.ts';

  let { markdown, lang }: { markdown: string; lang: string } = $props();

  const id = $props.id();
  const active = $derived(voice.id === id);

  function start() {
    speak(id, speechLang(lang), speechChunks(speechText(markdown)).map((text) => ({ text })));
  }

  // Leaving the lesson must not leave the voice talking.
  onDestroy(() => hush(id));
</script>

<button type="button" class="cf-btn cf-btn-ghost cf-btn-small cf-btn-icon" aria-pressed={active} onclick={() => (active ? hush(id) : start())}>
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    {#if active}
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
    {:else}
      <path d="M4 9.5v5h3.5L12 19V5L7.5 9.5H4z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
    {/if}
  </svg>
  <span class="cf-tool-text">{active ? t('text.stopReading') : t('text.readAloud')}</span>
</button>
