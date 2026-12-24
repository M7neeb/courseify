<script lang="ts">
  // Create a course (M3). A six-step form turns into the prompts in core/promptBuilder.ts: an outline
  // (or the whole course in one reply), then one prompt per unit and the final exam under "Continue
  // a course", plus the repair prompt under "Fix a reply". Settings are remembered on this device,
  // and the settings a course was planned with are kept per course id so its unit prompts match.
  import schema from '../../prompts/schema.md?raw';
  import { app, displayTitle, navigate } from '../../core/state.svelte.ts';
  import {
    ALL_KINDS,
    BILINGUAL_LANGUAGES,
    LANGUAGES,
    applyPreset,
    courseIdFor,
    defaultSettings,
    checkPrompt,
    finalExamPrompt,
    fixPrompt,
    normalizeSettings,
    outlinePrompt,
    singlePrompt,
    toolTipKeys,
    unitPrompt,
    upgradePrompt,
    unitStatus,
    type Extras,
    type Preset,
    type PromptSettings
  } from '../../core/promptBuilder.ts';
  import { CREATE_STEPS, blockingOn, canCopy, createIssues, stepsWithErrors, type CreateIssue, type CreateStep } from '../../core/createCheck.ts';
  import { takeOver } from '../../core/createHandoff.ts';
  import { copyText } from '../../ui/clipboard.ts';
  import { motionMs } from '../../ui/motion.ts';
  import NavIcon from '../../ui/NavIcon.svelte';
  import { t } from '../../i18n/i18n.ts';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { tick } from 'svelte';

  const STORE_KEY = 'course-app:create';
  const courseKey = (id: string) => `course-app:create:${id}`;

  function load(key: string): PromptSettings | undefined {
    try {
      const raw = localStorage.getItem(key);
      return raw ? normalizeSettings(JSON.parse(raw)) : undefined;
    } catch {
      return undefined;
    }
  }

  function save(key: string, value: PromptSettings) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* private mode or full storage: settings simply are not remembered */
    }
  }

  type Mode = 'new' | 'continue' | 'fix';
  const STEPS = CREATE_STEPS;
  type Step = CreateStep;
  const PRESET_LIST: Preset[] = ['exam', 'programming', 'it', 'maths', 'understand', 'chess', 'refresher', 'deep-dive', 'custom'];
  const EXTRA_KEYS: (keyof Extras)[] = ['examples', 'analogies', 'mistakes', 'examTips', 'summaries', 'flashcards', 'diagrams', 'images', 'videos', 'code', 'warmup', 'reading', 'checkins', 'chess', 'practice'];

  let mode = $state<Mode>('new');
  let step = $state<Step>('goal');
  // Coming from a test: its topic and what is known about it are filled in. Pasted notes of an older form stay, unused.
  const start = takeOver();
  const remembered = load(STORE_KEY) ?? defaultSettings();
  let s = $state<PromptSettings>(start ? { ...applyPreset(remembered, 'exam'), sourceMode: 'none', ...start } : remembered);
  let copiedKey = $state('');
  // Copying can be refused by the browser; then the prompt is shown selected for copying by hand.
  let copyFailed = $state(false);
  // Errors of a step show once the learner tried to leave it, or reached the review.
  let tried = $state<Partial<Record<Step, boolean>>>({});
  // +1 when moving forward, -1 back: the new step slides in from that side.
  let direction = $state(1);
  let fixErrors = $state('');
  let fixJson = $state('');

  // Remember the settings on this device whenever they change.
  $effect(() => {
    save(STORE_KEY, $state.snapshot(s) as PromptSettings);
  });

  const stepIndex = $derived(STEPS.indexOf(step));
  const subjects = $derived([...new Set(app.courses.map((c) => (c.subject ?? '').trim()).filter((x) => x !== ''))].sort());
  const mainPrompt = $derived(s.generation === 'single' ? singlePrompt(s, schema) : outlinePrompt(s));
  const issues = $derived(createIssues(s, app.courses.map((c) => c.id)));
  const ready = $derived(canCopy(issues));
  const errorSteps = $derived(stepsWithErrors(issues));
  const firstError = $derived(issues.find((i) => i.severity === 'error'));

  /** The message for a field, once its step has been tried. */
  function fieldIssue(field: string): CreateIssue | undefined {
    return issues.find((i) => i.field === field && (tried[i.step] || tried.review));
  }

  // ---- continue a course ----
  let courseId = $state('');
  // Import sends the learner here for the next unit of the course it just added.
  try {
    const handoff = sessionStorage.getItem('course-app:create:continue');
    if (handoff) {
      sessionStorage.removeItem('course-app:create:continue');
      mode = 'continue';
      courseId = handoff;
    }
  } catch {
    /* storage blocked */
  }
  const course = $derived(app.courses.find((c) => c.id === courseId) ?? app.courses[0]);
  const savedForCourse = $derived(course ? load(courseKey(course.id)) : undefined);
  const unitSettings = $derived(savedForCourse ?? s);
  const units = $derived(course ? unitStatus(course) : []);

  // Notes from text files: each file is added under its name, so the course can cite it.
  let materialNote = $state('');
  async function loadMaterialFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    const parts: string[] = [];
    for (const file of files) {
      try {
        let text = await file.text();
        if (/\.html?$/i.test(file.name)) text = new DOMParser().parseFromString(text, 'text/html').body.textContent ?? '';
        if (text.trim()) parts.push(`### ${file.name}\n\n${text.trim()}`);
      } catch {
        /* unreadable file: skipped */
      }
    }
    input.value = '';
    if (parts.length === 0) {
      materialNote = t('create.materialFileNone');
      return;
    }
    s.material = [s.material.trim(), ...parts].filter(Boolean).join('\n\n');
    materialNote = parts.length === 1 ? t('create.materialFileAddedOne') : t('create.materialFileAdded', { n: parts.length });
  }

  function choosePreset(preset: Preset) {
    s = applyPreset(s, preset);
  }

  function setLanguageMode(value: 'single' | 'bilingual') {
    s.languageMode = value;
    if (value === 'bilingual' && !(BILINGUAL_LANGUAGES as readonly string[]).includes(s.primaryLanguage)) s.primaryLanguage = 'de';
    if (value === 'bilingual') s.secondLanguage = s.primaryLanguage === 'de' ? 'en' : 'de';
  }

  function setPrimary(value: string) {
    s.primaryLanguage = value;
    if (s.languageMode === 'bilingual') s.secondLanguage = value === 'de' ? 'en' : 'de';
  }

  function toggleKind(kind: (typeof ALL_KINDS)[number]) {
    const has = s.kinds.includes(kind);
    if (has && s.kinds.length === 1) return; // keep at least one type
    s.kinds = has ? s.kinds.filter((k) => k !== kind) : ALL_KINDS.filter((k) => k === kind || s.kinds.includes(k));
  }

  async function copy(key: string, text: string): Promise<boolean> {
    if (await copyText(text)) {
      copiedKey = key;
      setTimeout(() => {
        if (copiedKey === key) copiedKey = '';
      }, 2000);
      return true;
    }
    return false;
  }

  /** Selects the whole prompt, so it can be copied by hand when the browser refused. */
  function selectAll(node: HTMLTextAreaElement) {
    node.focus();
    node.select();
  }

  async function copyMain() {
    if (!ready) {
      tried.review = true;
      return;
    }
    // The unit prompts later must match how the course was planned.
    save(courseKey(courseIdFor(s.topic)), $state.snapshot(s) as PromptSettings);
    copyFailed = !(await copy('main', mainPrompt));
  }

  function goTo(next: Step) {
    direction = STEPS.indexOf(next) >= stepIndex ? 1 : -1;
    step = next;
    if (next === 'review') tried.review = true;
    window.scrollTo({ top: 0 });
  }

  async function go(delta: number) {
    if (delta > 0 && blockingOn(step, issues).length > 0) {
      tried[step] = true;
      await focusField(blockingOn(step, issues)[0]!.field);
      return;
    }
    const next = STEPS[stepIndex + delta];
    if (next) goTo(next);
  }

  async function focusField(field: string | undefined) {
    if (!field) return;
    await tick();
    const el = document.getElementById(field);
    el?.focus();
    el?.scrollIntoView({ block: 'center', behavior: motionMs(1) ? 'smooth' : 'auto' });
  }

  async function fix(issue: CreateIssue) {
    goTo(issue.step);
    await focusField(issue.field);
  }

  function startOver() {
    if (!confirm(t('create.startOverConfirm'))) return;
    s = defaultSettings();
    tried = {};
    copyFailed = false;
    goTo('goal');
  }

  const LANG_NAMES = LANGUAGES as Record<string, string>;
  function languageSummary(): string {
    return s.languageMode === 'bilingual'
      ? `${LANG_NAMES[s.primaryLanguage] ?? s.primaryLanguage} + ${LANG_NAMES[s.secondLanguage] ?? s.secondLanguage}`
      : (LANG_NAMES[s.primaryLanguage] ?? s.primaryLanguage);
  }

  /** The answers of each step in a line or two, for the review. */
  const summary = $derived.by((): { step: Step; rows: [string, string][] }[] => {
    const extras = EXTRA_KEYS.filter((k) => s.extras[k]).length;
    return [
      { step: 'goal', rows: [
        [t('create.topic'), s.topic.trim() || '-'],
        [t('create.subject'), s.subject.trim() || '-'],
        [t('create.purpose'), t('create.purpose.' + s.purpose)],
        [t('create.level'), t('create.level.' + s.level)]
      ] },
      { step: 'material', rows: [[t('create.source'), t('create.source.' + s.sourceMode) + (s.sourceMode === 'pasted' && s.material.trim() ? ` (${t('create.review.chars', { n: s.material.length.toLocaleString(app.settings.uiLanguage) })})` : '')]] },
      { step: 'languages', rows: [[t('create.langMode'), languageSummary()]] },
      { step: 'structure', rows: [
        [t('create.generation'), t('create.gen.' + s.generation).split(':')[0]!],
        [t('create.size'), s.autoSize ? t('create.review.sizeAuto') : t('create.review.size', { modules: s.modules, lessons: s.lessonsPerModule })],
        [t('create.depth'), t('create.depth.' + s.depth)],
        [t('create.style'), t('create.style.' + s.style)]
      ] },
      { step: 'practice', rows: [
        [t('create.questions'), t('create.review.perLesson', { n: s.questionsPerLesson, test: s.testQuestions })],
        [t('create.difficulty'), t('create.diff.' + s.difficulty)],
        [t('create.kinds'), t('create.review.kinds', { n: s.kinds.length })]
      ] },
      { step: 'extras', rows: [
        [t('create.extras'), extras === 0 ? t('create.review.none') : t('create.review.extras', { n: extras })],
        [t('create.tool'), t('create.tool.' + s.tool)]
      ] }
    ];
  });

  function clampNumber(value: number, min: number, max: number): number {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min;
  }
</script>

<section class="cf-create">
  <div class="cf-section-head">
    <div>
      <h1>{t('create.title')}</h1>
      <p class="cf-muted">{t('create.intro')}</p>
      <p class="cf-muted cf-small">{t('create.listHint')} <a href="#/import">{t('create.listLink')}</a></p>
    </div>
  </div>

  <div class="cf-segmented cf-create-modes" role="group" aria-label={t('create.mode.label')}>
    {#each ['new', 'continue', 'fix'] as const as m (m)}
      <button type="button" aria-pressed={mode === m} onclick={() => (mode = m)}>{t('create.mode.' + m)}</button>
    {/each}
  </div>

  {#if mode === 'new'}
    <div class="cf-stepper-row">
      <ol class="cf-stepper" aria-label={t('create.steps')} style:--step-progress={stepIndex / (STEPS.length - 1)}>
        {#each STEPS as name, i (name)}
          {@const flagged = errorSteps.has(name) && (tried[name] || tried.review)}
          <li>
            <button type="button" class:active={step === name} class:done={i < stepIndex && !flagged} class:flagged aria-current={step === name ? 'step' : undefined} onclick={() => goTo(name)}>
              <span class="cf-step-num" aria-hidden="true">{#if flagged}!{:else if i < stepIndex}<NavIcon name="check" size={14} />{:else}{i + 1}{/if}</span>
              <span class="cf-step-name">{t('create.step.' + name)}{#if flagged}<span class="sr-only"> ({t('create.stepNeedsWork')})</span>{/if}</span>
            </button>
          </li>
        {/each}
      </ol>
      <p class="cf-step-now" aria-hidden="true">{t('create.stepOf', { n: stepIndex + 1, total: STEPS.length, name: t('create.step.' + step) })}</p>
    </div>

    <div class="cf-create-layout" class:cf-create-review={step === 'review'}>
      {#key step}
      <div class="cf-create-form" in:fly={{ x: 28 * direction, duration: motionMs(260), easing: cubicOut }}>
        {#if step === 'goal'}
          {@const topicIssue = fieldIssue('create-topic')}
          <div class="cf-field cf-topic-field">
            <label for="create-topic">{t('create.topic')}</label>
            <input
              id="create-topic"
              type="text"
              bind:value={s.topic}
              placeholder={t('create.topicHint')}
              aria-invalid={topicIssue?.severity === 'error' ? 'true' : undefined}
              aria-describedby={topicIssue ? 'create-topic-issue' : undefined}
              autocomplete="off"
            />
            {#if topicIssue}<p id="create-topic-issue" class="cf-field-issue" class:warn={topicIssue.severity === 'warning'} role={topicIssue.severity === 'error' ? 'alert' : undefined}>{t(topicIssue.key, topicIssue.vars)}</p>{/if}
          </div>

          <fieldset class="cf-fieldset">
            <legend>{t('create.preset.label')}</legend>
            <div class="cf-preset-grid">
              {#each PRESET_LIST as preset (preset)}
                <button type="button" class="cf-preset" aria-pressed={s.preset === preset} onclick={() => choosePreset(preset)}>
                  <span class="cf-preset-title">{t('create.preset.' + preset)}</span>
                  <span class="cf-preset-desc">{t('create.preset.' + preset + 'Desc')}</span>
                </button>
              {/each}
            </div>
          </fieldset>

          <div class="cf-field-grid">
            <label class="cf-field">{t('create.subject')}
              <input id="create-subject" type="text" bind:value={s.subject} placeholder={t('create.subjectHint')} list="known-subjects" />
              <span class="cf-help">{t('create.subjectHelp')}</span>
            </label>
            <datalist id="known-subjects">{#each subjects as subject (subject)}<option value={subject}></option>{/each}</datalist>
            <label class="cf-field">{t('create.purpose')}
              <select bind:value={s.purpose}>
                {#each ['exam', 'understand', 'skill', 'interest'] as const as p (p)}<option value={p}>{t('create.purpose.' + p)}</option>{/each}
              </select>
            </label>
          </div>

          <fieldset class="cf-fieldset">
            <legend>{t('create.level')}</legend>
            <div class="cf-choice-row">
              {#each ['beginner', 'some', 'intermediate', 'advanced'] as const as level (level)}
                <label class="cf-choice"><input type="radio" name="level" value={level} bind:group={s.level} />{t('create.level.' + level)}</label>
              {/each}
            </div>
          </fieldset>

          <div class="cf-field-grid">
            <label class="cf-field">{t('create.prior')}
              <input type="text" bind:value={s.priorKnowledge} placeholder={t('create.priorHint')} />
            </label>
            <label class="cf-field">{t('create.context')}
              <textarea rows={s.context.length > 60 ? 4 : 1} bind:value={s.context} placeholder={t('create.contextHint')}></textarea>
            </label>
            {#if s.purpose === 'exam'}
              {@const examIssue = fieldIssue('create-exam')}
              <label class="cf-field cf-wide">{t('create.exam')}
                <textarea id="create-exam" rows={s.examDetails.length > 60 ? 4 : 1} bind:value={s.examDetails} placeholder={t('create.examHint')} aria-describedby={examIssue ? 'create-exam-issue' : undefined}></textarea>
                {#if examIssue}<span id="create-exam-issue" class="cf-field-issue warn">{t(examIssue.key)}</span>{/if}
              </label>
            {/if}
          </div>
        {:else if step === 'material'}
          <fieldset class="cf-fieldset">
            <legend>{t('create.source')}</legend>
            {#each ['pasted', 'attached', 'none'] as const as mode (mode)}
              <label class="cf-choice cf-choice-block"><input type="radio" name="source" value={mode} bind:group={s.sourceMode} />{t('create.source.' + mode)}</label>
            {/each}
          </fieldset>

          {#if s.sourceMode === 'pasted'}
            {@const materialIssue = fieldIssue('create-material')}
            <label class="cf-field">{t('create.material')}
              <textarea
                id="create-material"
                rows="12"
                bind:value={s.material}
                aria-invalid={materialIssue?.severity === 'error' ? 'true' : undefined}
                aria-describedby={materialIssue?.severity === 'error' ? 'create-material-issue' : undefined}
              ></textarea>
              {#if materialIssue?.severity === 'error'}<span id="create-material-issue" class="cf-field-issue" role="alert">{t(materialIssue.key)}</span>{/if}
              <span class="cf-help">{t('create.materialCount', { n: s.material.length.toLocaleString(app.settings.uiLanguage) })}</span>
            </label>
            <div class="row">
              <label class="btn cf-file-btn">
                {t('create.materialFile')}
                <input type="file" accept=".txt,.md,.markdown,.csv,.json,.html,.htm,text/*" multiple onchange={loadMaterialFiles} />
              </label>
              <span class="cf-help">{t('create.materialFileHelp')}</span>
            </div>
            {#if materialNote}<p class="cf-help" role="status">{materialNote}</p>{/if}
            {#if s.material.length > 30000}<p class="cf-recommend">{t('create.materialLong')}</p>{/if}
          {:else if s.sourceMode === 'attached'}
            <p class="cf-recommend">{t('create.attachedHelp')}</p>
          {/if}

          {#if s.sourceMode !== 'none'}
            <fieldset class="cf-fieldset">
              <legend>{t('create.strictness')}</legend>
              {#each ['mainly', 'only'] as const as strictness (strictness)}
                <label class="cf-choice cf-choice-block"><input type="radio" name="strict" value={strictness} bind:group={s.strictness} />{t('create.strict.' + strictness)}</label>
              {/each}
              <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.citeSources} />{t('create.cite')}</label>
            </fieldset>
          {/if}
        {:else if step === 'languages'}
          <fieldset class="cf-fieldset">
            <legend>{t('create.langMode')}</legend>
            {#each ['bilingual', 'single'] as const as value (value)}
              <label class="cf-choice cf-choice-block">
                <input type="radio" name="langmode" checked={s.languageMode === value} onchange={() => setLanguageMode(value)} />{t('create.lang.' + value)}
              </label>
            {/each}
          </fieldset>
          <div class="cf-field-grid">
            <label class="cf-field">{s.languageMode === 'bilingual' ? t('create.primaryBilingual') : t('create.primary')}
              <select value={s.primaryLanguage} onchange={(e) => setPrimary(e.currentTarget.value)}>
                {#each s.languageMode === 'bilingual' ? BILINGUAL_LANGUAGES : Object.keys(LANGUAGES) as code (code)}
                  <option value={code}>{LANGUAGES[code]}</option>
                {/each}
              </select>
            </label>
          </div>
          {#if s.languageMode === 'bilingual'}<p class="cf-recommend">{t('create.bilingualNote')}</p>{/if}
          {#if s.languageMode === 'bilingual' || s.primaryLanguage !== 'en'}
            <fieldset class="cf-fieldset">
              <legend>{t('create.terms')}</legend>
              {#each ['primary', 'both', 'english'] as const as terms (terms)}
                <label class="cf-choice cf-choice-block"><input type="radio" name="terms" value={terms} bind:group={s.termsLanguage} />{t('create.terms.' + terms)}</label>
              {/each}
            </fieldset>
          {/if}
        {:else if step === 'structure'}
          <fieldset class="cf-fieldset">
            <legend>{t('create.generation')}</legend>
            {#each ['stepwise', 'single'] as const as gen (gen)}
              <label class="cf-choice cf-choice-block"><input type="radio" name="gen" value={gen} bind:group={s.generation} />{t('create.gen.' + gen)}</label>
            {/each}
          </fieldset>
          <fieldset class="cf-fieldset">
            <legend>{t('create.size')}</legend>
            <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.autoSize} />{t('create.autoSize')}</label>
            {#if !s.autoSize}
              <div class="cf-field-grid">
                <label class="cf-field">{t('create.modules')}
                  <input type="number" min="1" max="15" value={s.modules} onchange={(e) => (s.modules = clampNumber(e.currentTarget.valueAsNumber, 1, 15))} />
                </label>
                <label class="cf-field">{t('create.lessons')}
                  <input type="number" min="1" max="8" value={s.lessonsPerModule} onchange={(e) => (s.lessonsPerModule = clampNumber(e.currentTarget.valueAsNumber, 1, 8))} />
                </label>
              </div>
            {/if}
          </fieldset>
          <fieldset class="cf-fieldset">
            <legend>{t('create.depth')}</legend>
            <div class="cf-choice-row">
              {#each ['short', 'standard', 'thorough'] as const as depth (depth)}
                <label class="cf-choice"><input type="radio" name="depth" value={depth} bind:group={s.depth} />{t('create.depth.' + depth)}</label>
              {/each}
            </div>
            <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.threeLevels} />{t('create.threeLevels')}</label>
          </fieldset>
          <fieldset class="cf-fieldset">
            <legend>{t('create.style')}</legend>
            <div class="cf-style-choices">
              {#each ['steps', 'examples', 'visual', 'questions'] as const as style (style)}
                <label class="cf-style-choice">
                  <input type="radio" name="style" value={style} bind:group={s.style} />
                  <span><strong>{t('create.style.' + style)}</strong><span class="cf-small cf-muted">{t('create.style.' + style + '.hint')}</span></span>
                </label>
              {/each}
            </div>
          </fieldset>
        {:else if step === 'practice'}
          <div class="cf-field-grid">
            <label class="cf-field">{t('create.questions')}
              <input type="number" min="2" max="12" value={s.questionsPerLesson} onchange={(e) => (s.questionsPerLesson = clampNumber(e.currentTarget.valueAsNumber, 2, 12))} />
            </label>
            <label class="cf-field">{t('create.testQuestions')}
              <input type="number" min="3" max="25" value={s.testQuestions} onchange={(e) => (s.testQuestions = clampNumber(e.currentTarget.valueAsNumber, 3, 25))} />
            </label>
            <label class="cf-field">{t('create.difficulty')}
              <select bind:value={s.difficulty}>
                {#each ['gentle', 'moderate', 'challenging', 'mixed', 'exam'] as const as d (d)}<option value={d}>{t('create.diff.' + d)}</option>{/each}
              </select>
            </label>
          </div>
          <fieldset class="cf-fieldset">
            <legend>{t('create.kinds')}</legend>
            <div class="cf-check-grid">
              {#each ALL_KINDS as kind (kind)}
                <label class="cf-choice"><input type="checkbox" checked={s.kinds.includes(kind)} onchange={() => toggleKind(kind)} />{t('create.kind.' + kind)}</label>
              {/each}
            </div>
          </fieldset>
          <fieldset class="cf-fieldset">
            <legend>{t('unit.practice')}</legend>
            <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.progressiveHints} />{t('create.hints')}</label>
            <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.variants} />{t('create.variants')}</label>
            {#if s.purpose === 'exam'}
              <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.examOperators} />{t('create.operators')}</label>
            {/if}
            <label class="cf-choice cf-choice-block"><input type="checkbox" bind:checked={s.finalExam} />{t('create.finalExam')}</label>
            {#if s.finalExam}
              <label class="cf-field cf-indent">{t('create.finalExamQuestions')}
                <input type="number" min="5" max="40" value={s.finalExamQuestions} onchange={(e) => (s.finalExamQuestions = clampNumber(e.currentTarget.valueAsNumber, 5, 40))} />
              </label>
            {/if}
          </fieldset>
        {:else if step === 'extras'}
          <fieldset class="cf-fieldset">
            <legend>{t('create.extras')}</legend>
            <div class="cf-check-grid">
              {#each EXTRA_KEYS as key (key)}
                <label class="cf-choice"><input type="checkbox" bind:checked={s.extras[key]} />{t('create.extra.' + key)}</label>
              {/each}
            </div>
          </fieldset>
          <div class="cf-field-grid">
            <label class="cf-field">{t('create.tone')}
              <input type="text" bind:value={s.tone} placeholder={t('create.toneHint')} />
            </label>
            <label class="cf-field">{t('create.tool')}
              <select bind:value={s.tool}>
                {#each ['chatgpt', 'claude', 'gemini', 'deepseek', 'other'] as const as tool (tool)}<option value={tool}>{t('create.tool.' + tool)}</option>{/each}
              </select>
            </label>
            <label class="cf-field cf-wide">{t('create.extra')}
              <textarea rows="4" bind:value={s.extraInstructions} placeholder={t('create.extraHint')}></textarea>
            </label>
          </div>
        {:else}
          <section class="cf-ready" class:blocked={!ready} aria-labelledby="create-ready-title">
            <h2 id="create-ready-title">{ready ? t('create.review.ready') : t('create.review.blocked')}</h2>
            {#if ready}
              <p class="cf-muted">{s.generation === 'single' ? t('create.prompt.single') : t('create.prompt.outline')} · {t('create.chars', { n: mainPrompt.length.toLocaleString(app.settings.uiLanguage) })}</p>
              <button type="button" class="cf-btn cf-btn-primary cf-btn-big cf-copy-main" class:copied={copiedKey === 'main'} onclick={copyMain}>
                {#if copiedKey === 'main'}<NavIcon name="check" size={18} />{/if}
                {copiedKey === 'main' ? t('create.copied') : t('create.copy')}
              </button>
              {#if copyFailed}
                <p class="cf-field-issue" role="alert">{t('create.copyFailed')}</p>
                <textarea class="cf-copy-fallback" readonly rows="8" use:selectAll aria-label={t('create.prompt')}>{mainPrompt}</textarea>
              {/if}
              <ol class="cf-ready-steps">
                <li>{t('create.how.1')}</li>
                <li>{t(s.sourceMode === 'attached' ? 'create.how.2attached' : 'create.how.2', { tool: t('create.tool.' + s.tool) })}</li>
                <li>{t('create.how.3')}</li>
                <li>{t('create.how.4')} <button type="button" class="cf-link" onclick={() => navigate({ name: 'import' })}>{t('create.toImport')}</button></li>
                {#if s.generation === 'stepwise'}<li>{t('create.how.5')}</li>{/if}
              </ol>
            {:else}
              <p class="cf-muted">{t('create.review.blockedHelp')}</p>
            {/if}
          </section>

          {#if issues.length > 0}
            <section class="cf-issues" aria-labelledby="create-issues-title">
              <h3 id="create-issues-title">{t('create.review.issues')}</h3>
              <ul>
                {#each issues as issue (issue.key)}
                  <li class:error={issue.severity === 'error'}>
                    <span class="cf-issue-mark" aria-hidden="true">{issue.severity === 'error' ? '!' : 'i'}</span>
                    <span class="cf-issue-text">{t(issue.key, issue.vars)}</span>
                    <button type="button" class="cf-btn cf-btn-small cf-btn-secondary" onclick={() => fix(issue)}>{t('create.review.fix')}</button>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}

          <section class="cf-answers" aria-labelledby="create-answers-title">
            <h3 id="create-answers-title">{t('create.review.answers')}</h3>
            {#each summary as part (part.step)}
              <div class="cf-answer-group">
                <div class="cf-answer-head">
                  <h4>{t('create.step.' + part.step)}</h4>
                  <button type="button" class="cf-link" onclick={() => goTo(part.step)}>{t('create.review.change')}<span class="sr-only">: {t('create.step.' + part.step)}</span></button>
                </div>
                <dl>
                  {#each part.rows as [label, value] (label)}<div><dt>{label}</dt><dd>{value}</dd></div>{/each}
                </dl>
              </div>
            {/each}
          </section>

          {#if ready}
            <details class="cf-prompt-preview">
              <summary>{t('create.show')}</summary>
              <pre>{mainPrompt}</pre>
            </details>
          {/if}
        {/if}

        <div class="cf-step-nav">
          {#if stepIndex > 0}<button type="button" class="cf-btn cf-btn-secondary" onclick={() => go(-1)}>{t('create.back')}</button>{/if}
          <span class="cf-lesson-nav-spacer"></span>
          {#if step === 'review'}
            <button type="button" class="cf-link cf-start-over" onclick={startOver}>{t('create.startOver')}</button>
          {:else if step === 'extras'}
            <button type="button" class="cf-btn cf-btn-primary" onclick={() => go(1)}>{t('create.toReview')}</button>
          {:else}
            <button type="button" class="cf-btn cf-btn-primary" onclick={() => go(1)}>{t('create.next')}</button>
          {/if}
        </div>
      </div>
      {/key}

      {#if step !== 'review'}
      <aside class="cf-prompt-panel" aria-label={t('create.prompt')}>
        <p class="cf-stat-label">{t('create.prompt')}</p>
        <h2>{s.generation === 'single' ? t('create.prompt.single') : t('create.prompt.outline')}</h2>
        {#if ready}
          <button type="button" class="cf-btn cf-btn-primary cf-btn-full" onclick={copyMain}>
            {copiedKey === 'main' ? t('create.copied') : t('create.copy')}
          </button>
          <p class="cf-muted cf-small">{t('create.chars', { n: mainPrompt.length.toLocaleString(app.settings.uiLanguage) })}</p>
          {#if copyFailed}<p class="cf-field-issue" role="alert">{t('create.copyFailed')}</p>{/if}
        {:else if firstError}
          <p class="cf-recommend">{firstError.step === 'goal' ? t('create.needTopic') : t(firstError.key)}</p>
        {/if}
        <button type="button" class="cf-btn cf-btn-secondary cf-btn-full" onclick={() => goTo('review')}>{t('create.toReview')}</button>

        <h3>{t('create.how')}</h3>
        <ol class="cf-how">
          <li>{t('create.how.1')}</li>
          <li>{t(s.sourceMode === 'attached' ? 'create.how.2attached' : 'create.how.2', { tool: t('create.tool.' + s.tool) })}</li>
          <li>{t('create.how.3')}</li>
          <li>{t('create.how.4')} <button type="button" class="cf-link" onclick={() => navigate({ name: 'import' })}>{t('create.toImport')}</button></li>
          {#if s.generation === 'stepwise'}<li>{t('create.how.5')}</li>{/if}
        </ol>

        <h3>{t('create.tips')}</h3>
        <ul class="cf-tips">
          {#each toolTipKeys(s.tool) as key (key)}<li>{t(key)}</li>{/each}
        </ul>

        {#if ready}
          <details class="cf-prompt-preview">
            <summary>{t('create.show')}</summary>
            <pre>{mainPrompt}</pre>
          </details>
        {/if}
      </aside>
      {/if}
    </div>
  {:else if mode === 'continue'}
    {#if app.courses.length === 0}
      <p class="cf-card">{t('create.continue.none')}</p>
    {:else}
      <div class="cf-field-grid">
        <label class="cf-field">{t('create.continue.pick')}
          <select value={course?.id ?? ''} onchange={(e) => (courseId = e.currentTarget.value)}>
            {#each app.courses as c (c.id)}<option value={c.id}>{displayTitle(c)}</option>{/each}
          </select>
        </label>
      </div>
      <p class="cf-muted cf-small">{savedForCourse ? t('create.savedSettings') : t('create.currentSettings')} {t('create.continue.help')}</p>
      <p class="cf-muted cf-small">{t('create.checkHelp')}</p>
      <p class="cf-muted cf-small">{t('create.improveHelp')}</p>

      {#if course}
        <ul class="cf-unit-prompts">
          {#each units as unit, index (unit.moduleId)}
            <li>
              <span class="cf-outline-icon" class:done={unit.written} aria-hidden="true"><NavIcon name={unit.written ? 'check' : 'article'} size={14} /></span>
              <div class="cf-unit-prompt-text">
                <span class="cf-practice-title">{t('unit.heading', { n: index + 1, title: unit.title })}</span>
                <span class="cf-muted cf-small">{unit.written ? t('create.unitWritten') : t('create.unitEmpty')}</span>
              </div>
              <div class="cf-unit-prompt-actions">
                {#if unit.written}
                  <button
                    type="button"
                    class="cf-btn cf-btn-small cf-btn-secondary"
                    title={t('create.checkHint')}
                    onclick={() => course && copy('check-' + unit.moduleId, checkPrompt(course, unit.moduleId))}
                  >
                    {copiedKey === 'check-' + unit.moduleId ? t('create.copied') : t('create.check')}
                  </button>
                  <button
                    type="button"
                    class="cf-btn cf-btn-small cf-btn-secondary"
                    title={t('create.improveHint')}
                    onclick={() => course && copy('improve-' + unit.moduleId, upgradePrompt(unitSettings, course, unit.moduleId, schema))}
                  >
                    {copiedKey === 'improve-' + unit.moduleId ? t('create.copied') : t('create.improve')}
                  </button>
                {/if}
                <button
                  type="button"
                  class="cf-btn cf-btn-small"
                  class:cf-btn-primary={!unit.written}
                  class:cf-btn-secondary={unit.written}
                  onclick={() => course && copy('unit-' + unit.moduleId, unitPrompt(unitSettings, course, unit.moduleId, schema))}
                >
                  {copiedKey === 'unit-' + unit.moduleId ? t('create.copied') : t('create.copyUnit')}
                </button>
              </div>
            </li>
          {/each}
          {#if unitSettings.finalExam}
            <li>
              <span class="cf-outline-icon" class:done={course.finalExam !== undefined} aria-hidden="true"><NavIcon name={course.finalExam ? 'check' : 'exercise'} size={14} /></span>
              <div class="cf-unit-prompt-text">
                <span class="cf-practice-title">{t('create.examRow')}</span>
                <span class="cf-muted cf-small">{course.finalExam ? t('create.examDone') : t('create.examReady')}</span>
              </div>
              <div class="cf-unit-prompt-actions">
                {#if course.finalExam}
                  <button
                    type="button"
                    class="cf-btn cf-btn-small cf-btn-secondary"
                    title={t('create.checkHint')}
                    onclick={() => course && copy('check-exam', checkPrompt(course, 'final-exam'))}
                  >
                    {copiedKey === 'check-exam' ? t('create.copied') : t('create.check')}
                  </button>
                {/if}
                <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => course && copy('exam', finalExamPrompt(unitSettings, course, schema))}>
                  {copiedKey === 'exam' ? t('create.copied') : t('create.copyUnit')}
                </button>
              </div>
            </li>
          {/if}
        </ul>
        <div class="cf-actions">
          <button type="button" class="cf-btn cf-btn-secondary" onclick={() => navigate({ name: 'import' })}>{t('create.toImport')}</button>
        </div>
      {/if}
    {/if}
  {:else}
    <p class="cf-muted">{t('create.fix.hint')}</p>
    <div class="cf-field-grid">
      <label class="cf-field cf-wide">{t('create.fix.errors')}
        <textarea rows="5" bind:value={fixErrors}></textarea>
      </label>
      <label class="cf-field cf-wide">{t('create.fix.json')}
        <textarea rows="10" bind:value={fixJson}></textarea>
      </label>
    </div>
    <div class="cf-actions">
      <button type="button" class="cf-btn cf-btn-primary" disabled={fixErrors.trim() === '' || fixJson.trim() === ''} onclick={() => copy('fix', fixPrompt(fixErrors, fixJson))}>
        {copiedKey === 'fix' ? t('create.copied') : t('create.fix.copy')}
      </button>
    </div>
  {/if}
</section>
