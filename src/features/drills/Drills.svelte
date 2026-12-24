<script lang="ts">
  // The Drills section: endless generated practice for IT and maths, plus a graph plotter.
  import { onMount } from 'svelte';
  import { drillById, type Level } from '../../core/drills.ts';
  import { sheetShelfOf } from '../../core/worksheet.ts';
  import { DRILL_SHELVES, HAND_MADE, mixOf, type DrillShelf } from '../../core/places.ts';
  import { drillStats, loadDrillStats, recordDrill, setDrillLevel, statFor } from '../../core/drillsStore.svelte.ts';
  import { app } from '../../core/state.svelte.ts';
  import Worksheet from './Worksheet.svelte';
  import DrillShelves from '../../ui/drills/DrillShelves.svelte';
  import DrillRunner from '../../ui/drills/DrillRunner.svelte';
  import SubnetDrill from '../../ui/drills/SubnetDrill.svelte';
  import ResistorColors from '../../ui/drills/ResistorColors.svelte';
  import NBack from '../../ui/drills/NBack.svelte';
  import Sprint from '../../ui/drills/Sprint.svelte';
  import DictationDrill from '../../ui/drills/DictationDrill.svelte';
  import VerbDrill from '../../ui/drills/VerbDrill.svelte';
  import SpellingDrill from '../../ui/drills/SpellingDrill.svelte';
  import BitTiles from '../../ui/drills/BitTiles.svelte';
  import PacketWalk from '../../ui/lab/PacketWalk.svelte';
  import FakeTerminal from '../../ui/lab/FakeTerminal.svelte';
  import CaptureReader from '../../ui/lab/CaptureReader.svelte';
  import HashPlayground from '../../ui/security/HashPlayground.svelte';
  import PasswordMeter from '../../ui/security/PasswordMeter.svelte';
  import NetzplanBuilder from '../../ui/planning/NetzplanBuilder.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { id }: { id?: string } = $props();

  onMount(() => void loadDrillStats());

  /** Hand-built drills (several boxes, tiles, a terminal): not in the one-answer list of DRILLS. */
  const CUSTOM = Object.values(HAND_MADE).flat() as string[];
  const levels: Level[] = [1, 2, 3];

  /** "mix-maths": the drills of one topic in turn. */
  const shelf = $derived.by(() => {
    const name = id?.startsWith('mix-') ? id.slice(4) : '';
    return name in DRILL_SHELVES && mixOf(name as DrillShelf).length > 1 ? (name as DrillShelf) : null;
  });
  /** "in-maths": the list with one topic picked. */
  const from = $derived(id?.startsWith('in-') && id.slice(3) in DRILL_SHELVES ? (id.slice(3) as DrillShelf) : '');
  const def = $derived(id ? drillById(id) : undefined);
  /** The subnet drill has several boxes per task, so it is not in the one-answer list. */
  const drillId = $derived(id && CUSTOM.includes(id) ? id : def?.id);
  /** No level choice: these have their own fixed content. */
  const levelless = $derived(['walk', 'terminal', 'capture', 'hash', 'password', 'netzplan'].includes(drillId ?? ''));
  /** Timed rounds, which keep their own best per level. */
  const rounds = $derived(HAND_MADE.mind.some((x) => x === drillId));
  const stat = $derived(drillId ? statFor(drillId) : null);
  let streak = $state(0);
  const level = $derived<Level>(stat?.level ?? 1);

  function onResult(r: { firstTry: boolean; solved: boolean }) {
    if (!drillId) return;
    streak = r.firstTry ? streak + 1 : 0;
    void recordDrill(drillId, r.solved, streak);
  }

  function onMixed(r: { firstTry: boolean; solved: boolean; drill: string }) {
    streak = r.firstTry ? streak + 1 : 0;
    void recordDrill(r.drill, r.solved, 0);
  }

  function chooseLevel(l: Level) {
    if (!drillId || l === level) return;
    streak = 0;
    void setDrillLevel(drillId, l);
  }
</script>

<section class="stack drills-page">
  {#if id?.split('.')[0] === 'sheet'}
    <Worksheet {id} />
  {:else if shelf}
    <a class="link small" href="#/drills">{t('drills.back')}</a>
    <div class="page-head"><div class="page-title-group"><h1>{t('drills.mixTitle', { shelf: t(`drills.shelf.${shelf}`) })}</h1></div></div>
    <p class="muted">{t('drills.mixIntro')} <a href="#/drills/sheet.{shelf}">{t('worksheet.asSheet')}</a></p>
    {#if drillStats.loaded}
      {#key shelf}<DrillRunner drill={mixOf(shelf)[0]!} mix={mixOf(shelf)} levelOf={(d) => statFor(d).level ?? 1} level={1} count={10} lang={app.settings.uiLanguage} sounds={app.settings.sounds} onResult={onMixed} />{/key}
    {/if}
  {:else if drillId}
    <a class="link small" href="#/drills">{t('drills.back')}</a>
    <div class="page-head">
      <div class="page-title-group">
        <h1>{t(`drill.${drillId}.name`)}</h1>
      </div>
    </div>
    <p class="muted">{t(`drill.${drillId}.desc`)}{#if sheetShelfOf(drillId)}{' '}<a href="#/drills/sheet.{drillId}">{t('worksheet.asSheet')}</a>{/if}</p>
    <div class="drills-bar">
      {#if !levelless}
      <div class="cf-segmented" role="group" aria-label={t('drills.level')}>
        {#each levels as l (l)}
          <button type="button" aria-pressed={level === l} onclick={() => chooseLevel(l)}>{t(`drills.level${l}`)}</button>
        {/each}
      </div>
      {/if}
      {#if drillStats.loaded && !rounds}
        <p class="drills-stats muted small">
          <span>{t('drills.streak', { n: streak })}</span>
          <span>{t('drills.best', { n: stat?.best ?? 0 })}</span>
          <span>{t('drills.solved', { n: stat?.solved ?? 0 })}</span>
        </p>
      {/if}
    </div>
    {#if drillStats.loaded && drillId === 'subnet'}
      <SubnetDrill {level} lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'walk'}
      <PacketWalk lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'hash'}
      <HashPlayground lang={app.settings.uiLanguage} />
    {:else if drillStats.loaded && drillId === 'netzplan'}
      <NetzplanBuilder lang={app.settings.uiLanguage} />
    {:else if drillStats.loaded && drillId === 'password'}
      <PasswordMeter lang={app.settings.uiLanguage} />
    {:else if drillStats.loaded && drillId === 'terminal'}
      <FakeTerminal lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'capture'}
      <CaptureReader lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'resistor'}
      <ResistorColors {level} lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'nback'}
      <NBack {level} lang={app.settings.uiLanguage} />
    {:else if drillStats.loaded && drillId === 'sprint'}
      <Sprint {level} lang={app.settings.uiLanguage} />
    {:else if drillStats.loaded && drillId === 'bits'}
      <BitTiles {level} lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && (drillId === 'commas' || drillId === 'capitals' || drillId === 'wordpairs')}
      <SpellingDrill drill={drillId} {level} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && drillId === 'dictation'}
      <DictationDrill {level} {onResult} />
    {:else if drillStats.loaded && drillId === 'listening'}
      {#await import('../../ui/drills/ListeningDrill.svelte') then { default: ListeningDrill }}<ListeningDrill {level} {onResult} />{/await}
    {:else if drillStats.loaded && drillId === 'verbs'}
      <VerbDrill {level} sounds={app.settings.sounds} {onResult} />
    {:else if drillStats.loaded && def}
      <DrillRunner drill={def.id} {level} lang={app.settings.uiLanguage} sounds={app.settings.sounds} {onResult} />
    {/if}
  {:else}
    <div class="page-head">
      <div class="page-title-group">
        <h1>{t('drills.title')}</h1>
      </div>
    </div>
    <p class="muted">{t('drills.intro')}</p>
    <a class="cf-btn cf-btn-secondary cf-worksheet-link" href="#/drills/sheet">{t('worksheet.make')}</a>
    {#key from}<DrillShelves start={from} />{/key}
  {/if}
</section>
