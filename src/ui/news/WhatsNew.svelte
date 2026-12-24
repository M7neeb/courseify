<script lang="ts">
  // What is new, as a page over the app: by itself after an update, all of it from Settings.
  import { onMount, tick, untrack } from 'svelte';
  import { layNews, NEWS, newsByDay, newsSince, type NewsItem } from '../../core/news.ts';
  import { lastSeen, newsRead } from '../../core/newsSeen.ts';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import NavIcon from '../NavIcon.svelte';
  import { news } from './news.svelte.ts';
  import NewsPicture from './NewsPicture.svelte';
  import { goTo } from './places.ts';

  let { all = false }: { all?: boolean } = $props();

  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  // What was unseen when the page opened: it counts as seen from that moment on, however it is left.
  const items = untrack(() => (all ? [] : newsSince(lastSeen())));
  const laid = layNews(items);
  const days = untrack(() => (all ? newsByDay(NEWS) : []));
  let shownDays = $state(1);
  let opened = $state<string[]>([]);
  let dialog: HTMLDialogElement | undefined = $state();

  const dateText = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const toggle = (id: string) => (opened = opened.includes(id) ? opened.filter((x) => x !== id) : [...opened, id]);

  onMount(() => {
    dialog?.showModal();
    newsRead();
  });

  // Back on a phone leaves the page behind it: this one goes along.
  const startedAt = untrack(() => app.route);
  $effect(() => {
    if (app.route !== startedAt) dialog?.close();
  });

  async function show(item: NewsItem) {
    const target = item.show!;
    dialog?.close();
    await tick();
    await goTo(target);
  }

  async function older() {
    const next = days[shownDays]?.date;
    shownDays += 1;
    await tick();
    document.getElementById(`latest-${next}`)?.focus();
  }
</script>

{#snippet showMe(item: NewsItem)}
  {#if item.show}<button type="button" class="cf-btn cf-btn-secondary cf-latest-show" aria-label="{t('whatsnew.show')}: {item.title[lang]}" onclick={() => show(item)}>{t('whatsnew.show')}</button>{/if}
{/snippet}

{#snippet card(item: NewsItem, level: 'h3' | 'h4')}
  {@const more = item[lang].slice(1)}
  {@const open = opened.includes(item.id)}
  <article class="cf-latest-card" aria-labelledby="latest-{item.id}" data-news={item.id}>
    <div class="cf-latest-pic">
      <NewsPicture {item} />
      <svelte:element this={level} id="latest-{item.id}">{item.title[lang]}</svelte:element>
    </div>
    <div class="cf-latest-text">
      <p>{item[lang][0]}</p>
      {#if more.length > 0}
        {#if open}<ul id="latest-more-{item.id}">{#each more as line (line)}<li>{line}</li>{/each}</ul>{/if}
        <button type="button" class="cf-latest-more" aria-expanded={open} aria-controls={open ? `latest-more-${item.id}` : undefined} onclick={() => toggle(item.id)}>{open ? t('whatsnew.less') : t(more.length === 1 ? 'whatsnew.moreOne' : 'whatsnew.more', { n: more.length })}<span class="sr-only">: {item.title[lang]}</span></button>
      {/if}
      {@render showMe(item)}
    </div>
  </article>
{/snippet}

{#snippet rows(list: NewsItem[])}
  <ul class="cf-latest-rows">
    {#each list as item (item.id)}
      <li data-news={item.id}><details><summary>{item.title[lang]}</summary><div class="cf-latest-text">{#each item[lang] as line (line)}<p>{line}</p>{/each}{@render showMe(item)}</div></details></li>
    {/each}
  </ul>
{/snippet}

<dialog bind:this={dialog} class="cf-latest" aria-labelledby="latest-title" onclose={() => (news.open = '')} onclick={(e) => e.target === dialog && dialog?.close()}>
  <div class="cf-latest-page">
    <header>
      <!-- The heading takes the focus, so that a screen reader starts there and Tab goes on to the first thing. -->
      <!-- svelte-ignore a11y_autofocus -->
      <h2 id="latest-title" tabindex="-1" autofocus>{t('whatsnew.title')}</h2>
      <p>{all ? t('whatsnew.all') : t(items.length === 1 ? 'whatsnew.countOne' : 'whatsnew.count', { n: items.length })}</p>
      <button type="button" class="cf-icon-btn cf-latest-close" aria-label={t('whatsnew.close')} onclick={() => dialog?.close()}><NavIcon name="close" size={24} /></button>
    </header>

    {#if all}
      {#each days.slice(0, shownDays) as day (day.date)}
        <section aria-labelledby="latest-{day.date}">
          <h3 id="latest-{day.date}" tabindex="-1">{dateText(day.date)}</h3>
          {#if day.cards.length > 0}<div class="cf-latest-cards">{#each day.cards as item (item.id)}{@render card(item, 'h4')}{/each}</div>{/if}
          {#if day.rows.length > 0}{@render rows(day.rows)}{/if}
        </section>
      {/each}
      {#if shownDays < days.length}<button type="button" class="cf-btn cf-btn-secondary cf-latest-older" onclick={older}>{t('whatsnew.older')}</button>{/if}
    {:else}
      <div class="cf-latest-cards">{#each laid.cards as item (item.id)}{@render card(item, 'h3')}{/each}</div>
      {#if laid.groups.length > 0}
        <section class="cf-latest-groups" aria-labelledby="latest-also">
          <h3 id="latest-also">{t('whatsnew.also')}</h3>
          {#each laid.groups as g (g.group)}
            <div><h4>{t(`whatsnew.group.${g.group}`)}</h4>{@render rows(g.items)}</div>
          {/each}
        </section>
      {/if}
    {/if}

    <button type="button" class="cf-btn cf-btn-primary cf-latest-done" onclick={() => dialog?.close()}>{t('whatsnew.done')}</button>
  </div>
</dialog>
