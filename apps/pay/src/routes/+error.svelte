<script lang="ts">
  import { page } from '$app/stores';
</script>

<svelte:head>
  <title>{$page.status === 404 ? 'Not found' : 'Something went wrong'} — Diraco Pay</title>
</svelte:head>

<section class="band">
  <div class="container narrow">
    <h1>{$page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
    <p>{$page.status === 404 ? 'This page or receipt does not exist on this device.' : 'Please try again in a moment.'}</p>
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="actions">
      <a href="/" class="btn">Go to Diraco Pay</a>
      <a href="/payments" class="btn btn--secondary">My payments</a>
    </div>
  </div>
</section>
