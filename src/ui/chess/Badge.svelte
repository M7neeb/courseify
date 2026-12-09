<script lang="ts">
  // An achievement's badge: a shield in its tier's metal with a picture for its group. Grey and
  // flat while it is still locked.
  import type { AchievementCategory } from '../../core/achievements.ts';

  let { category, tier, earned = true, size = 56 }: { category: AchievementCategory; tier: 1 | 2 | 3; earned?: boolean; size?: number } = $props();
</script>

<svg class="cf-badge" class:locked={!earned} data-tier={tier} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
  <path class="cf-badge-shield" d="M32 3 56 11v20c0 15-10 25-24 30C18 56 8 46 8 31V11z" />
  <path class="cf-badge-rim" d="M32 8 51 14.5V31c0 12-8 20.5-19 25-11-4.5-19-13-19-25V14.5z" />
  <g class="cf-badge-art">
    {#if category === 'bots'}
      <!-- a crown -->
      <path d="M19 40h26l3-17-9 7-7-11-7 11-9-7z" />
      <rect x="19" y="42.5" width="26" height="4" rx="1.5" />
    {:else if category === 'wins'}
      <!-- a cup -->
      <path d="M23 18h18v7a9 9 0 0 1-18 0z" />
      <path d="M23 21h-4a5 5 0 0 0 5 7M41 21h4a5 5 0 0 1-5 7" fill="none" stroke-width="2.6" />
      <path d="M29.5 34h5v6h-5z" />
      <rect x="24" y="40" width="16" height="4.5" rx="1.5" />
    {:else if category === 'review'}
      <!-- a star with a spark -->
      <path d="m32 16 4.4 9 9.9 1.4-7.2 7 1.7 9.8L32 38.6l-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z" />
    {:else if category === 'puzzles'}
      <!-- a knight -->
      <path d="M25 45h18c0-8-1-13-5-17l1-5-4 2c-6-1-11 3-12 9l4 1 4-3c0 4-3 7-6 9z" />
      <rect x="23" y="44" width="22" height="3.5" rx="1.5" />
    {:else if category === 'rush'}
      <!-- a lightning bolt -->
      <path d="M35 14 21 35h9l-3 15 15-22h-9z" />
    {:else if category === 'daily'}
      <!-- a calendar page -->
      <rect x="19" y="20" width="26" height="24" rx="3" fill="none" stroke-width="3" />
      <path d="M19 27h26" fill="none" stroke-width="3" />
      <path d="M25 17v6M39 17v6" fill="none" stroke-width="3" stroke-linecap="round" />
      <path d="m26 35 4 4 8-8" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    {:else}
      <!-- two pawns -->
      <circle cx="25" cy="25" r="4.5" />
      <path d="M20 44c0-6 2-10 5-12 3 2 5 6 5 12z" />
      <circle cx="39" cy="25" r="4.5" />
      <path d="M34 44c0-6 2-10 5-12 3 2 5 6 5 12z" />
    {/if}
  </g>
</svg>
