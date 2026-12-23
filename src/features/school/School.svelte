<script lang="ts">
  // The school's own apps: connect them once, and their timetable, homework, tests and dates come in by themselves.
  import { findSchools, moodleToken, relayWorks, untisKey, type SchoolLogin } from '../../core/school/connect.ts';
  import { moodleSite } from '../../core/school/moodle.ts';
  import { inOrder } from '../../core/school/parts.ts';
  import { SchoolError, type SchoolAbsence, type SchoolApp, type SchoolProblem } from '../../core/school/types.ts';
  import { keyBytes, readUntisCode, type UntisSchool } from '../../core/school/untis.ts';
  import { connectSchool, disconnectSchool, loadSchool, openSchool, refreshSchool, school, schoolAbsences, schoolCourses, seeChanges, shareSchool, stopSharingSchool, unseenChanges, type NewSchoolLogin } from '../../core/schoolStore.svelte.ts';
  import { app, showToast } from '../../core/state.svelte.ts';
  import { isShared } from '../../core/shared.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { sync, syncNow } from '../../ui/sync/sync.svelte.ts';
  import { VERSION } from '../../core/version.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import { dateText } from '../../ui/homework/days.ts';
  import { loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { ago } from '../../ui/school/ago.ts';
  import CatchUp from '../../ui/school/CatchUp.svelte';
  import Feed from '../../ui/school/Feed.svelte';
  import { feedDays, schoolFeed } from '../../ui/school/feed.ts';
  import HandIns from '../../ui/school/HandIns.svelte';
  import SchoolStatus from '../../ui/school/SchoolStatus.svelte';
  import UntilBreak from '../../ui/school/UntilBreak.svelte';
  import Rooms from '../../ui/school/Rooms.svelte';
  import SchoolNow from '../../ui/school/SchoolNow.svelte';

  let blocked = $state(false);
  /** What came in after this counts as new for as long as the page is open. */
  let seen = $state('');
  let looked = $state(false);
  void loadSchool().then(() => {
    seen = school.seen;
    seeChanges();
    looked = true;
  }).catch(() => (blocked = true));
  // Also what comes in while the learner is looking.
  $effect(() => {
    if (looked && unseenChanges().length > 0) seeChanges();
  });
  void loadTasks().catch(() => {});
  /** Untis, IServ and links go through a small server; Moodle doesn't. */
  let relay = $state<boolean | null>(null);
  void relayWorks().then((ok) => (relay = ok));

  const APPS: readonly SchoolApp[] = ['untis', 'moodle', 'iserv', 'link'];
  let kind = $state<SchoolApp>('untis');
  let user = $state('');
  let password = $state('');
  let address = $state('');
  let lessons = $state(true);
  let problem = $state<SchoolProblem | null>(null);
  let busy = $state(false);
  let adding = $state(false);

  function choose(next: SchoolApp) {
    kind = next;
    problem = null;
    password = '';
    address = '';
  }

  // ---------- Untis: find the school first ----------

  let search = $state('');
  let found = $state.raw<{ schools: UntisSchool[]; more: boolean } | null>(null);
  let place = $state.raw<UntisSchool | null>(null);
  let withKey = $state(false);
  let key = $state('');
  const code = $derived(readUntisCode(key));

  async function look(event: SubmitEvent) {
    event.preventDefault();
    if (search.trim().length < 3 || busy) return;
    await attempt(async () => {
      found = null;
      found = await findSchools(search.trim());
    });
  }

  async function attempt(run: () => Promise<void>) {
    busy = true;
    problem = null;
    try {
      await run();
    } catch (error) {
      problem = error instanceof SchoolError ? error.code : 'format';
    } finally {
      busy = false;
    }
  }

  // ---------- connecting ----------

  async function login(): Promise<NewSchoolLogin> {
    const name = user.trim();
    switch (kind) {
      case 'untis': {
        if (withKey && code) return { app: 'untis', name: code.school, ...code };
        if (!place) throw new SchoolError('address');
        const base = { app: 'untis' as const, name: place.name, server: place.server, school: place.school, user: name };
        if (withKey && !keyBytes(key)) throw new SchoolError('login');
        return { ...base, key: withKey ? key.replace(/\s/g, '') : await untisKey(place.server, place.school, name, password) };
      }
      case 'moodle': {
        const site = moodleSite(address);
        if (!site) throw new SchoolError('address');
        return { app: 'moodle', name: site.replace('https://', ''), site, token: await moodleToken(site, name, password) };
      }
      case 'iserv': {
        const server = address.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
        return { app: 'iserv', name: server, server, user: name, password };
      }
      case 'link': {
        const url = address.trim();
        return { app: 'link', name: URL.canParse(url.replace(/^webcals?:/i, 'https:')) ? new URL(url.replace(/^webcals?:/i, 'https:')).hostname : url, url, lessons };
      }
    }
  }
  const ready = $derived(
    kind === 'link' ? address.trim() !== '' : kind === 'untis' ? (withKey && !!code) || (!!place && user.trim() !== '' && (withKey ? key.trim() !== '' : password !== '')) : address.trim() !== '' && user.trim() !== '' && password !== ''
  );

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    await attempt(async () => {
      const data = await connectSchool(await login());
      password = key = user = address = search = '';
      found = place = null;
      adding = false;
      showToast(t('school.connected', { lessons: data.lessons.length, tasks: data.tasks.length, events: data.events.length }));
    });
  }
  async function forget(login: SchoolLogin) {
    await disconnectSchool(login.id);
    showToast(t('school.disconnected'));
  }

  // ---------- what came in ----------

  /** Days of the list that are shown at once: as many as it takes for this many lines. */
  const FEED = 7;
  type Show = 'all' | 'changes' | 'letters';
  let show = $state<Show>('all');
  let more = $state(false);
  const feed = $derived(schoolFeed(seen));
  const both = $derived(feed.some((e) => e.letter) && feed.some((e) => !e.letter));
  const chosen = $derived(both && show !== 'all' ? feed.filter((e) => !!e.letter === (show === 'letters')) : feed);
  const entries = $derived.by(() => {
    if (more) return chosen;
    let lines = 0;
    const days = feedDays(chosen).filter((d) => {
      const fits = lines < FEED;
      lines += d.entries.length + (d.mails.length > 0 ? 1 : 0);
      return fits;
    });
    const last = days.at(-1)?.day ?? '';
    return chosen.filter((e) => e.day >= last);
  });
  const rooms = $derived(schoolCourses());
  const absences = $derived(schoolAbsences());
  const notExcused = $derived(absences.filter((a) => !a.excused));

  /** For the people who build this app: which parts came in and how the unknown ones are built. Nothing personal. */
  const report = $derived(school.logins.flatMap((l) => (school.state[l.id]?.data.parts ?? []).map((p) => `${l.app} ${p.part}: ${p.state} ${p.n}${p.shape ? ` ${p.shape}` : ''}`)));
  const odd = $derived(school.logins.some((l) => school.state[l.id]?.data.parts?.some((p) => p.state === 'odd')));
  async function copyReport() {
    showToast(t((await copyText([`Courseify ${VERSION}`, ...report].join('\n'))) ? 'school.reportCopied' : 'school.reportFailed'));
  }

  const has = $derived(Object.keys(school.state).length > 0);

  // ---------- the other devices ----------

  let typed = $state('');
  let wrong = $state(false);

  async function share() {
    busy = true;
    await shareSchool().finally(() => (busy = false));
    void syncNow({ reason: 'hide' });
  }
  async function stopSharing() {
    await stopSharingSchool();
    void syncNow({ reason: 'hide' });
  }
  async function open(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    wrong = !(await openSchool(typed).finally(() => (busy = false)));
    if (wrong) return;
    typed = '';
    showToast(t('share.opened'));
    void refreshSchool(true);
  }
</script>

{#snippet signIn()}
  <label class="cf-field"><span>{t('school.user')}</span><input type="text" autocomplete="username" autocapitalize="none" spellcheck="false" bind:value={user} /></label>
  <label class="cf-field"><span>{t('school.password')}</span><input type="password" autocomplete="current-password" bind:value={password} /></label>
{/snippet}

{#snippet absence(a: SchoolAbsence)}
  <li class="cf-absence"><span>{dateText(a.day)}{a.end ? ` – ${dateText(a.end)}` : ''}{#if a.start}, {a.start}–{a.endTime}{/if}</span><span class="cf-muted cf-small">{[a.reason, t(a.excused ? 'absences.excused' : 'absences.notExcused')].filter(Boolean).join(', ')}</span></li>
{/snippet}

<section class="stack cf-homework cf-school">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('school.title')}</h1>
      {#if school.logins.length === 0}<p class="muted page-intro">{t('school.intro')}</p>{/if}
    </div>
  </div>
  {#if school.logins.length > 0}<SchoolStatus here />{/if}

  {#if isShared()}
    <p>{t('shared.noSchool')}</p>
  {:else if blocked}
    <p role="alert">{t('school.blocked')}</p>
  {:else if school.loaded}
    {#if has}
      <div><SchoolNow /><UntilBreak /></div>
      <div class="cf-home-board">
        <section class="cf-feed-all" aria-labelledby="school-news">
          <header>
            <h2 id="school-news">{t('news.title')}</h2>
            {#if both}
              <div class="cf-segmented" role="group" aria-label={t('feed.show')}>
                {#each ['all', 'changes', 'letters'] as const as v (v)}<button type="button" aria-pressed={show === v} onclick={() => { show = v; more = false; }}>{t(`feed.show.${v}`)}</button>{/each}
              </div>
            {/if}
          </header>
          {#if entries.length > 0}
            <Feed {entries} days />
            {#if more || entries.length < chosen.length}<button type="button" class="cf-link" onclick={() => (more = !more)}>{more ? t('home.showLess') : t('homework.more', { n: chosen.length - entries.length })}</button>{/if}
          {/if}
          {#if !feed.some((e) => !e.letter)}<p class="cf-muted cf-small">{t('feed.empty')}</p>{/if}
        </section>
        <div class="cf-home-side">
          <HandIns />
          <CatchUp />
          {#if absences.length > 0}
            <section class="cf-coming" aria-labelledby="school-absences">
              <h2 id="school-absences">{t('absences.title')}</h2>
              <p>{t(absences.length === 1 ? 'absences.one' : 'absences.many', { n: absences.length })}. {notExcused.length === 0 ? t('absences.allExcused') : t('absences.open', { n: notExcused.length })}</p>
              {#if notExcused.length > 0}<ul class="cf-absences">{#each notExcused.slice(0, 5) as a (a.id)}{@render absence(a)}{/each}</ul>{/if}
              <details class="cf-grades-next">
                <summary>{t('absences.show')}</summary>
                <ul class="cf-absences">{#each absences as a (a.id)}{@render absence(a)}{/each}</ul>
              </details>
            </section>
          {/if}
        </div>
      </div>
    {/if}
    {#if rooms.length > 0}
      <section class="cf-homework-day" aria-labelledby="school-rooms">
        <h2 id="school-rooms">{t('rooms.title')}</h2>
        <Rooms {rooms} />
      </section>
    {/if}
    {#if school.logins.length > 0}
      <section class="cf-homework-day" aria-labelledby="school-on">
        <h2 id="school-on">{t('school.on')}</h2>
        <ul>
          {#each school.logins as l (l.id)}
            {@const s = school.state[l.id]}
            {@const parts = inOrder(s?.data.parts ?? [])}
            <li class="cf-school-app" data-testid="school-app">
              <span class="cf-task-text">
                <span><strong>{t(`school.app.${l.app}`)}</strong> {l.name}</span>
                <span class="cf-muted cf-small">{t('school.updated', { ago: ago(s?.at, clock.now) })}{#if l.app === 'link'}. {t('school.has', { lessons: s?.data.lessons.length ?? 0, tasks: s?.data.tasks.length ?? 0, events: s?.data.events.length ?? 0 })}{/if}</span>
                {#if parts.length > 0}
                  <details class="cf-grades-next cf-parts-more" open={parts.some((p) => p.state === 'odd')}>
                    <summary>{t('school.parts')}<span class="sr-only">: {t(`school.app.${l.app}`)}</span></summary>
                    <ul class="cf-parts" data-testid="school-parts">
                      {#each parts as p (p.part)}<li class={p.state} class:none={p.n === 0}><span>{t(`school.part.${p.part}`)}</span> {#if p.state === 'ok'}<strong>{p.n}</strong>{:else}<span class="cf-small">{t(`school.state.${p.state}`)}</span>{/if}</li>{/each}
                    </ul>
                  </details>
                {/if}
                {#if s?.problem}<span class="cf-school-problem">{t(`school.error.${s.problem}`)}</span>{/if}
              </span>
              <button type="button" class="cf-link" aria-label={t('school.disconnectLabel', { name: `${t(`school.app.${l.app}`)} ${l.name}` })} onclick={() => forget(l)}>{t('school.disconnect')}</button>
            </li>
          {/each}
        </ul>
        <div class="cf-actions">
          {#if !adding}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => (adding = true)}>{t('school.another')}</button>{/if}
        </div>
        {#if report.length > 0}
          <details class="cf-grades-next" open={odd}>
            <summary>{t('school.missing')}</summary>
            <p>{t('school.missingText')}</p>
            <button type="button" class="cf-btn cf-btn-secondary" onclick={copyReport}>{t('school.copyReport')}</button>
          </details>
        {/if}
        <p class="cf-muted cf-small">{t('school.where')} <a href="#/calendar">{t('calendar.title')}</a>, <a href="#/homework">{t('homework.title')}</a></p>
      </section>
    {/if}

    {#if school.code}
      <section class="cf-homework-day" aria-labelledby="school-share">
        <h2 id="school-share">{t('share.devices')}</h2>
        <p>{t('share.on')}</p>
        <p class="cf-school-code" data-testid="school-code">{school.code.code.replace(/-/g, '').replace(/(.{4})(?=.)/g, '$1-')}</p>
        <p class="cf-muted cf-small">{t('share.keep')}</p>
        <div class="cf-actions"><button type="button" class="cf-btn cf-btn-ghost" onclick={stopSharing}>{t('share.stop')}</button></div>
      </section>
    {:else if school.locked?.box}
      <section class="cf-homework-day" aria-labelledby="school-share">
        <h2 id="school-share">{t('share.devices')}</h2>
        <p>{t('share.waiting')}</p>
        <form class="cf-gradeform" onsubmit={open}>
          <label class="cf-field cf-gradeform-wide"><span>{t('share.code')}</span><input type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH-JKMN-PQRS" bind:value={typed} /></label>
          {#if wrong}<p class="cf-gradeform-wide cf-gradeform-wrong" role="alert">{t('share.wrong')}</p>{/if}
          <div class="cf-actions cf-gradeform-wide">
            <button type="submit" class="cf-btn cf-btn-primary" disabled={busy || typed.trim() === ''}>{t('share.open')}</button>
            {#if school.logins.length > 0}<button type="button" class="cf-btn cf-btn-ghost" disabled={busy} onclick={share}>{t('share.renew')}</button>{/if}
          </div>
        </form>
        <p class="cf-muted cf-small">{t('share.lost')}</p>
      </section>
    {:else if school.logins.length > 0}
      <section class="cf-homework-day" aria-labelledby="school-share">
        <h2 id="school-share">{t('share.devices')}</h2>
        <p>{t('share.about')}</p>
        {#if sync.account.connected}
          <div class="cf-actions"><button type="button" class="cf-btn cf-btn-secondary" disabled={busy} onclick={share}>{t('share.start')}</button></div>
        {:else}<p class="cf-muted cf-small">{t('share.needsSync')} <a href="#/settings/section/data">{t('nav.settings')}</a></p>{/if}
      </section>
    {/if}

    {#if adding || school.logins.length === 0}
      <section class="cf-homework-day" aria-labelledby="school-new">
        <h2 id="school-new">{t('school.new')}</h2>
        <div class="cf-school-kinds" role="group" aria-label={t('school.which')}>
          {#each APPS as a (a)}<button type="button" aria-pressed={kind === a} onclick={() => choose(a)}>{t(`school.app.${a}`)}</button>{/each}
        </div>
        <p>{t(`school.about.${kind}`)}</p>
        {#if relay === false && kind !== 'moodle'}
          <p class="cf-school-problem" role="status">{t('school.notYet')}</p>
        {:else}
          {#if kind === 'untis' && !place && !(withKey && code)}
            <form class="cf-gradeform" onsubmit={look}>
              <label class="cf-field cf-gradeform-wide"><span>{t('school.find')}</span><input type="search" autocomplete="off" placeholder={t('school.findExample')} bind:value={search} /></label>
              <div class="cf-actions cf-gradeform-wide"><button type="submit" class="cf-btn cf-btn-primary" disabled={busy || search.trim().length < 3}>{t(busy ? 'school.searching' : 'school.search')}</button></div>
            </form>
            {#if found}
              {#if found.schools.length === 0}<p role="status">{t(found.more ? 'school.tooMany' : 'school.none')}</p>
              {:else}
                <ul class="cf-school-found">
                  {#each found.schools as s (s.server + s.school)}<li><button type="button" onclick={() => (place = s)}><strong>{s.name}</strong><span class="cf-muted cf-small">{s.address}</span></button></li>{/each}
                </ul>
              {/if}
            {/if}
          {/if}

          {#if kind !== 'untis' || place || withKey}
            <form class="cf-gradeform" onsubmit={connect}>
              {#if kind === 'untis'}
                {#if place}<p class="cf-gradeform-wide"><strong>{place.name}</strong> <button type="button" class="cf-link" onclick={() => (place = null)}>{t('school.otherSchool')}</button></p>{/if}
                {#if withKey}
                  <label class="cf-field cf-gradeform-wide"><span>{t('school.key')}</span><input type="password" autocomplete="off" spellcheck="false" bind:value={key} /></label>
                  {#if !code}<label class="cf-field cf-gradeform-wide"><span>{t('school.user')}</span><input type="text" autocomplete="username" autocapitalize="none" spellcheck="false" bind:value={user} /></label>{/if}
                  <p class="cf-gradeform-wide cf-muted cf-small">{t('school.keyHint')}</p>
                {:else}{@render signIn()}{/if}
              {:else if kind === 'link'}
                <label class="cf-field cf-gradeform-wide"><span>{t('school.link')}</span><input type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://…" bind:value={address} /></label>
                <label class="check cf-gradeform-wide"><input type="checkbox" bind:checked={lessons} />{t('school.linkLessons')}</label>
              {:else}
                <label class="cf-field cf-gradeform-wide"><span>{t(`school.address.${kind}`)}</span><input type="text" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder={kind === 'moodle' ? 'moodle.schule.de' : 'schule.de'} bind:value={address} /></label>
                {@render signIn()}
              {/if}
              {#if problem}<p class="cf-gradeform-wide cf-gradeform-wrong" role="alert">{t(`school.error.${problem}`)}</p>{/if}
              <div class="cf-actions cf-gradeform-wide">
                <button type="submit" class="cf-btn cf-btn-primary" disabled={!ready || busy}>{t(busy ? 'school.connecting' : 'school.connect')}</button>
                {#if school.logins.length > 0}<button type="button" class="cf-btn cf-btn-ghost" onclick={() => (adding = false)}>{t('common.cancel')}</button>{/if}
              </div>
            </form>
          {:else if problem}<p class="cf-gradeform-wrong" role="alert">{t(`school.error.${problem}`)}</p>{/if}
          {#if kind === 'untis'}<button type="button" class="cf-link cf-school-key" onclick={() => { withKey = !withKey; problem = null; }}>{t(withKey ? 'school.usePassword' : 'school.useKey')}</button>{/if}
          <p class="cf-muted cf-small">{t(`school.privacy.${kind}`)}</p>
        {/if}
      </section>
    {/if}
  {/if}
</section>
