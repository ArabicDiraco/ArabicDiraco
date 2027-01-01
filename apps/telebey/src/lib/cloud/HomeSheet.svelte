<script lang="ts">
  import { t } from '$lib/i18n';
  import HomeSteps from './HomeSteps.svelte';
  import Sheet from './Sheet.svelte';

  export let onclose: () => void;
</script>

<Sheet title={$t('Put Cloud on your home screen')} {onclose}>
  <div class="top"><img src="/brand/cloud-icon.svg" alt="" width="84" height="84" /><p>{$t('It gets its own icon and opens like an app.')}</p></div>
  <HomeSteps />
</Sheet>

<style>
  .top { display: grid; justify-items: center; gap: 0.75rem; padding: 0.5rem 1rem; text-align: center; }
</style>
