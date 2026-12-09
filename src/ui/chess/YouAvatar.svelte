<script lang="ts">
  // Your square in the player bars: your initials on your profile colour.
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { size = 34 }: { size?: number } = $props();
  const name = $derived(app.settings.profileName?.trim() || t('bots.you'));
  const initials = $derived(name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase());
</script>

<span class="cf-you-avatar" style:background={app.settings.profileColor} style:width={size + 'px'} style:height={size + 'px'} style:font-size={Math.round(size * 0.4) + 'px'} aria-hidden="true">{initials}</span>
