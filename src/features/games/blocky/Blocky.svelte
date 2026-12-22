<script lang="ts">
  // Blocky: the list of saved worlds, making a new one, and the open world.
  import ArcadeHead from '../ArcadeHead.svelte';
  import BlockyGame from './BlockyGame.svelte';
  import { canPlayBlocky } from '../../../ui/blockyDevice.ts';
  import { arcadeRecord, saveArcade } from '../../play/chessStore.svelte.ts';
  import { MAX_WORLDS, deleteWorld, emptyBlocky, newWorld, seedFrom, upsertWorld, type BlockyMode, type BlockyRecord, type BlockyWorld } from '../../../core/blocky/save.ts';
  import { app } from '../../../core/state.svelte.ts';
  import { t } from '../../../i18n/i18n.ts';

  const playable = canPlayBlocky();
  let record = $state<BlockyRecord>(arcadeRecord().blocky ?? emptyBlocky());
  let open = $state<BlockyWorld | null>(null);
  let name = $state('');
  let seedText = $state('');
  let mode = $state<BlockyMode>('creative');
  let renaming = $state<string | null>(null);
  let newName = $state('');

  const worlds = $derived([...record.worlds].sort((a, b) => b.at.localeCompare(a.at)));
  const full = $derived(record.worlds.length >= MAX_WORLDS);
  const defaultName = $derived(t('blocky.defaultName', { n: record.worlds.length + 1 }));
  const dateFmt = $derived(new Intl.DateTimeFormat(app.settings.uiLanguage === 'de' ? 'de' : 'en', { dateStyle: 'medium' }));

  async function store(next: BlockyRecord) {
    record = next;
    await saveArcade({ ...arcadeRecord(), blocky: $state.snapshot(next) as BlockyRecord });
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (full) return;
    const seed = seedFrom(seedText) ?? Math.floor(Math.random() * 2 ** 32);
    const w = newWorld(name.trim() || defaultName, seed, new Date().toISOString(), crypto.randomUUID(), mode);
    await store(upsertWorld(record, w));
    name = '';
    seedText = '';
    open = w;
  }

  async function rename(w: BlockyWorld, e: SubmitEvent) {
    e.preventDefault();
    const n = newName.trim();
    renaming = null;
    if (!n || n === w.name) return;
    await store(upsertWorld(record, { ...$state.snapshot(w), name: n, at: new Date().toISOString() } as BlockyWorld));
  }

  async function remove(w: BlockyWorld) {
    if (!confirm(t('blocky.deleteConfirm', { name: w.name }))) return;
    await store(deleteWorld(record, w.id));
  }

  /** The game saves into the games record itself; pick that up when it closes. */
  function closed() {
    record = arcadeRecord().blocky ?? emptyBlocky();
    open = null;
  }
</script>

{#if !playable}
  <section class="cf-blocky" data-testid="blocky">
    <ArcadeHead title={t('blocky.title')} />
    <div class="cf-blocky-worlds cf-blocky-desktop" data-testid="blocky-desktop-only">
      <h2>{t('blocky.desktopOnly')}</h2>
      <p>{t('blocky.desktopOnlyText')}</p>
      <a class="btn primary" href="#/games">{t('blocky.backToGames')}</a>
    </div>
  </section>
{:else if open}
  <BlockyGame world={open} onclose={closed} />
{:else}
  <section class="cf-blocky" data-testid="blocky">
    <ArcadeHead title={t('blocky.title')} />
    <p class="cf-blocky-lead">{t('blocky.lead')}</p>

    <div class="cf-blocky-layout">
      <div class="cf-blocky-worlds">
        <h2>{t('blocky.worlds')}</h2>
        {#if worlds.length === 0}
          <p class="cf-blocky-none">{t('blocky.none')}</p>
        {:else}
          <ul>
            {#each worlds as w (w.id)}
              <li class="cf-blocky-world" data-testid="blocky-world">
                {#if renaming === w.id}
                  <form class="cf-blocky-rename" onsubmit={(e) => rename(w, e)}>
                    <label class="sr-only" for={'cf-rename-' + w.id}>{t('blocky.name')}</label>
                    <!-- svelte-ignore a11y_autofocus -->
                    <input type="text" id={'cf-rename-' + w.id} bind:value={newName} maxlength="40" autofocus />
                    <button class="btn primary" type="submit">{t('blocky.save')}</button>
                    <button class="btn" type="button" onclick={() => (renaming = null)}>{t('blocky.cancel')}</button>
                  </form>
                {:else}
                  <button class="cf-blocky-world-open" type="button" onclick={() => (open = w)}>
                    <strong>{w.name}</strong>
                    <span>{w.mode === 'survival' ? t('blocky.survival') : t('blocky.creative')} · {t('blocky.lastPlayed', { date: dateFmt.format(new Date(w.at)) })}</span>
                  </button>
                  <div class="cf-blocky-world-actions">
                    <button class="btn primary" type="button" onclick={() => (open = w)}>{t('blocky.play')}</button>
                    <button class="btn" type="button" onclick={() => ((renaming = w.id), (newName = w.name))}>{t('blocky.rename')}</button>
                    <button class="btn cf-blocky-delete" type="button" onclick={() => remove(w)}>{t('blocky.delete')}</button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <form class="cf-blocky-new" onsubmit={create}>
        <h2>{t('blocky.new')}</h2>
        {#if full}
          <p class="cf-blocky-none">{t('blocky.full', { n: MAX_WORLDS })}</p>
        {:else}
          <label class="cf-field">
            <span>{t('blocky.name')}</span>
            <input type="text" bind:value={name} placeholder={defaultName} maxlength="40" data-testid="blocky-name" />
          </label>
          <fieldset class="cf-blocky-modes">
            <legend>{t('blocky.mode')}</legend>
            <div class="cf-blocky-mode-row">
              <label class:on={mode === 'creative'}>
                <input type="radio" name="cf-blocky-mode" value="creative" bind:group={mode} />
                <strong>{t('blocky.creative')}</strong>
                <span>{t('blocky.creativeText')}</span>
              </label>
              <label class:on={mode === 'survival'}>
                <input type="radio" name="cf-blocky-mode" value="survival" bind:group={mode} data-testid="blocky-survival" />
                <strong>{t('blocky.survival')}</strong>
                <span>{t('blocky.survivalText')}</span>
              </label>
            </div>
          </fieldset>
          <label class="cf-field">
            <span>{t('blocky.seed')}</span>
            <input type="text" bind:value={seedText} maxlength="40" inputmode="text" autocomplete="off" />
            <small>{t('blocky.seedHint')}</small>
          </label>
          <button class="btn primary" type="submit" data-testid="blocky-create">{t('blocky.create')}</button>
        {/if}
      </form>
    </div>
  </section>
{/if}
