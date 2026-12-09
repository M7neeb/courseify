<script lang="ts">
  // A player's square in the player bars: initials on a colour. Without a name it is you, on your
  // profile colour.
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { size = 34, name: given, color, ink }: { size?: number; name?: string; color?: string; ink?: string } = $props();
  const name = $derived(given ?? (app.settings.profileName?.trim() || t('bots.you')));
  const initials = $derived(name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toLocaleUpperCase());
</script>

<span class="cf-you-avatar" style:background={color ?? app.settings.profileColor} style:color={ink} style:width={size + 'px'} style:height={size + 'px'} style:font-size={Math.round(size * 0.4) + 'px'} aria-hidden="true">{initials}</span>
