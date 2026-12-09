<script lang="ts">
  // A small card that slides in when an achievement is earned, one at a time.
  import Badge from '../../ui/chess/Badge.svelte';
  import { ACHIEVEMENTS } from '../../core/achievements.ts';
  import { chess } from './chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const current = $derived(ACHIEVEMENTS.find((a) => a.id === chess.fresh[0]));

  $effect(() => {
    if (!current) return;
    const timer = setTimeout(close, 4500);
    return () => clearTimeout(timer);
  });

  function close() {
    chess.fresh = chess.fresh.slice(1);
  }
</script>

{#if current}
  {#key current.id}
    <div class="cf-achievement-toast" role="status" data-testid="achievement-toast">
      <Badge category={current.category} tier={current.tier} size={46} />
      <a class="cf-achievement-toast-text" href="#/play/achievements" onclick={close}>
        <span class="cf-achievement-toast-label">{t('achievements.unlocked')}</span>
        <strong>{t('achievements.' + current.id + '.name')}</strong>
      </a>
      <button type="button" class="cf-icon-btn" aria-label={t('common.dismiss')} onclick={close}>×</button>
    </div>
  {/key}
{/if}
