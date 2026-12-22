<script lang="ts">
  // Theme tiles, each a small page drawn in that theme's own colours, type and corners, so the
  // choice shows what the app will look like rather than a colour dot.
  import { app, updateSettings } from '../../core/state.svelte.ts';
  import { COLOR_THEMES, FEELS, PALETTES, type ColorTheme } from '../../core/themes.ts';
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

  function look(theme: ColorTheme): string {
    const p = PALETTES[theme][mode];
    const f = FEELS[theme];
    return [
      `--p-bg:${p.bg}`,
      `--p-surface:${p.surface}`,
      `--p-ink:${p.ink}`,
      `--p-muted:${p.muted}`,
      `--p-line:${p.line}`,
      `--p-accent:${p.accent}`,
      `--p-marker:${p.marker}`,
      `--p-cta:${p.cta}`,
      `--p-second:${p.second}`,
      `--p-head:${p.head}`,
      `--p-head-ink:${p.headInk}`,
      `--p-display:${f.display}`,
      `--p-weight:${f.headWeight}`,
      `--p-radius:${f.radiusMd}`,
      `--p-ctl:${f.radiusCtl}`
    ].join(';');
  }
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
      <span class="cf-theme-sample" data-sample={theme} style={look(theme)} aria-hidden="true">
        <span class="cf-theme-bar"><span></span></span>
        <span class="cf-theme-page">
          <span class="cf-theme-title">Aa</span>
          <span class="cf-theme-rule"></span>
          <span class="cf-theme-rule short"></span>
          <span class="cf-theme-go"></span>
        </span>
      </span>
      <span class="cf-theme-name">{t('colorTheme.' + theme)}</span>
      <span class="cf-theme-note">{t('colorThemeNote.' + theme)}</span>
    </button>
  {/each}
</div>
