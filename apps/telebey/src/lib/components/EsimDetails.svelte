<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';

  /** Everything a phone can ask for when adding an eSIM. */
  export let code: string;
  export let qr: string;

  $: parts = code.split('$');
  let onIphone = false;
  let copied = '';

  onMount(() => (onIphone = /iPhone/.test(navigator.userAgent)));

  async function copy(what: string) {
    try {
      await navigator.clipboard.writeText(what);
      copied = what;
      setTimeout(() => (copied = ''), 2000);
    } catch {
      copied = '';
    }
  }
</script>

<div class="esim">
  <div class="qr" role="img" aria-label={$t('eSIM code')}>{@html qr}</div>
  <div class="by-hand">
    {#if onIphone}<a class="btn btn--small" href="https://esimsetup.apple.com/esim_qrcode_provisioning?carddata={encodeURIComponent(code)}">{$t('Add to this iPhone')}</a>{/if}
    {#each [[$t('SM-DP+ address'), parts[1]], [$t('Activation code'), parts[2]]] as [label, value]}
      {#if value}
        <div>
          <span class="fine">{label}</span>
          <code dir="ltr">{value}</code>
          <button type="button" class="link" aria-label="{$t('Copy')} {label}" on:click={() => copy(value)}>{copied === value ? $t('Copied') : $t('Copy')}</button>
        </div>
      {/if}
    {/each}
    <p class="fine">{$t('This code is only for you. Anyone who has it can take your line.')}</p>
  </div>
</div>

<style>
  .esim { display: flex; flex-wrap: wrap; gap: 1.25rem; margin-top: 0.9rem; }
  .qr { flex: none; width: 180px; height: 180px; }
  .qr :global(svg) { display: block; width: 100%; height: 100%; }
  .by-hand { flex: 1 1 14rem; display: grid; gap: 0.8rem; align-content: start; justify-items: start; min-width: 0; }
  .by-hand > div { min-width: 0; max-width: 100%; }
  .by-hand span { display: block; }
  code { overflow-wrap: anywhere; font-size: 0.95rem; color: var(--ink); }
  button.link { margin-inline-start: 0.5rem; padding: 0; border: 0; background: none; }
</style>
