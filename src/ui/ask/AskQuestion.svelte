<script lang="ts">
  // Under a question: opens the side chat with it. While it is on the page, the chat knows the question too.
  import { questionForAsk, type AskAbout, type AskedQuestion } from '../../core/ask.ts';
  import { t } from '../../i18n/i18n.ts';
  import { openAsk, shown } from './ask.svelte.ts';

  let { question }: { question: () => AskedQuestion | undefined } = $props();

  const about = (): AskAbout | null => {
    const q = question();
    return q ? { label: t('ask.about'), text: questionForAsk(q), open: q.given === undefined } : null;
  };
  $effect(() => {
    queueMicrotask(() => shown.questions.push(about));
    return () => queueMicrotask(() => (shown.questions = shown.questions.filter((x) => x !== about)));
  });
</script>

<button type="button" class="link small cf-ask-link" onclick={() => openAsk(about)}>{t('ask.aboutIt')}</button>
