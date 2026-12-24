<script lang="ts">
  // A page to read, to print, or with its terms and formulas covered to quiz yourself.
  import type { NotePage } from '../../core/pages.ts';
  import { tableRows } from '../../core/pages.ts';
  import PhotoStrip from '../photos/PhotoStrip.svelte';
  import { t } from '../../i18n/i18n.ts';
  import PlainTex from './PlainTex.svelte';

  let { page, cover = false }: { page: Pick<NotePage, 'blocks'> & { subject?: string }; cover?: boolean } = $props();
  let open = $state<string[]>([]);
  const show = (id: string) => (open = open.includes(id) ? open.filter((x) => x !== id) : [...open, id]);

  /** List lines that follow each other are one list. */
  const parts = $derived.by(() => {
    const out: { id: string; kind: string; blocks: NotePage['blocks'] }[] = [];
    for (const b of page.blocks) {
      if (b.kind !== 'photo' && !b.text.trim() && !b.more?.trim()) continue;
      const last = out.at(-1);
      if (last && last.kind === b.kind && ['li', 'nr', 'term'].includes(b.kind)) last.blocks.push(b);
      else out.push({ id: b.id, kind: b.kind, blocks: [b] });
    }
    return out;
  });
</script>

{#snippet hidden(id: string, answer: import('svelte').Snippet)}
  {#if !cover || open.includes(id)}{#if cover}<button type="button" class="cf-cover open" onclick={() => show(id)} title={t('pages.coverAgain')}>{@render answer()}</button>{:else}{@render answer()}{/if}
  {:else}<button type="button" class="cf-cover" onclick={() => show(id)}>{t('pages.uncover')}</button>{/if}
{/snippet}

<div class="cf-read">
  {#each parts as part (part.id)}
    {@const b = part.blocks[0]!}
    {#if part.kind === 'h'}<h2>{b.text}</h2>
    {:else if part.kind === 'li'}<ul>{#each part.blocks as x (x.id)}<li>{x.text}</li>{/each}</ul>
    {:else if part.kind === 'nr'}<ol>{#each part.blocks as x (x.id)}<li>{x.text}</li>{/each}</ol>
    {:else if part.kind === 'term'}
      <dl>{#each part.blocks as x (x.id)}<div><dt>{x.text}</dt><dd>{#snippet more()}{x.more}{/snippet}{@render hidden(x.id, more)}</dd></div>{/each}</dl>
    {:else if part.kind === 'key'}<p class="cf-read-key">{b.text}</p>
    {:else if part.kind === 'formula'}
      {@const [left, ...right] = b.text.split('=')}
      {#if cover && right.length > 0}<div class="cf-read-formula cf-read-ask"><PlainTex text="{left} =" />{#snippet rest()}<PlainTex text={right.join('=')} />{/snippet}{@render hidden(b.id, rest)}</div>
      {:else}<div class="cf-read-formula"><PlainTex text={b.text} /></div>{/if}
    {:else if part.kind === 'table'}
      {@const rows = tableRows(b.text)}
      <div class="cf-read-table"><table><thead><tr>{#each rows[0] ?? [] as c, i (i)}<th>{c}</th>{/each}</tr></thead><tbody>{#each rows.slice(1) as r, i (i)}<tr>{#each r as c, j (j)}<td>{c}</td>{/each}</tr>{/each}</tbody></table></div>
    {:else if part.kind === 'photo'}<figure><PhotoStrip ids={[b.photo!]} deck={page.subject} />{#if b.text.trim()}<figcaption>{b.text}</figcaption>{/if}</figure>
    {:else}<p>{b.text}</p>{/if}
  {/each}
</div>
