<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '$lib/i18n';
  import { copyText } from './act';
  import Icon from './Icon.svelte';

  /** An address to give to somebody: copy it, or send it with another app. */
  export let url: string;
  export let name = '';

  let copied = false;
  let timer: ReturnType<typeof setTimeout>;
  let canSend = false;
  onMount(() => { canSend = !!navigator.share; return () => clearTimeout(timer); });

  async function copy() {
    copied = await copyText(url);
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 2500);
  }
</script>

<div class="box">
  <input readonly dir="ltr" value={url.replace(/^https?:\/\//, '')} aria-label={$t('The link')} on:focus={(e) => e.currentTarget.select()} />
  <div class="two">
    <button type="button" class="btn" on:click={copy}><Icon name={copied ? 'check' : 'link'} size={20} />{copied ? $t('Copied') : $t('Copy link')}</button>
    {#if canSend}<button type="button" class="btn btn--soft" on:click={() => navigator.share({ url, title: name || undefined }).catch(() => {})}><Icon name="share" size={20} />{$t('Send')}</button>{/if}
  </div>
</div>

<style>
  .box { display: grid; gap: 0.75rem; padding: 0.9rem 1rem 1rem; }
  input { width: 100%; min-height: 2.75rem; padding: 0.4rem 0.9rem; border: 0; border-radius: 12px; background: #f2f2f7; color: var(--ink); text-overflow: ellipsis; }
  .two { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 0.6rem; }
</style>
