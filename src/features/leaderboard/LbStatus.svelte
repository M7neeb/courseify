<script lang="ts">
  // A line about the player's own place on the leaderboard: not joined, hidden, signed out, or
  // results still waiting to be sent.
  import { formatHash } from '../../core/router.ts';
  import { t } from '../../i18n/i18n.ts';
  import { account, lb } from './leaderboard.svelte.ts';

  let { compact = false }: { compact?: boolean } = $props();

  const me = $derived(account());
</script>

{#if lb.loaded}
  {#if me?.choice !== 'joined'}
    <div class="cf-lb-status" class:compact>
      <p>{t('lb.notJoined')}</p>
      <button type="button" class="btn small" onclick={() => (lb.ask = true)}>{t('lb.joinCta')}</button>
    </div>
  {:else if lb.signedOut}
    <p class="cf-lb-status" class:compact>{t('lb.signedOut')}</p>
  {:else if me.hidden}
    <p class="cf-lb-status" class:compact><a href={formatHash({ name: 'profile' })}>{t('lb.hiddenNote')}</a></p>
  {:else if lb.queue.length > 0 && !lb.sending}
    <p class="cf-lb-status quiet" class:compact>{lb.queue.length === 1 ? t('lb.waiting.one') : t('lb.waiting', { n: lb.queue.length })}</p>
  {/if}
{/if}
