<script lang="ts">
  import { href, t } from '$lib/i18n/stores';
  export let data;
</script>

<svelte:head>
  <title>{$t('Real Estate News & Market Insights | HomeNet (homenet.ae)')}</title>
</svelte:head>

<div class="hn-container news-page">
  <a class="news-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
  <p class="ad-kicker">{$t('HomeNet Research · homenet.ae')}</p>
  <h1>{$t('Real estate news & insights')}</h1>
  <p class="news-sub">{$t('Market guides, Gulf prime residential reports, and commercial leasing briefs published by HomeNet advisors.')}</p>

  <div class="news-grid">
    {#each data.articles as item (item.id)}
      <article class="ad-card news-card">
        <img src={item.imageUrl || '/homenet/art/terrace.svg'} alt={item.title} loading="lazy" />
        <div class="news-body">
          <span class="ad-kicker">{item.category} · {item.author}{#if item.example}&nbsp;· {$t('Example')}{/if}</span>
          <h2>{item.title}</h2>
          <p class="news-summary">{item.summary}</p>
          {#if item.body}
            <p class="news-text">{item.body}</p>
          {/if}
        </div>
      </article>
    {/each}
  </div>
</div>

<style>
  .news-page {
    padding-top: 2rem;
    padding-bottom: 3rem;
  }

  .news-back {
    display: inline-block;
    font-size: 0.88rem;
    color: var(--ad-muted);
    margin-bottom: 1rem;
  }

  .news-page h1 {
    margin-top: 0.35rem;
    font-size: clamp(1.85rem, 3.4vw, 2.5rem);
  }

  .news-sub {
    margin: 0.6rem 0 2rem;
    color: var(--ad-muted);
    max-width: 62ch;
  }

  .news-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .news-card {
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .news-card img {
    width: 100%;
    aspect-ratio: 16 / 9;
    object-fit: cover;
  }

  .news-body {
    padding: 1.35rem;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }

  .news-body h2 {
    font-size: 1.2rem;
    line-height: 1.3;
  }

  .news-summary {
    margin: 0;
    font-weight: 500;
    color: var(--ad-text);
    line-height: 1.5;
  }

  .news-text {
    margin: 0;
    font-size: 0.9rem;
    color: var(--ad-muted);
    line-height: 1.6;
    white-space: pre-line;
  }

  @media (max-width: 820px) {
    .news-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
