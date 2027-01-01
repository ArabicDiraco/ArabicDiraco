<script lang="ts">
  import { t } from '$lib/i18n';
  import Sheet from './Sheet.svelte';

  /** Asks once more before something that can't be undone. */
  export let title: string;
  export let text: string;
  export let button: string;
  export let onyes: () => Promise<string>;
  export let onclose: () => void;

  let busy = false;
  let error = '';

  async function yes() {
    busy = true;
    error = await onyes();
    busy = false;
  }
</script>

<Sheet {title} {onclose}>
  <p>{text}</p>
  {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
  <div class="two">
    <button type="button" class="btn btn--white" on:click={onclose}>{$t('Keep it')}</button>
    <button type="button" class="btn bad" disabled={busy} on:click={yes}>{busy ? $t('One moment…') : button}</button>
  </div>
</Sheet>

<style>
  p { padding-inline: 0.25rem; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
  .bad, .bad:hover { background: var(--error); }
</style>
