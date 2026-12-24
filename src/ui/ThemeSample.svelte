<script lang="ts">
  // A small page in the colours, type and corners of a theme.
  import { FEELS, PALETTES, type ColorTheme } from '../core/themes.ts';

  let { theme, mode }: { theme: ColorTheme; mode: 'light' | 'dark' } = $props();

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
      `--p-cta:${p.cta}`,
      `--p-tile:${p.tile}`,
      `--p-square:${p.square}`,
      `--p-head:${p.head}`,
      `--p-head-ink:${p.headInk}`,
      `--p-display:${f.display}`,
      `--p-weight:${f.headWeight}`,
      `--p-radius:${f.radiusMd}`,
      `--p-ctl:${f.radiusCtl}`
    ].join(';');
  }
</script>

<span class="cf-theme-sample" style={look(theme)} aria-hidden="true">
  <span class="cf-theme-bar"><span></span></span>
  <span class="cf-theme-page">
    <span class="cf-theme-title">Aa</span>
    <span class="cf-theme-rule"></span>
    <span class="cf-theme-rule short"></span>
    <span class="cf-theme-go"></span>
  </span>
</span>
