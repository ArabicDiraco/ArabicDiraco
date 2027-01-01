<script lang="ts">
  import Seo from '$lib/components/Seo.svelte';
  import { href, t } from '$lib/i18n/stores';
  export let data;
</script>

<Seo
  title={$t('Real Estate News & Market Insights | HomeNet (homenet.ae)')}
  description={$t('News and guides about buying, renting and living in Dubai.')}
/>

<div class="hn-container news-page">
  <a class="news-back" href={$href('/')}>{$t('← Back to HomeNet')}</a>
  <p class="ad-kicker">{$t('HomeNet Research · homenet.ae')}</p>
  <h1>{$t('Real estate news & insights')}</h1>
  <p class="news-sub">{$t('News and guides about buying, renting and living in Dubai.')}</p>

  {#if data.articles.length === 0}<p class="news-empty">{$t('There is no news yet.')}</p>{/if}
  <div class="news-grid">
    {#each data.articles as item (item.id)}
      <article class="ad-card news-card">
        <a href={$href(`/news/${item.slug}`)} tabindex="-1" aria-hidden="true">
          <img src={item.imageUrl || '/homenet/art/terrace.svg'} alt="" loading="lazy" />
        </a>
        <div class="news-body">
          <span class="ad-kicker">{item.category} · {item.author}{#if item.example}&nbsp;· {$t('Example')}{/if}</span>
          <h2><a href={$href(`/news/${item.slug}`)}>{item.title}</a></h2>
          <p class="news-summary">{item.summary}</p>
          <a class="news-more" href={$href(`/news/${item.slug}`)}>{$t('Read more')}</a>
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

  .news-body h2 a:hover,
  .news-more:hover {
    text-decoration: underline;
  }

  .news-more {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--hn-action);
  }

  .news-empty {
    color: var(--ad-muted);
  }

  @media (max-width: 820px) {
    .news-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
