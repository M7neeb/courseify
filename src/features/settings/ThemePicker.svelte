<script lang="ts">
  // Theme tiles, each a small page drawn in that theme's own colours, type and corners, so the
  // choice shows what the app will look like rather than a colour dot.
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { COLOR_THEMES } from '../../core/themes.ts';
  import ThemeSample from '../../ui/ThemeSample.svelte';
  import { t } from '../../i18n/i18n.ts';

  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  let systemDark = $state(media?.matches ?? false);
  $effect(() => {
    if (!media) return;
    const update = () => (systemDark = media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  });

  const mode = $derived(app.settings.theme === 'dark' || (app.settings.theme === 'system' && systemDark) ? 'dark' : 'light');
</script>

<div class="cf-theme-grid" role="group" aria-label={t('settings.colorTheme')}>
  {#each COLOR_THEMES as theme (theme)}
    <button
      type="button"
      class="cf-theme-tile"
      data-theme-tile={theme}
      aria-pressed={app.settings.colorTheme === theme}
      onclick={() => updateSettings({ colorTheme: theme })}
    >
      <ThemeSample {theme} {mode} />
      <span class="cf-theme-name">{t('colorTheme.' + theme)}</span>
      <span class="cf-theme-note">{t('colorThemeNote.' + theme)}</span>
    </button>
  {/each}
</div>
