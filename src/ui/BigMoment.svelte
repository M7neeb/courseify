<script lang="ts">
  // The full-screen celebration for the rare moments in core/bigMoments.ts. A native modal
  // dialog, so Escape and the button close it and focus stays inside. Confetti only with motion.
  import { onMount } from 'svelte';
  import { t } from '../i18n/i18n.ts';

  let { title, text, figure, onclose }: { title: string; text: string; figure?: string; onclose: () => void } = $props();

  let dialog: HTMLDialogElement | undefined = $state();

  const COLORS = ['var(--accent)', 'var(--mark, #ffe08a)', 'var(--good)', 'color-mix(in srgb, var(--accent) 45%, white)'];
  const pieces = Array.from({ length: 40 }, (_, i) => ({
    left: (i * 29) % 100,
    delay: (i % 8) * 0.07,
    color: COLORS[i % COLORS.length],
    rotate: (i * 53) % 360,
    drift: ((i % 7) - 3) * 22
  }));

  onMount(() => {
    dialog?.showModal();
  });
</script>

<dialog bind:this={dialog} class="cf-moment" aria-labelledby="cf-moment-title" onclose={onclose}>
  <span class="cf-moment-confetti" aria-hidden="true">
    {#each pieces as piece, i (i)}
      <span
        class="cf-moment-piece"
        style:left={piece.left + '%'}
        style:background={piece.color}
        style:animation-delay={piece.delay + 's'}
        style:--rotate={piece.rotate + 'deg'}
        style:--drift={piece.drift + 'px'}
      ></span>
    {/each}
  </span>
  {#if figure}<p class="cf-moment-figure" aria-hidden="true">{figure}</p>{/if}
  <h2 id="cf-moment-title">{title}</h2>
  <p class="cf-moment-text">{text}</p>
  <form method="dialog">
    <button class="cf-btn cf-btn-primary cf-btn-big">{t('moment.continue')}</button>
  </form>
</dialog>
