<script lang="ts">
  import PageBand from '$lib/components/PageBand.svelte';

  export let data;
</script>

<svelte:head>
  <title>{data.title} | DIRACO</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<PageBand kicker="Sign-in" title={data.title} subtitle={data.message} />
<div class="ad-main">
  <div class="ad-actions">
    <a class="ad-btn" href="/login">Try again</a>
    <a class="ad-link" href="/">Go to the homepage</a>
  </div>
</div>
