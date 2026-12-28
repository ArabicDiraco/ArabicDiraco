<script lang="ts">
  import { page } from '$app/stores';
  import Sticker from './Sticker.svelte';

  export let statusCode: number = 500;
  export let title: string = 'Something went wrong';
  export let message: string = 'We could not load this page. Please try again.';
  export let requestId: string | undefined = undefined;
  export let onRetry: (() => void) | undefined = undefined;

  $: tell = `/support?about=site&from=${encodeURIComponent($page.url.pathname)}#write`;
</script>

<div class="error-state" role="alert">
  <Sticker name={statusCode === 404 ? 'lost' : 'unplugged'} size="11rem" />
  <p class="ad-kicker">Error {statusCode}</p>
  <h1 class="ad-title">{title}</h1>
  <p class="message">{message}</p>

  {#if requestId}
    <p class="request-id">Reference: <code>{requestId}</code></p>
  {/if}

  <div class="actions">
    {#if onRetry}
      <button type="button" class="ad-btn ad-btn--auto" on:click={onRetry}>Try again</button>
      <a href="/" class="ad-btn ad-btn--auto ad-btn--outline">Go to the home page</a>
    {:else}
      <a href="/" class="ad-btn ad-btn--auto">Go to the home page</a>
      <a href="/overview" class="ad-btn ad-btn--auto ad-btn--outline">See all sections</a>
    {/if}
  </div>
  <p class="tell">Did a link on our website bring you here? <a href={tell}>Tell us</a></p>
</div>

<style>
  .error-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    max-width: 34rem;
    margin: 0 auto;
    text-align: center;
  }

  .ad-kicker {
    margin-top: 1rem;
  }

  .message {
    margin-top: 0.5rem;
    font-size: 1rem;
    line-height: 1.5;
    color: var(--ad-muted);
  }

  .request-id {
    margin-top: 0.75rem;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }

  .tell {
    margin-top: 1.75rem;
    font-size: 0.9375rem;
    color: var(--ad-muted);
  }

  .tell a {
    color: var(--ad-palm);
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.75rem;
    margin-top: 1.5rem;
  }
</style>
