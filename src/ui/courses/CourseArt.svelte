<script lang="ts">
  // The picture of a course: a plain drawing in the colour of its subject.
  import type { Course } from '../../core/types.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { motifOf } from './art.ts';

  let { course }: { course: Pick<Course, 'id' | 'title' | 'subject'> } = $props();
  const motif = $derived(motifOf(course));
  const BITS = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1];
</script>

<span class="cf-art" style={subjectColor(course.subject || course.title)} aria-hidden="true">
  <svg viewBox="0 0 160 90">
    {#if motif === 'functions'}
      <path class="thin" d="M22 68H138M52 12V80M36 65v6M68 65v6M84 65v6M100 65v6M116 65v6" /><path class="line two" d="M34 78L128 18" /><path class="line" d="M56 14Q88 112 120 14" /><circle class="a" cx="70.500" cy="47" r="5" /><circle class="a" cx="112.500" cy="34" r="5" />
    {:else if motif === 'network'}
      <path class="thin wide" d="M80 45L32 22M80 45L128 22M80 45L32 68M80 45L128 68" /><rect class="a" x="60" y="37" width="40" height="16" rx="3" /><path class="cut" d="M67 45h4M75 45h4M83 45h4" />{#each [[32, 20], [128, 20], [32, 66], [128, 66]] as [x, y], i (i)}<rect class={i === 1 ? 'a' : 'b'} x={x! - 13} y={y! - 10} width="26" height="17" rx="2.500" /><path class="thin wide" d="M{x! - 7} {y! + 11}h14" />{/each}
    {:else if motif === 'circuit'}
      <path class="line two" d="M62 22H36V68H72M88 68H124V22H98" /><rect class="edge" x="62" y="15" width="36" height="14" rx="1" /><path class="line" d="M74 58V78M84 62V74" /><path class="line two" d="M72 68H74M84 68H90" /><circle class="edge" cx="124" cy="45" r="11" /><path class="line fine" d="M116.500 37.500L131.500 52.500M131.500 37.500L116.500 52.500" />
    {:else if motif === 'sine'}
      <path class="thin" d="M14 45H146M26 12V78" /><path class="line" d="M26 45C36 8 46 8 56 45S76 82 86 45 106 8 116 45 136 82 142 58" /><path class="thin wide" d="M26 78H86M26 74v8M86 74v8" />
    {:else if motif === 'cable'}
      <circle class="b" cx="80" cy="45" r="35" /><circle class="d" cx="80" cy="45" r="29" />{#each [[80, 30], [66, 54], [94, 54]] as [x, y], i (i)}<circle class={['a', 'b', 'c'][i]} cx={x} cy={y} r="12" /><circle class="copper" cx={x} cy={y} r="6.500" />{/each}
    {:else if motif === 'tables'}
      <path class="line two" d="M48 45H112" /><rect class="a" x="14" y="32" width="40" height="26" rx="2" /><rect class="a" x="106" y="32" width="40" height="26" rx="2" /><path class="b" d="M80 26L101 45 80 64 59 45Z" /><path class="cut" d="M22 45h24M114 45h24" />
    {:else if motif === 'search'}
      <rect class="b" x="24" y="14" width="78" height="62" rx="3" /><path class="d" d="M24 17a3 3 0 0 1 3-3h72a3 3 0 0 1 3 3v11H24z" /><path class="cut" d="M24 44h78M24 60h78M50 28v48M76 28v48" /><circle class="edge lens" cx="106" cy="48" r="19" /><path class="line heavy" d="M120 62L136 78" />
    {:else if motif === 'terminal'}
      <rect class="d" x="26" y="12" width="108" height="66" rx="5" /><path class="b" d="M26 17a5 5 0 0 1 5-5h98a5 5 0 0 1 5 5v8H26z" /><circle class="a" cx="34" cy="18.500" r="2.200" /><circle class="a" cx="42" cy="18.500" r="2.200" /><path class="line" d="M38 37l9 7.500-9 7.500M54 52h16" /><path class="line two" d="M38 65h52" />
    {:else if motif === 'lock'}
      <path class="line heavy" d="M62 42V31a18 18 0 0 1 36 0v11" /><rect class="a" x="50" y="40" width="60" height="40" rx="5" /><circle class="d" cx="80" cy="56" r="6" /><path class="d" d="M77 58h6l2 12H75z" />
    {:else if motif === 'bits'}
      {#each BITS as on, i (i)}<rect class={on ? 'a' : 'b'} x={20 + (i % 6) * 20.500} y={16 + Math.floor(i / 6) * 20.500} width="17.500" height="17.500" rx="2.500" />{/each}
    {:else if motif === 'chip'}
      <path class="line two" d="M58 12V24M72 12V24M88 12V24M102 12V24M58 66V78M72 66V78M88 66V78M102 66V78M36 32H50M36 45H50M36 58H50M110 32H124M110 45H124M110 58H124" /><rect class="a" x="48" y="20" width="64" height="50" rx="4" /><rect class="d" x="64" y="33" width="32" height="24" rx="2" />
    {:else if motif === 'steps'}
      {#each [0, 1, 2, 3] as i (i)}<rect class={i % 2 ? 'b' : 'a'} x={16 + i * 32} y={12 + i * 18} width="38" height="13" rx="2" />{#if i < 3}<path class="thin wide" d="M{46 + i * 32} {25 + i * 18}v11h2" />{/if}{/each}
    {:else if motif === 'document'}
      <path class="a" d="M50 10h44l18 18v52H50z" /><path class="b" d="M94 10l18 18H94z" /><path class="cut wide" d="M60 38h40M60 48h40M60 58h26" /><circle class="b" cx="108" cy="68" r="13" /><path class="line" d="M101.500 68.500l4.500 4.500 8.500-9" />
    {:else if motif === 'code'}
      <path class="line two" d="M44 12q-10 0-10 10v12q0 11-10 11 10 0 10 11v12q0 10 10 10M116 12q10 0 10 10v12q0 11 10 11-10 0-10 11v12q0 10-10 10" /><rect class="a" x="52" y="20" width="34" height="8" rx="2" /><rect class="b" x="62" y="34" width="44" height="8" rx="2" /><rect class="a" x="62" y="48" width="26" height="8" rx="2" /><rect class="b" x="52" y="62" width="40" height="8" rx="2" />
    {:else if motif === 'bars'}
      {#each [22, 34, 30, 48, 58] as h, i (i)}<rect class={i === 4 ? 'a' : 'b'} x={28 + i * 22} y={76 - h} width="15" height={h} rx="1.500" />{/each}<path class="thin wide" d="M20 77H142" /><path class="line" d="M35 46L57 32 79 38 101 18" />
    {:else if motif === 'checklist'}
      <rect class="b" x="42" y="9" width="76" height="72" rx="4" />{#each [0, 1, 2] as i (i)}<rect class="a" x="51" y={18 + i * 20} width="13" height="13" rx="2" /><path class="cut wide" d="M72 {24.500 + i * 20}h{[36, 28, 33][i]}" />{#if i < 2}<path class="tick" d="M54 {24.500 + i * 20}l3 3.200 5-6.400" />{/if}{/each}
    {:else if motif === 'chess'}
      {#each [0, 1, 2, 3, 4, 5, 6, 7] as c (c)}{#each [0, 1] as r (r)}<rect class={(c + r) % 2 ? 'b' : 'c'} x={16 + c * 16} y={58 + r * 16} width="16" height="16" />{/each}{/each}<path class="a" d="M80 12a11 11 0 0 1 7 19.500h4v5h-5.500c0 11 3 17 8.500 22.500v5H66v-5c5.500-5.500 8.500-11.500 8.500-22.500H69v-5h4A11 11 0 0 1 80 12z" />
    {:else if motif === 'speech'}
      <path class="b" d="M66 34h66a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5h-8v11l-13-11H66a5 5 0 0 1-5-5V39a5 5 0 0 1 5-5z" /><path class="a" d="M28 10h66a5 5 0 0 1 5 5v26a5 5 0 0 1-5 5H48L35 57V46h-7a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5z" /><path class="cut wide" d="M34 23h46M34 33h30" />
    {:else if motif === 'atom'}
      <ellipse class="line two" cx="80" cy="45" rx="50" ry="17" /><ellipse class="line two" cx="80" cy="45" rx="50" ry="17" transform="rotate(60 80 45)" /><ellipse class="line two" cx="80" cy="45" rx="50" ry="17" transform="rotate(120 80 45)" /><circle class="a" cx="80" cy="45" r="8" /><circle class="a" cx="130" cy="45" r="4.500" /><circle class="a" cx="58" cy="83" r="4.500" /><circle class="a" cx="58" cy="7" r="4.500" />
    {:else if motif === 'globe'}
      <circle class="b" cx="80" cy="45" r="34" /><path class="line fine" d="M46 45H114M80 11V79M80 11C60 26 60 64 80 79M80 11C100 26 100 64 80 79M51 28H109M51 62H109" />
    {:else if motif === 'ball'}
      <circle class="a" cx="80" cy="45" r="33" /><path class="d" d="M80 31L93.300 40.700 88.200 56.300H71.800L66.700 40.700Z" /><path class="cut wide" d="M80 31V13M93.300 40.700L111 35.500M88.200 56.300L99 71.500M71.800 56.300L61 71.500M66.700 40.700L49 35.500" />
    {:else}
      <path class="a" d="M80 22C68 12 48 11 26 14V74C48 71 68 72 80 80Z" /><path class="b" d="M80 22C92 12 112 11 134 14V74C112 71 92 72 80 80Z" /><path class="cut wide" d="M37 29q17-1 32 4M37 42q17-1 32 4M37 55q17-1 32 4" />
    {/if}
  </svg>
</span>
