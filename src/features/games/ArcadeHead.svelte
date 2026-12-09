<script lang="ts">
  // The top of a game screen: back to the Games page, and the game's name.
  import type { Snippet } from 'svelte';
  import { t } from '../../i18n/i18n.ts';

  let { title, children }: { title: string; children?: Snippet } = $props();
</script>

<div class="page-head cf-arcade-head">
  <div class="page-title-group">
    <a class="cf-games-back" href="#/games">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
      {t('games.back')}
    </a>
    <h1>{title}</h1>
  </div>
  {@render children?.()}
</div>
