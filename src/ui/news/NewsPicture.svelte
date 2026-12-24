<script lang="ts">
  // The picture of something new: a small real piece of the app, or the cover of a course. Drawn on a sheet of
  // 400 wide and scaled to fit, so it looks the same on a phone and on a computer. Nothing in it can be used.
  import { CATALOG_INFO } from '../../core/catalogEntries.ts';
  import { mostRecentlyOpened } from '../../core/home.ts';
  import type { NewsGroup, NewsItem } from '../../core/news.ts';
  import { READY } from '../../core/readyIndex.ts';
  import type { NotePage } from '../../core/pages.ts';
  import { app } from '../../core/state.svelte.ts';
  import { COLOR_THEMES } from '../../core/themes.ts';
  import type { Course, Question } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';
  import MiniBoard from '../chess/MiniBoard.svelte';
  import CourseArt from '../courses/CourseArt.svelte';
  import { motifOf } from '../courses/art.ts';
  import GraphView from '../graph/GraphView.svelte';
  import CommaSentence from '../language/CommaSentence.svelte';
  import MasteryIcon from '../MasteryIcon.svelte';
  import NavIcon from '../NavIcon.svelte';
  import PageRead from '../notebook/PageRead.svelte';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { allSubjects } from '../subjects/list.ts';
  import Tex from '../Tex.svelte';
  import ThemeSample from '../ThemeSample.svelte';

  let { item }: { item: NewsItem } = $props();

  type Cover = Pick<Course, 'id' | 'title' | 'subject'>;
  const de = $derived(app.settings.uiLanguage === 'de');
  const say = (en: string, german: string) => (de ? german : en);
  let width = $state(400);

  const HUES: Record<NewsGroup, number> = { learning: 145, tests: 25, school: 250, tools: 75, courses: 200, look: 310, rest: 200 };

  /** The learner's own courses, the last one first; the ones that come with the app where there are none. */
  const covers = $derived.by((): Cover[] => {
    const own = app.courses.filter((c) => !app.meta[c.id]?.archived);
    const last = mostRecentlyOpened(app.progress);
    const sorted: Cover[] = own.length > 0 ? [...own.filter((c) => c.id === last), ...own.filter((c) => c.id !== last)] : [...CATALOG_INFO];
    const motifs = new Set<string>();
    return sorted.filter((c) => !motifs.has(motifOf(c)) && motifs.add(motifOf(c)));
  });
  /** Which cover an entry without a picture of its own gets: always the same one, not the same for all. */
  const pick = $derived([...item.id].reduce((n, c) => n + c.charCodeAt(0), 0) % Math.max(1, Math.min(covers.length, 6)));
  const course = $derived.by((): Cover | undefined => {
    const p = item.picture;
    if (typeof p === 'object') return app.courses.find((c) => c.id === p.course) ?? CATALOG_INFO.find((c) => c.id === p.course);
    return p === undefined ? covers[pick] : undefined;
  });

  const decks = $derived([
    { name: say('English unit 4', 'Englisch Unit 4'), subject: 'Englisch', parts: [9, 8, 7] },
    { name: say('Electronics: formulas', 'Elektrotechnik: Formeln'), subject: 'Elektrotechnik', parts: [20, 6, 4] }
  ]);
  const subjects = $derived([...new Set([...allSubjects().map((s) => s.name), ...(de ? ['Mathe', 'Deutsch', 'Englisch', 'Physik', 'Elektrotechnik', 'Sport'] : ['Maths', 'German', 'English', 'Physics', 'Electronics', 'Sport'])])].slice(0, 6));
  const COMMA: Question = { id: 'news', kind: 'comma', prompt: 'Kommas', answer: 'Ich glaube, dass es klappt.' } as Question;
  const page = $derived<Pick<NotePage, 'blocks'>>({
    blocks: [
      { id: 'a', kind: 'h', text: say('Resistors in series', 'Widerstände in Reihe'), at: 0 },
      { id: 'b', kind: 'term', text: say('Voltage', 'Spannung'), more: say('adds up', 'addiert sich'), at: 0 },
      { id: 'c', kind: 'term', text: say('Current', 'Strom'), more: say('is the same everywhere', 'ist überall gleich'), at: 0 },
      { id: 'd', kind: 'formula', text: 'R = R1 + R2', at: 0 }
    ] as NotePage['blocks']
  });
  const parabola = [{ label: 'f', f: (s: Record<string, number>) => 0.5 * s.x! * s.x! - 2 }, { label: 'g', f: (s: Record<string, number>) => 0.8 * s.x! - 0.5 }];
  const DAYS = $derived(de ? ['Mo', 'Di', 'Mi', 'Do', 'Fr'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const chips = $derived<{ day: number; kind: string; subject: string; name: string }[]>([
    { day: 0, kind: 'homework', subject: 'Englisch', name: say('English', 'Englisch') },
    { day: 1, kind: 'test', subject: 'Mathe', name: say('Maths', 'Mathe') },
    { day: 3, kind: 'homework', subject: 'Deutsch', name: say('German', 'Deutsch') },
    { day: 6, kind: 'homework', subject: 'Elektrotechnik', name: 'ET' },
    { day: 7, kind: 'test', subject: 'Physik', name: say('Physics', 'Physik') }
  ]);
  const media = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  const mode = $derived(app.settings.theme === 'dark' || (app.settings.theme === 'system' && media) ? 'dark' : 'light');
</script>

<div class="cf-latest-art" bind:clientWidth={width} style="--subject: {HUES[item.group]}" aria-hidden="true" inert>
  {#if course}
    <CourseArt {course} />
  {:else}
    <div class="cf-latest-sheet {item.picture as string}" style:transform="scale({width / 400})">
      {#if item.picture === 'courses'}
        {#each covers.slice(0, 6) as c (c.id)}<CourseArt course={c} />{/each}
      {:else if item.picture === 'covers'}
        <CourseArt course={{ id: 'netzwerke-grundlagen', title: 'Netzwerke', subject: 'Netzwerke' }} />
        <span class="cf-spot asked" style="left: 37.5%; top: 41%; width: 25%; height: 18%">?</span>
        <span class="cf-spot" style="left: 11.5%; top: 10.5%; width: 17%; height: 20%"></span>
        <span class="cf-spot" style="left: 71.5%; top: 10.5%; width: 17%; height: 20%"></span>
      {:else if item.picture === 'decks'}
        {#each decks as d (d.name)}
          <div class="cf-latest-paper deck" style={subjectColor(d.subject)}>
            <CourseArt course={{ id: '', title: d.name, subject: d.subject }} />
            <div><strong>{d.name}</strong><span class="cf-deck-levels">{#each ['firm', 'learning', 'fresh'] as k, i (k)}<span class={k} style:flex-grow={d.parts[i]}></span>{/each}</span></div>
          </div>
        {/each}
      {:else if item.picture === 'ready'}
        {#each ['charts', 'devices', 'false-friends', 'workshop', 'units', 'economy'].flatMap((r) => READY.find((x) => x.id === r) ?? []) as r (r.id)}<div class="deck" style={subjectColor(r.subject)}><CourseArt course={{ id: `ready-${r.id}`, title: r.de, subject: r.subject }} /></div>{/each}
      {:else if item.picture === 'material'}
        {#each [['cards', say('German: Rhetorical devices', 'Deutsch: Stilmittel')], ['exercise', t('drill.commas.name')], ['article', t('worksheet.title')]] as [icon, name] (icon)}<div class="cf-latest-paper way"><NavIcon name={icon!} size={24} /><strong>{name}</strong></div>{/each}
      {:else if item.picture === 'log'}
        <div class="cf-latest-paper"><strong>{t('lessonlog.title')}</strong><span class="field">{say('Capacitors', 'Kondensator')}</span><span class="ideas"><span class="cf-btn cf-btn-secondary">{say('Coils', 'Spulen')}</span><span class="cf-btn cf-btn-secondary">{say('Resonant circuit', 'Schwingkreis')}</span></span></div>
      {:else if item.picture === 'sheets'}
        <div class="cf-latest-paper"><strong>{say('AB 4 Capacitor.pdf', 'AB 4 Kondensator.pdf')}</strong><small>{t('sheets.pages', { n: 3 })}</small>{#each [say('Charging and discharging', 'Laden und Entladen'), say('Time constant', 'Zeitkonstante')] as name (name)}<div class="found"><NavIcon name="check" size={20} /><span><strong>{name}</strong></span></div>{/each}</div>
      {:else if item.picture === 'finds'}
        <div class="cf-latest-paper"><strong>{t('scope.group.likely')}</strong>{#each [[say('Capacitors', 'Kondensatoren'), `${t('scope.from.room')} (3), ${t('scope.from.note')}`], [say('Coils', 'Spulen'), `${t('scope.from.homework')} (2)`]] as [name, why] (name)}<div class="found"><NavIcon name="check" size={20} /><span><strong>{name}</strong><small>{why}</small></span></div>{/each}</div>
      {:else if item.picture === 'dictation'}
        <div class="cf-latest-paper cf-dictation">
          <div class="cf-dictation-say"><span class="cf-btn cf-btn-primary"><NavIcon name="volume" size={22} />{t('dictation.again')}</span></div>
          <p class="cf-dictation-text" lang="de"><span>Wir</span> <span class="off"><mark>schreiben</mark><small>schreibn</small></span> <span>morgen.</span></p>
        </div>
      {:else if item.picture === 'listening'}
        <div class="cf-latest-paper"><span class="cf-btn cf-btn-primary"><NavIcon name="volume" size={22} />{t('dictation.play')}</span><strong lang="en">When can Daniel pick it up?</strong><ul lang="en"><li class="good">On Friday afternoon</li><li>On Monday</li></ul></div>
      {:else if item.picture === 'word'}
        <div class="cf-latest-paper"><span class="cf-btn cf-btn-primary"><NavIcon name="volume" size={22} />{t('dictation.again')}</span><p class="line" lang="en">reliab</p></div>
      {:else if item.picture === 'ways'}
        <div class="cf-latest-paper">
          <div class="tabs"><span>{t('mycards.way.one')}</span><span class="on">{t('mycards.way.many')}</span><span>{t('mycards.way.picture')}</span></div>
          <div class="list">reliable - zuverlässig<br />to improve - verbessern<br />to avoid - vermeiden</div>
        </div>
      {:else if item.picture === 'verbs'}
        <div class="cf-latest-paper">
          <table lang="en"><tbody>{#each [['go', 'went', 'gone'], ['write', 'wrote', 'written'], ['choose', 'chose', 'chosen']] as row (row[0])}<tr>{#each row as form, i (i)}<td class:known={i > 0}>{form}</td>{/each}</tr>{/each}</tbody></table>
        </div>
      {:else if item.picture === 'commas'}
        <div class="cf-latest-paper" lang="de"><CommaSentence question={COMMA} set={[1]} how={false} /></div>
      {:else if item.picture === 'subjects'}
        {#each subjects as s (s)}<div class="tile" style={subjectColor(s)}>{s}</div>{/each}
      {:else if item.picture === 'graph'}
        <div class="cf-latest-paper"><GraphView functions={parabola} x={[-5, 5]} y={[-3, 3.6]} points={[[-2, 0], [2, 0]]} lang={app.settings.uiLanguage} /></div>
      {:else if item.picture === 'steps'}
        <div class="cf-latest-paper"><p><Tex tex="x^2 - 4x + 3 = 0" /></p><p><Tex tex={'x_{1,2} = 2 \\pm \\sqrt{4 - 3}'} /></p><p class="good"><Tex tex={'x_1 = 1 \\qquad x_2 = 3'} /></p></div>
      {:else if item.picture === 'physics'}
        <div class="cf-latest-paper"><p><Tex tex={`v = \\frac{108}{${say('3.6', '3{,}6')}} = 30\\,\\tfrac{\\text{m}}{\\text{s}}`} /></p><p class="good"><Tex tex={'s = \\frac{30^2}{2 \\cdot 6} = 75\\,\\text{m}'} /></p></div>
      {:else if item.picture === 'paper'}
        <div class="cf-worksheet-page sheet"><strong>{t('drills.shelf.maths')}</strong><p><b>1.</b> <Tex tex="3x + 7 = 22" /></p><div class="cf-squares" style="--rows: 3"></div><p class="cf-answer-line"><span>{t('worksheet.answer')}:</span><i></i></p></div>
      {:else if item.picture === 'page'}
        <div class="cf-latest-paper"><PageRead {page} /></div>
      {:else if item.picture === 'formula'}
        <div class="cf-latest-paper"><p><Tex tex={'R = \\frac{\\rho \\cdot l}{A}'} tall /></p><span class="to"></span><p class="good"><Tex tex={'l = \\frac{R \\cdot A}{\\rho}'} tall /></p></div>
      {:else if item.picture === 'month'}
        <div class="cf-latest-paper">
          {#each DAYS as d (d)}<b>{d}</b>{/each}
          {#each Array.from({ length: 10 }, (_, i) => i) as i (i)}
            <div class="day"><span>{i < 5 ? 11 + i : 13 + i}</span>{#each chips.filter((c) => c.day === i) as c (c.name)}<span class="cf-daychip {c.kind}" style={subjectColor(c.subject)}>{c.name}</span>{/each}</div>
          {/each}
        </div>
      {:else if item.picture === 'quick'}
        <div class="cf-latest-paper">
          <p class="line">{say('Maths p. 43 by Friday', 'Mathe S. 43 bis Freitag')}</p>
          <p class="found"><NavIcon name="homework" size={22} /><span class="cf-daychip test" style={subjectColor('Mathe')}>{say('Maths', 'Mathe')}</span><strong>{say('p. 43', 'S. 43')}</strong><span>{say('Friday', 'Freitag')}</span></p>
        </div>
      {:else if item.picture === 'chat'}
        <div class="cf-latest-paper"><p class="cf-ask-me">{say('Why is the current the same everywhere?', 'Warum ist der Strom überall gleich?')}</p><p>{say('In series there is only one way for it to go.', 'In Reihe gibt es für ihn nur einen Weg.')}</p></div>
      {:else if item.picture === 'themes'}
        {#each COLOR_THEMES.slice(0, 6) as theme (theme)}<ThemeSample {theme} {mode} />{/each}
      {:else if item.picture === 'year'}
        <div class="cf-latest-paper">{#each Array.from({ length: 24 }, (_, i) => i) as w (w)}<div class="activity-week">{#each Array.from({ length: 7 }, (_, i) => i) as d (d)}<span class="day-square" data-level={d === 6 ? 0 : (w * 5 + d * 3 + ((w * d) % 7)) % 5}></span>{/each}</div>{/each}</div>
      {:else if item.picture === 'marks'}
        <div class="cf-latest-paper">
          <ul>{#each [[say('to improve', 'to improve'), '2/2'], [say('reliable', 'reliable'), '2/2'], [say('to avoid', 'to avoid'), '1/2']] as [word, points] (word)}<li><span lang="en">{word}</span><span>{points}</span></li>{/each}</ul>
          <strong class="mark">2</strong>
        </div>
      {:else if item.picture === 'chess'}
        <MiniBoard fen="r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1" />
      {:else if item.picture === 'learn'}
        <div class="cf-latest-paper"><strong lang="en">reliable</strong><ul>{#each ['pünktlich', 'zuverlässig', 'beliebt'] as w (w)}<li class:good={w === 'zuverlässig'} lang="de">{w}</li>{/each}</ul></div>
      {:else if item.picture === 'mastery'}
        <div class="cf-latest-paper">
          {#each [[say('Reasoning', 'Logik'), 'mastered', 92], [say('Numbers', 'Zahlen'), 'proficient', 74], [say('Memory', 'Gedächtnis'), 'familiar', 48]] as const as [name, tier, n] (name)}
            <p><MasteryIcon {tier} size={24} /><span>{name}</span><span class="bar"><span style:width="{n}%"></span></span></p>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>
