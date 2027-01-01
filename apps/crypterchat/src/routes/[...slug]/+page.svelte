<script lang="ts">
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head>
  <title>{data.cmsPage.seoTitle || data.cmsPage.title} | CrypterChat</title>
  {#if data.cmsPage.seoDescription || data.cmsPage.summary}
    <meta name="description" content={data.cmsPage.seoDescription || data.cmsPage.summary} />
  {/if}
</svelte:head>

<section class="cc-container" style="padding-block: 3.5rem; max-width: 780px;">
  <h1 style="margin: 0 0 1rem; font-size: clamp(2rem, 4vw, 2.75rem); color: var(--ink);">{data.cmsPage.title}</h1>
  {#if data.cmsPage.summary}
    <p class="cc-muted" style="margin: 0 0 2rem; font-size: 1.1rem;">{data.cmsPage.summary}</p>
  {/if}
</section>
