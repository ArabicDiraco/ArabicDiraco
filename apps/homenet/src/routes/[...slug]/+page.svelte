<script lang="ts">
  import { href, t } from '$lib/i18n/stores';
  import CmsBlocks from '$lib/components/CmsBlocks.svelte';

  export let data;
</script>

<svelte:head>
  <title>{data.page.seoTitle || $t('{title} | HomeNet (homenet.ae)', { title: data.page.title })}</title>
  {#if data.page.seoDescription || data.page.summary}
    <meta name="description" content={data.page.seoDescription || data.page.summary} />
  {/if}
</svelte:head>

<div class="hn-container cms-page">
  <a class="cms-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
  {#if data.page.kicker}
    <p class="ad-kicker">{data.page.kicker}</p>
  {/if}
  <h1>{data.page.title}</h1>
  {#if data.page.summary}
    <p class="cms-summary">{data.page.summary}</p>
  {/if}

  <CmsBlocks site={data.site} sections={data.page.sections} collections={data.collections} />
</div>

<style>
  .cms-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
  }

  .cms-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .cms-back:hover {
    color: var(--ad-ink);
  }

  .cms-page h1 {
    margin-top: 0.35rem;
    font-size: clamp(1.9rem, 3.6vw, 2.7rem);
  }

  .cms-summary {
    margin: 0.75rem 0 0;
    font-size: 1.02rem;
    line-height: 1.6;
    color: var(--ad-muted);
    max-width: 68ch;
  }
</style>
