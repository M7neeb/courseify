<script lang="ts">
  // What a test covers, with how hard each topic is and how well it is known. The plan follows every change.
  import { setTopics, type Task } from '../../core/homework.ts';
  import { changeTasks } from '../../core/homeworkStore.svelte.ts';
  import { dated } from '../../core/listRecords.ts';
  import { topicsIn } from '../../core/topicPlan.ts';
  import type { Rating, Topic } from '../../core/types.ts';
  import { subjectHard, topicsOf } from '../../ui/homework/plan.ts';
  import { newFinds } from '../../ui/homework/scope.ts';
  import Rate from '../../ui/homework/Rate.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { task }: { task: Task } = $props();
  const topics = $derived(topicsOf(task));
  const ideas = $derived(newFinds(task).slice(0, 12).map((x) => x.name));
  let name = $state('');

  const save = (next: Topic[]) => changeTasks((all) => setTopics(all, task.id, next));
  const now = () => $state.snapshot(topics) as Topic[];
  const rate = (id: string, r: Rating) => save(now().map((x) => (x.id === id ? { ...x, ...r } : x)));
  function add(text: string) {
    const clean = text.trim().slice(0, 120);
    if (!clean || topics.some((x) => x.name.toLocaleLowerCase() === clean.toLocaleLowerCase())) return;
    // The subject as a whole stood in until there was a real topic.
    const kept = now().filter((x) => task.topics || (x.name !== task.subject && topicsIn(task.text).length > 0));
    void save([...kept, { id: dated(new Date()).id, name: clean, hard: subjectHard(task.subject), known: 0 }]);
  }
  function submit(event: SubmitEvent) {
    event.preventDefault();
    add(name);
    name = '';
  }
</script>

<section class="cf-homework-day" aria-labelledby="test-topics">
  <h2 id="test-topics">{t('topics.title')}</h2>
  <p class="cf-muted">{t(task.topics ? 'topics.hint' : 'topics.guess')}</p>
  <ul class="cf-topics">
    {#each topics as x (x.id)}
      <li data-testid="topic">
        <div class="cf-topic-head"><strong>{x.name}</strong><button type="button" class="cf-link" aria-label={t('topics.removeOne', { topic: x.name })} onclick={() => void save(now().filter((y) => y.id !== x.id))}>{t('topics.remove')}</button></div>
        <Rate name={x.name} hard={x.hard} known={x.known} onchange={(r) => void rate(x.id, r)} />
      </li>
    {/each}
  </ul>
  <form class="cf-topic-add" onsubmit={submit}>
    <label class="cf-field"><span>{t('topics.add')}</span><input type="text" maxlength="120" autocomplete="off" placeholder={t('topics.example')} bind:value={name} /></label>
    <button type="submit" class="cf-btn cf-btn-secondary" disabled={!name.trim()}>{t('topics.addDo')}</button>
  </form>
  {#if ideas.length > 0}
    <p class="cf-muted cf-small">{t('topics.fromRoom')}</p>
    <ul class="cf-topic-ideas">
      {#each ideas as idea (idea)}<li><button type="button" class="cf-btn cf-btn-ghost" onclick={() => add(idea)}>{idea}</button></li>{/each}
    </ul>
  {/if}
  <p><a class="cf-topic-all" href="#/homework/topics/{encodeURIComponent(task.id)}">{t(ideas.length > 0 ? 'scope.all' : 'scope.title')}</a></p>
</section>
