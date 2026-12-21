<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{data.title} — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="band">
  <div class="container narrow">
    <p class="kicker">Sign in</p>
    <h1>{data.title}</h1>
    <p>{data.message}</p>
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="actions">
      <a class="btn" href="/login" data-sveltekit-reload>Try again</a>
      <a class="btn btn--secondary" href="/">Go to Diraco Pay</a>
    </div>
  </div>
</section>
