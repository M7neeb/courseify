<script lang="ts">
  // One formula in a list: its name, the formula, and a star to keep it at the top.
  import { formulaTex, mainOf, type Formula } from '../../core/formulas/formula.ts';
  import { app } from '../../core/state.svelte.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import Tex from '../../ui/Tex.svelte';
  import { t } from '../../i18n/i18n.ts';
  import { isStarred, toggleStar } from './stars.ts';

  let { formula }: { formula: Formula } = $props();
  const lang = $derived(app.settings.uiLanguage);
</script>

<li class="cf-formula-row">
  <a href="#/formulas/{formula.id}"><span class="cf-formula-name">{formula[lang]}</span><span class="cf-formula-tex"><Tex tex={formulaTex(formula, mainOf(formula), lang)} tall /></span></a>
  <button type="button" class="cf-row-btn" aria-pressed={isStarred(formula.id)} aria-label={t('formulas.star', { name: formula[lang] })} title={t('formulas.starShort')} onclick={() => toggleStar(formula.id)}><NavIcon name={isStarred(formula.id) ? 'star-on' : 'star'} size={20} /></button>
</li>
