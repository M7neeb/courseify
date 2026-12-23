<script lang="ts">
  // The way past a lock: whoever has a test on unit 3 next week need not go through units 1 and 2 first.
  import { showToast, updateCourseSettings } from '../core/state.svelte.ts';
  import { t } from '../i18n/i18n.ts';

  let { courseId }: { courseId: string } = $props();

  async function open() {
    await updateCourseSettings(courseId, { gatingMode: 'free' });
    showToast(t('gate.opened'), { actionLabel: t('common.undo'), onAction: () => void updateCourseSettings(courseId, { gatingMode: 'locked' }) });
  }
</script>

<button type="button" class="cf-btn cf-btn-secondary" onclick={() => void open()}>{t('gate.openAll')}</button>
