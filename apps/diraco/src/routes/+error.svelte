<script lang="ts">
  import { page } from '$app/stores';
  import PageBand from '$lib/components/PageBand.svelte';
</script>

<svelte:head>
  <title>{$page.status === 404 ? 'Page not found' : 'Something went wrong'} | DIRACO</title>
</svelte:head>

<PageBand
  kicker={`Error ${$page.status}`}
  title={$page.status === 404 ? 'Page not found' : 'Something went wrong'}
  subtitle={$page.status === 404 ? 'The page you are looking for does not exist or has moved.' : $page.error?.message}
/>
<div class="ad-main">
  <div class="ad-actions">
    <a class="ad-btn" href="/">Go to the homepage</a>
  </div>
</div>
