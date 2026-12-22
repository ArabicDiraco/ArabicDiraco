<script lang="ts">
  import Sticker from './Sticker.svelte';
  import type { StickerName } from '$lib/stickers';

  export let title: string = 'Nothing here yet';
  export let message: string = '';
  export let description: string | undefined = undefined;
  export let sticker: StickerName = 'search';
  export let actionLabel: string | undefined = undefined;
  export let actionHref: string | undefined = undefined;

  $: displayMessage = description || message;
</script>

<div class="empty-state">
  <Sticker name={sticker} size="8rem" />
  <h3 class="title">{title}</h3>
  {#if displayMessage}<p class="message">{displayMessage}</p>{/if}

  {#if actionLabel && actionHref}
    <a href={actionHref} class="ad-btn ad-btn--auto">{actionLabel}</a>
  {:else}
    <slot name="action" />
  {/if}
</div>

<style>
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.375rem;
    padding: 2rem 1.25rem 2.5rem;
    text-align: center;
  }

  .title {
    margin-top: 0.5rem;
    font-size: 1.25rem;
  }

  .message {
    max-width: 26rem;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .ad-btn {
    margin-top: 1rem;
  }
</style>
