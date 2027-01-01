<script lang="ts">
  import { page } from '$app/stores';
</script>

<svelte:head>
  <title>{$page.status} | CrypterChat</title>
</svelte:head>

<section class="cc-container" style="padding-block: 5rem; text-align: center;">
  <h1 style="margin: 0 0 0.75rem; font-size: 2.5rem; color: var(--ink);">{$page.status}</h1>
  <p class="cc-muted" style="margin: 0 0 1.5rem;">{$page.error?.message || 'Page not found.'}</p>
  <a href="/" class="cc-btn">Back to CrypterChat</a>
</section>
