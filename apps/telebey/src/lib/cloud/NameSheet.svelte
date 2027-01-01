<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import Sheet from './Sheet.svelte';

  /** For a new folder and for another name. */
  export let title: string;
  export let label: string;
  export let button: string;
  export let value = '';
  /** Selects only the part before this, so ".jpg" stays. */
  export let ext = '';
  /** Gives back an English sentence when it didn't work. */
  export let onsave: (name: string) => Promise<string>;
  export let onclose: () => void;

  let input: HTMLInputElement;
  let busy = false;
  let error = '';

  onMount(() => {
    input.focus();
    input.setSelectionRange(0, ext && value.toLowerCase().endsWith(`.${ext}`) ? value.length - ext.length - 1 : value.length);
  });

  async function go() {
    if (busy) return;
    busy = true;
    error = await onsave(value);
    busy = false;
  }
</script>

<Sheet {title} {onclose}>
  <form class="stack" on:submit|preventDefault={go}>
    <label class="field">{label}<input class="input" bind:this={input} bind:value dir="auto" maxlength="180" autocomplete="off" enterkeyhint="done" required /></label>
    {#if error}<p class="alert alert--err" role="alert">{$t(error)}</p>{/if}
    <button class="btn btn--wide" disabled={busy || !value.trim()}>{busy ? $t('One moment…') : button}</button>
  </form>
</Sheet>
